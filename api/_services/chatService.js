import { streamText } from 'ai';
import { buildAgentSystemPrompt } from '../_lib/agentPrompt.js';
import { getAllAvailableCarsForAgent } from '../_repositories/autosRepository.js';
import { getConfigValue } from '../_repositories/configRepository.js';
import { getCandidateModels } from './aiModelRegistry.js';

export class ChatServiceError extends Error {
  constructor(status, message, fallbackToWhatsApp = false) {
    super(message);
    this.status = status;
    this.fallbackToWhatsApp = fallbackToWhatsApp;
  }
}

// Caché en memoria para evitar saturar Neon DB en cada mensaje del usuario (TTL 60s)
let cachedContext = {
  data: null,
  timestamp: 0,
};
const CACHE_TTL_MS = 60 * 1000;

async function getCachedAgentContext() {
  const now = Date.now();
  if (cachedContext.data && now - cachedContext.timestamp < CACHE_TTL_MS) {
    return cachedContext.data;
  }

  const [rawRate, fetchedGuide] = await Promise.all([
    getConfigValue('usd_to_ars_rate', null),
    getConfigValue('agent_business_guide', null),
  ]);

  const rate = Number.isFinite(Number(rawRate)) && Number(rawRate) > 0 ? Number(rawRate) : null;
  const availableCars = await getAllAvailableCarsForAgent(rate);

  cachedContext = {
    data: { availableCars, businessGuide: fetchedGuide },
    timestamp: now,
  };

  return cachedContext.data;
}

export async function processChatStream(messages, options = {}) {
  const isLive = Boolean(options.isLive || options.sessionId === 'live-voice-session');
  let availableCars = [];
  let businessGuide = null;
  
  try {
    const context = await getCachedAgentContext();
    availableCars = context.availableCars;
    businessGuide = context.businessGuide;
  } catch (dbError) {
    console.error('[Chat API] Error al obtener datos de DB:', dbError);
  }

  // Optimización de latencia (TTFT) y tokens: limitamos el tamaño del inventario inyectado
  const carsForPrompt = isLive ? availableCars.slice(0, 30) : availableCars.slice(0, 60);
  const systemPrompt = buildAgentSystemPrompt(carsForPrompt, businessGuide, { isLive });
  
  // En modo Live optimizamos la latencia limitando el contexto a los últimos 6 turnos y limpiando artefactos visuales previos
  const conversationMessages = messages.slice(isLive ? -6 : -10).map((m) => ({
    role: m.role,
    content: isLive && m.role === 'assistant'
      ? m.content
          .replace(/\[\s*(?:ver\s+auto|ver\s+ficha|ver\s+m[aá]s|click|hablar\s+con\s+miguel)[^\]]*\]\([^)]*\)/gi, '')
          .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
          .replace(/(?:[-–—|•/,\.]\s*)?\b(?:ver\s+el\s+auto|ver\s+auto|ver\s+ficha|ver\s+m[aá]s|hac[eé]\s+clic)\b\.?/gi, '')
          .trim()
      : m.content,
  }));

  const candidates = getCandidateModels({ isLive });

  if (candidates.length === 0) {
    throw new ChatServiceError(503, 'El asesor virtual no está disponible temporalmente (falta configurar GOOGLE_GENERATIVE_AI_API_KEY o GROQ_API_KEY). Podés escribirnos por WhatsApp.', true);
  }

  let successfulModelName = null;
  let iterator = null;
  let firstChunk = '';

  for (const candidate of candidates) {
    try {
      const streamResult = streamText({
        model: candidate.model,
        system: systemPrompt,
        messages: conversationMessages,
        temperature: isLive ? 0.7 : 0.65,
        maxTokens: isLive ? 180 : 600,
        maxRetries: 0, // No esperar reintentos largos; saltar inmediatamente al siguiente candidato
      });

      const iter = streamResult.textStream[Symbol.asyncIterator]();
      const first = await iter.next();

      // Si el stream terminó sin emitir texto (error 429, 503 o cuota agotada), pasar al siguiente modelo
      if (first.done || !first.value) {
        console.warn(`[Chat Fallback] Modelo ${candidate.name} no devolvió tokens, probando siguiente...`);
        continue;
      }

      firstChunk = first.value;
      iterator = iter;
      successfulModelName = candidate.name;
      break; 
    } catch (candidateError) {
      console.warn(`[Chat Fallback] Modelo ${candidate.name} no disponible (${candidateError?.message || candidateError}), probando siguiente...`);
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
