import { CHAT_CONTEXT_MESSAGES } from '../../shared/chatLimits.ts';
import { withAbort } from '../_lib/abort.ts';
import { rememberData } from '../_lib/dataCache.ts';
import { streamText } from 'ai';
import type { ModelMessage } from 'ai';
import { buildAgentSystemPrompt, sanitizePromptText } from '../_lib/agentPrompt.ts';
import { getAgentInventorySnapshot } from '../_repositories/autosRepository.ts';
import { getConfigValue } from '../_repositories/configRepository.ts';
import { saveChatLog } from '../_repositories/chatLogsRepository.ts';
import type { ChatAuditRecord } from '../_repositories/chatLogsRepository.ts';
import type { ChatCommand } from '../_schemas/chatSchemas.ts';
import { getCandidateModels } from './aiModelRegistry.ts';
import type { ModelCandidate } from './aiModelRegistry.ts';
import { beginAiAttempt } from './aiUsageService.ts';
import { buildStockReply } from '../_lib/chatStockReply.ts';
import { buildVehiclePresetReply, CHAT_PRESET_CONFIG_KEY, matchPresetQuestion, normalizeOpening, parseChatPresetReplies } from '../_lib/chatPresetReply.ts';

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
  const rate = Number(quotedRate);
  const hasRate = Number.isFinite(rate) && rate > 0;
  return cars.map(car => ({
    ...car,
    precio_usd: car.precio !== null ? Number(car.precio) : hasRate && car.precio_ars !== null ? Math.round(Number(car.precio_ars) / rate) : null,
    precio_ars: car.precio_ars !== null ? Number(car.precio_ars) : hasRate && car.precio !== null ? Math.round(Number(car.precio) * rate) : null,
    foto_url: car.foto_principal,
  }));
}

function getBusinessGuide() {
  return rememberData('config', { type: 'agent-guide' },
    () => getConfigValue('agent_business_guide', null), { ttlSeconds: 120 });
}

async function getPresetReplies() {
  try {
    return await rememberData('config', { type: 'chat-preset-replies' },
      async () => parseChatPresetReplies(await getConfigValue(CHAT_PRESET_CONFIG_KEY)), { ttlSeconds: 120 });
  } catch {
    console.warn('[CentroAI] No se pudieron leer las respuestas predeterminadas.');
    return null;
  }
}

export function sanitizeUserMessage(content: string) {
  return sanitizePromptText(content).trim();
}

type AgentInventory = Awaited<ReturnType<typeof getAgentInventory>>;
type ChatOptions = Pick<ChatCommand, 'sessionId' | 'currentCarId' | 'inputMode'> & { signal?: AbortSignal };
type ProviderRequest = {
  system: string;
  messages: ModelMessage[];
  workflow: 'chat' | 'voiceChat';
  signal: AbortSignal;
};

const FIRST_TEXT_TIMEOUT_MS = 4500;
const FIRST_TURN_BACKUP_DELAY_MS = 1100;
const greetings = /^(?:hola(?: (?:buen dia|buenos dias|buenas(?: tardes| noches)?))?|buen dia|buenos dias|buenas(?: tardes| noches)?)$/;

function immediateReply(firstChunk: string, successfulModelName: string, availableCars: AgentInventory, startedAt: number) {
  const iterator: AsyncIterator<string> = { next: async () => ({ done: true, value: undefined }) };
  return { iterator, firstChunk, successfulModelName, availableCars, contextMs: Date.now() - startedAt };
}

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

function startCandidate(candidate: ModelCandidate, number: number, { workflow, signal, ...input }: ProviderRequest) {
  const controller = new AbortController();
  const candidateSignal = AbortSignal.any([signal, controller.signal]);
  const deadline = setTimeout(() => controller.abort(new DOMException('No llegó texto del modelo.', 'TimeoutError')), FIRST_TEXT_TIMEOUT_MS);
  const attempt = beginAiAttempt(workflow, candidate.name, number);
  let source: AsyncIterator<string> | undefined;
  let providerError: unknown;
  let streaming = false;

  const close = () => {
    controller.abort();
    closeCandidate(source);
    source = undefined;
  };

  const result = (async () => {
    try {
      const stream = streamText({
        ...input, model: candidate.model, temperature: 0.65, abortSignal: candidateSignal,
        maxOutputTokens: 600, maxRetries: 0, providerOptions: candidate.providerOptions,
        onFinish: ({ totalUsage }) => attempt.usage(totalUsage),
        onError: ({ error }) => { providerError = error; },
      });
      const reader = stream.textStream[Symbol.asyncIterator]();
      source = reader;
      let firstChunk = '';
      while (!firstChunk.trim()) {
        const first = await withAbort(reader.next(), candidateSignal);
        if (first.done) {
          rememberUnavailable(candidate.name, providerError);
          attempt.finish(providerError ? 'error' : 'invalid', providerError);
          return null;
        }
        firstChunk += first.value;
      }

      attempt.first();
      streaming = true;
      const iterator: AsyncIterator<string> = {
        async next() {
          try {
            const part = await withAbort(reader.next(), candidateSignal);
            if (part.done) {
              if (providerError) throw providerError;
              attempt.finish('ok');
            }
            return part;
          } catch (error) { attempt.finish(signal.aborted ? 'aborted' : 'error', error); throw error; }
        },
        async return() {
          attempt.finish('aborted');
          close();
          return { done: true, value: undefined };
        },
      };
      return { iterator, firstChunk, successfulModelName: candidate.name };
    } catch (error) {
      const timeout = controller.signal.reason?.name === 'TimeoutError';
      const cancelled = candidateSignal.aborted && !timeout;
      if (!cancelled) {
        rememberUnavailable(candidate.name, providerError ?? error);
        console.warn(`[Chat Fallback] Modelo ${candidate.name} sin respuesta:`, error instanceof Error ? error.message : String(error));
      }
      attempt.finish(cancelled ? 'aborted' : timeout ? 'timeout' : 'error', providerError ?? error);
      return null;
    } finally {
      clearTimeout(deadline);
      if (!streaming) close();
    }
  })();

  return { result, cancel() {
    if (streaming) { attempt.finish('aborted'); close(); }
    else controller.abort();
  } };
}

async function openFirstTurn(primaryModel: ModelCandidate, backupModel: ModelCandidate, input: ProviderRequest) {
  const primary = startCandidate(primaryModel, 1, input);
  const lead = primary.result.then(reply => ({ reply, attempt: primary }));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const shortcut = await Promise.race([
    lead, new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), FIRST_TURN_BACKUP_DELAY_MS); }),
  ]);
  clearTimeout(timer);
  if (shortcut?.reply) return { reply: shortcut.reply, attempts: 1 };

  input.signal.throwIfAborted();
  const backup = startCandidate(backupModel, 2, input);
  const alternate = backup.result.then(reply => ({ reply, attempt: backup }));
  const first = shortcut ?? await Promise.race([lead, alternate]);
  const remaining = first.attempt === primary ? alternate : lead;
  if (first.reply) {
    (first.attempt === primary ? backup : primary).cancel();
    return { reply: first.reply, attempts: 2 };
  }
  return { reply: (await remaining).reply, attempts: 2 };
}

export async function processChatStream(messages: ChatCommand['messages'], options: ChatOptions = {}) {
  const startedAt = Date.now();
  const requestSignal = options.signal || AbortSignal.timeout(45_000);
  requestSignal.throwIfAborted();
  const opening = messages.length === 1 && messages[0].role === 'user' ? normalizeOpening(messages[0].content) : null;
  if (!options.currentCarId && opening && greetings.test(opening)) {
    return immediateReply('¡Hola! ¿Cómo te puedo ayudar? Puedo mostrarte los autos disponibles o responder tus consultas de financiación.',
      'assistant:greeting', [], startedAt);
  }
  const preset = opening ? matchPresetQuestion(opening, Boolean(options.currentCarId)) : null;
  if (preset?.scope === 'general' && preset.key !== 'stock') {
    const replies = await withAbort(getPresetReplies(), requestSignal);
    if (replies) return immediateReply(replies[preset.key], `preset:${preset.key}`, [], startedAt);
  }
  const inventory = getAgentInventory();
  let availableCars: AgentInventory;
  let businessGuide: Awaited<ReturnType<typeof getBusinessGuide>>;
  const workflow = options.inputMode === 'voice' ? 'voiceChat' : 'chat';
  let candidates: Awaited<ReturnType<typeof getCandidateModels>>;

  try {
    if (preset?.scope === 'general' && preset.key === 'stock') {
      const [stock, replies] = await withAbort(Promise.all([inventory, getPresetReplies()]), requestSignal);
      const reply = buildStockReply(stock, replies);
      if (reply) return immediateReply(reply, 'catalog:stock', stock, startedAt);
    }
    if (preset?.scope === 'vehicle' && opening) {
      const [stock, replies] = await withAbort(Promise.all([inventory, getPresetReplies()]), requestSignal);
      if (replies) {
        const car = stock.find(vehicle => vehicle.id === options.currentCarId);
        const reply = buildVehiclePresetReply(preset.key, opening, car, replies);
        if (reply) return immediateReply(reply, `preset:${preset.key}`, stock, startedAt);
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

  const now = Date.now();
  for (const [model, until] of unavailableUntil) {
    if (until <= now) unavailableUntil.delete(model);
  }
  const available = candidates.filter(candidate => !unavailableUntil.has(candidate.name));
  const ordered = [...available, ...candidates.filter(candidate => unavailableUntil.has(candidate.name))];
  const input = { system: systemPrompt, messages: conversationMessages, workflow, signal: requestSignal } satisfies ProviderRequest;
  const [primary, backup] = available;
  let attempts = 0;
  let reply: Awaited<ReturnType<typeof startCandidate>['result']> = null;
  if (opening && primary && backup && primary.provider !== backup.provider) {
    ({ reply, attempts } = await openFirstTurn(primary, backup, input));
  }
  while (!reply && attempts < ordered.length) {
    requestSignal.throwIfAborted();
    const candidate = ordered[attempts];
    reply = await startCandidate(candidate, ++attempts, input).result;
  }
  if (requestSignal.aborted) {
    closeCandidate(reply?.iterator);
    requestSignal.throwIfAborted();
  }
  if (!reply) {
    throw new ChatServiceError(503, 'Nuestros servidores de atención automática están con alta demanda en este momento. Por favor contactanos por WhatsApp para recibir atención personalizada.', true);
  }

  console.info('[CentroAI Latency]', {
    model: reply.successfulModelName, contextMs, firstTextMs: Date.now() - startedAt,
    attempts, deferredCandidates: candidates.length - available.length,
  });
  return { ...reply, availableCars, contextMs };
}

export async function logChatInteraction(params: ChatAuditRecord) {
  return saveChatLog(params);
}
