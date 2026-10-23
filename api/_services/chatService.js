import { getExchangeRate } from './configService.js';
import { withAbort } from '../_lib/abort.js';
import { rememberData } from '../_lib/dataCache.js';
import { streamText } from 'ai';
import { buildAgentSystemPrompt, sanitizePromptText } from '../_lib/agentPrompt.js';
import { getAllAvailableCarsForAgent } from '../_repositories/autosRepository.js';
import { getConfigValue } from '../_repositories/configRepository.js';
import { saveChatLog } from '../_repositories/chatLogsRepository.js';
import { getCandidateModels } from './aiModelRegistry.js';

export class ChatServiceError extends Error {
  constructor(status, message, fallbackToWhatsApp = false) {
    super(message);
    this.status = status;
    this.fallbackToWhatsApp = fallbackToWhatsApp;
  }
}

async function getAgentContext() {
  const [rate, businessGuide, cars] = await Promise.all([
    getExchangeRate(),
    rememberData('config', { type: 'agent-guide' },
      () => getConfigValue('agent_business_guide', null), { ttlSeconds: 120 }),
    rememberData('vehicles', { type: 'agent-cars' },
      () => getAllAvailableCarsForAgent(), { ttlSeconds: 120 }),
  ]);
  const availableCars = cars.map(car => ({
    ...car,
    precio_usd: car.precio !== null ? Number(car.precio) : car.precio_ars !== null ? Math.round(Number(car.precio_ars) / rate) : null,
    precio_ars: car.precio_ars !== null ? Number(car.precio_ars) : car.precio !== null ? Math.round(Number(car.precio) * rate) : null,
    foto_url: car.foto_principal,
  }));
  return { availableCars, businessGuide };
}

export function sanitizeUserMessage(content) {
  return sanitizePromptText(content).trim();
}

export async function processChatStream(messages, options = {}) {
  const startedAt = Date.now();
  const isLive = Boolean(options.isLive || options.sessionId === 'live-voice-session');
  let availableCars = [];
  let businessGuide = null;
  
  try {
    const context = await getAgentContext();
    availableCars = context.availableCars;
    businessGuide = context.businessGuide;
  } catch (dbError) {
    console.error('[Chat API] Error al obtener datos de DB:', dbError);
    throw new ChatServiceError(503, 'No pude verificar el inventario. Reintentá en unos instantes.', true);
  }

  // El asistente debe conocer la totalidad del stock disponible para responder con precisión sobre cualquier auto
  const carsForPrompt = availableCars;
  const currentCar = options.currentCarId
    ? availableCars.find((c) => String(c.id) === String(options.currentCarId)) || null
    : null;
  const systemPrompt = buildAgentSystemPrompt(carsForPrompt, businessGuide, { isLive, currentCar });
  const contextMs = Date.now() - startedAt;

  // En modo Live optimizamos la latencia limitando el contexto a los últimos 6 turnos y limpiando artefactos visuales previos
  const conversationMessages = messages.slice(isLive ? -6 : -10).map((m) => {
    if (m.role === 'user') {
      return {
        role: 'user',
        content: sanitizeUserMessage(m.content),
      };
    }
    return {
      role: m.role,
      content: isLive
        ? m.content
            .replace(/\[\s*(?:ver\s+auto|ver\s+ficha|ver\s+m[aá]s|click|hablar\s+con\s+miguel)[^\]]*\]\([^)]*\)/gi, '')
            .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
            .replace(/(?:[-–—|•/,.]\s*)?\b(?:ver\s+el\s+auto|ver\s+auto|ver\s+ficha|ver\s+m[aá]s|hac[eé]\s+clic)\b\.?/gi, '')
            .trim()
        : m.content,
    };
  });

  const candidates = getCandidateModels({ isLive });

  if (candidates.length === 0) {
    throw new ChatServiceError(503, 'El asesor virtual no está disponible temporalmente (falta configurar GOOGLE_GENERATIVE_AI_API_KEY o GROQ_API_KEY). Podés escribirnos por WhatsApp.', true);
  }

  let successfulModelName = null;
  let iterator = null;
  let firstChunk = '';

  const requestSignal = options.signal || AbortSignal.timeout(45000);
  for (const candidate of candidates) {
    requestSignal.throwIfAborted();
    const candidateController = new AbortController();
    const candidateSignal = AbortSignal.any([requestSignal, candidateController.signal]);
    const firstTokenTimer = setTimeout(() => candidateController.abort(), 4500);
    let iter;
    try {
      const streamResult = streamText({
        model: candidate.model,
        system: systemPrompt,
        messages: conversationMessages,
        temperature: isLive ? 0.7 : 0.65,
        abortSignal: candidateSignal,
        maxOutputTokens: isLive ? 180 : 600,
        maxRetries: 0, // No esperar reintentos largos; saltar inmediatamente al siguiente candidato
        providerOptions: candidate.providerOptions,
      });

      iter = streamResult.textStream[Symbol.asyncIterator]();
      const first = await withAbort(iter.next(), candidateSignal);
      clearTimeout(firstTokenTimer);

      // Si el stream terminó sin emitir texto (error 429, 503 o cuota agotada), pasar al siguiente modelo
      if (first.done || !first.value) {
        console.warn(`[Chat Fallback] Modelo ${candidate.name} no devolvió tokens, probando siguiente...`);
        candidateController.abort();
        await iter.return?.();
        continue;
      }

      firstChunk = first.value;
      iterator = iter;
      successfulModelName = candidate.name;
      console.info('[CentroAI Latency]', { model: candidate.name, contextMs,
        firstTextMs: Date.now() - startedAt, attempts: candidates.indexOf(candidate) + 1 });
      break; 
    } catch (candidateError) {
      candidateController.abort();
      try { await iter?.return?.(); } catch {}
      requestSignal.throwIfAborted();
      console.warn(`[Chat Fallback] Modelo ${candidate.name} no disponible (${candidateError?.message || candidateError}), probando siguiente...`);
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
    availableCars
  };
}

export async function logChatInteraction(params) {
  return saveChatLog(params);
}
