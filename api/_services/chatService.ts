import { requireExchangeRate } from './configService.ts';
import { AVAILABLE_STOCK_QUESTION, CHAT_CONTEXT_MESSAGES } from '../../shared/chatLimits.ts';
import { withAbort } from '../_lib/abort.ts';
import { rememberData } from '../_lib/dataCache.ts';
import { streamText } from 'ai';
import { buildAgentSystemPrompt, sanitizePromptText } from '../_lib/agentPrompt.ts';
import { getAgentInventorySnapshot } from '../_repositories/autosRepository.ts';
import { getConfigValue } from '../_repositories/configRepository.ts';
import { saveChatLog } from '../_repositories/chatLogsRepository.ts';
import type { ChatAuditRecord } from '../_repositories/chatLogsRepository.ts';
import type { ChatCommand } from '../_schemas/chatSchemas.ts';
import { getCandidateModels } from './aiModelRegistry.ts';
import { beginAiAttempt } from './aiUsageService.ts';
import { buildStockReply } from '../_lib/chatStockReply.ts';

export class ChatServiceError extends Error {
  readonly status: number;
  readonly fallbackToWhatsApp: boolean;

  constructor(status: number, message: string, fallbackToWhatsApp = false) {
    super(message);
    this.status = status;
    this.fallbackToWhatsApp = fallbackToWhatsApp;
  }
}

async function getAgentInventory() {
  const { rate: quotedRate, cars } = await rememberData('vehicles', { type: 'agent-cars' },
    getAgentInventorySnapshot, { ttlSeconds: 120 });
  const rate = requireExchangeRate(quotedRate);
  return cars.map(car => ({
    ...car,
    precio_usd: car.precio !== null ? Number(car.precio) : car.precio_ars !== null ? Math.round(Number(car.precio_ars) / rate) : null,
    precio_ars: car.precio_ars !== null ? Number(car.precio_ars) : car.precio !== null ? Math.round(Number(car.precio) * rate) : null,
    foto_url: car.foto_principal,
  }));
}

function getBusinessGuide() {
  return rememberData('config', { type: 'agent-guide' },
    () => getConfigValue('agent_business_guide', null), { ttlSeconds: 120 });
}

export function sanitizeUserMessage(content: string) {
  return sanitizePromptText(content).trim();
}

type AgentInventory = Awaited<ReturnType<typeof getAgentInventory>>;
type ChatOptions = Pick<ChatCommand, 'sessionId' | 'currentCarId' | 'inputMode'> & { signal?: AbortSignal };

const unavailableUntil = new Map<string, number>();

function rememberUnavailable(model: string, error: unknown) {
  if (error && typeof error === 'object' && 'statusCode' in error &&
      (error.statusCode === 429 || error.statusCode === 503)) {
    unavailableUntil.set(model, Date.now() + 10_000);
  }
}

function closeCandidate(iterator?: AsyncIterator<string>) {
  // Una cancelación del proveedor puede quedar pendiente si el stream dejó de responder.
  void Promise.resolve().then(() => iterator?.return?.()).catch(() => {});
}

export async function processChatStream(messages: ChatCommand['messages'], options: ChatOptions = {}) {
  const startedAt = Date.now();
  const requestSignal = options.signal || AbortSignal.timeout(45_000);
  requestSignal.throwIfAborted();
  const inventory = getAgentInventory();
  let availableCars: AgentInventory;
  let businessGuide: Awaited<ReturnType<typeof getBusinessGuide>>;
  const workflow = options.inputMode === 'voice' ? 'voiceChat' : 'chat';
  let candidates: Awaited<ReturnType<typeof getCandidateModels>>;

  try {
    if (!options.currentCarId && messages.length === 1 && messages[0].role === 'user' &&
        messages[0].content.trim() === AVAILABLE_STOCK_QUESTION) {
      const stock = await withAbort(inventory, requestSignal);
      const reply = buildStockReply(stock);
      if (reply) {
        const iterator: AsyncIterator<string> = { next: async () => ({ done: true, value: undefined }) };
        return { iterator, firstChunk: reply, successfulModelName: 'catalog:stock', availableCars: stock, contextMs: Date.now() - startedAt };
      }
    }

    [availableCars, businessGuide, candidates] = await withAbort(
      Promise.all([inventory, getBusinessGuide(), getCandidateModels({ purpose: workflow })]),
      requestSignal,
    );
  } catch (dbError) {
    requestSignal.throwIfAborted();
    console.error('[Chat API] Error al obtener datos de DB:', dbError);
    throw new ChatServiceError(503, 'No pude verificar el inventario. Reintentá en unos instantes.', true);
  }

  // El asistente debe conocer la totalidad del stock disponible para responder con precisión sobre cualquier auto
  const carsForPrompt = availableCars;
  const currentCar = options.currentCarId
    ? availableCars.find((c) => String(c.id) === String(options.currentCarId)) || null
    : null;
  const systemPrompt = buildAgentSystemPrompt(carsForPrompt, businessGuide, { currentCar });
  const contextMs = Date.now() - startedAt;

  const conversationMessages = messages.slice(-CHAT_CONTEXT_MESSAGES).map((m) => {
    if (m.role === 'user') {
      return {
        role: 'user' as const,
        content: sanitizeUserMessage(m.content),
      };
    }
    return {
      role: m.role,
      content: m.content,
    };
  });

  if (candidates.length === 0) {
    throw new ChatServiceError(503, 'El asesor virtual no está disponible temporalmente (falta configurar GOOGLE_GENERATIVE_AI_API_KEY o GROQ_API_KEY). Podés escribirnos por WhatsApp.', true);
  }

  let successfulModelName: string | null = null;
  let iterator: AsyncIterator<string> | null = null;
  let firstChunk = '';

  const now = Date.now();
  for (const [model, until] of unavailableUntil) {
    if (until <= now) unavailableUntil.delete(model);
  }
  const available = candidates.filter(candidate => !unavailableUntil.has(candidate.name));
  const ordered = [...available, ...candidates.filter(candidate => unavailableUntil.has(candidate.name))];
  for (const [index, candidate] of ordered.entries()) {
    requestSignal.throwIfAborted();
    const candidateController = new AbortController();
    const candidateSignal = AbortSignal.any([requestSignal, candidateController.signal]);
    const firstTokenTimer = setTimeout(() => candidateController.abort(), 4500);
    let iter: AsyncIterator<string> | undefined;
    let providerError: unknown;
    const attempt = beginAiAttempt(workflow, candidate.name, index + 1);
    try {
      const streamResult = streamText({
        model: candidate.model,
        system: systemPrompt,
        messages: conversationMessages,
        temperature: 0.65,
        abortSignal: candidateSignal,
        maxOutputTokens: 600,
        maxRetries: 0, // No esperar reintentos largos; saltar inmediatamente al siguiente candidato
        providerOptions: candidate.providerOptions,
        onFinish: ({ totalUsage }) => attempt.usage(totalUsage),
        onError: ({ error }) => { providerError = error; },
      });

      iter = streamResult.textStream[Symbol.asyncIterator]();
      const first = await withAbort(iter.next(), candidateSignal);
      clearTimeout(firstTokenTimer);

      // Si el stream terminó sin emitir texto (error 429, 503 o cuota agotada), pasar al siguiente modelo
      if (first.done || !first.value) {
        rememberUnavailable(candidate.name, providerError);
        attempt.finish(providerError ? 'error' : 'invalid', providerError);
        console.warn(`[Chat Fallback] Modelo ${candidate.name} no devolvió tokens, probando siguiente...`);
        candidateController.abort();
        closeCandidate(iter);
        continue;
      }

      firstChunk = first.value;
      attempt.first();
      const source = iter;
      iterator = {
        async next() {
          try {
            const result = await source.next();
            if (result.done) attempt.finish(providerError ? 'error' : 'ok', providerError);
            return result;
          } catch (error) { attempt.finish(requestSignal.aborted ? 'aborted' : 'error', error); throw error; }
        },
        async return() {
          attempt.finish('aborted');
          return source.return ? source.return() : { done: true, value: undefined };
        },
      };
      successfulModelName = candidate.name;
      console.info('[CentroAI Latency]', { model: candidate.name, contextMs,
        firstTextMs: Date.now() - startedAt, attempts: index + 1, deferredCandidates: candidates.length - available.length });
      break;
    } catch (candidateError) {
      if (!requestSignal.aborted) rememberUnavailable(candidate.name, providerError ?? candidateError);
      attempt.finish(requestSignal.aborted ? 'aborted' : candidateSignal.aborted ? 'timeout' : 'error', providerError ?? candidateError);
      candidateController.abort();
      closeCandidate(iter);
      requestSignal.throwIfAborted();
      const message = candidateError instanceof Error ? candidateError.message : String(candidateError);
      console.warn(`[Chat Fallback] Modelo ${candidate.name} no disponible (${message}), probando siguiente...`);
    } finally {
      clearTimeout(firstTokenTimer);
    }
  }

  if (!iterator || !successfulModelName) {
    throw new ChatServiceError(503, 'Nuestros servidores de atención automática están con alta demanda en este momento. Por favor contactanos por WhatsApp para recibir atención personalizada.', true);
  }

  return {
    iterator,
    firstChunk,
    successfulModelName,
    availableCars,
    contextMs,
  };
}

export async function logChatInteraction(params: ChatAuditRecord) {
  return saveChatLog(params);
}
