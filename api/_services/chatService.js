import { streamText } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import { buildAgentSystemPrompt } from '../_lib/agentPrompt.js';
import { getAllAvailableCarsForAgent } from '../_repositories/autosRepository.js';
import { getConfigValue } from '../_repositories/configRepository.js';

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
    getConfigValue('usd_to_ars_rate', 1450),
    getConfigValue('agent_business_guide', null),
  ]);

  const rate = Number.isFinite(Number(rawRate)) && Number(rawRate) > 0 ? Number(rawRate) : 1450;
  const availableCars = await getAllAvailableCarsForAgent(rate);

  cachedContext = {
    data: { availableCars, businessGuide: fetchedGuide },
    timestamp: now,
  };

  return cachedContext.data;
}

// Obtiene la lista de candidatos de modelos gratuitos por orden de prioridad
function getCandidateModels() {
  const candidates = [];

  // 1. Groq (Ultra-rápido ~300ms) si está configurado en .env
  const groqApiKey = process.env.GROQ_API_KEY;
  if (groqApiKey) {
    const groq = createOpenAI({
      baseURL: 'https://api.groq.com/openai/v1',
      apiKey: groqApiKey,
    });
    candidates.push({ name: 'groq:llama-3.3-70b-versatile', model: groq('llama-3.3-70b-versatile') });
    candidates.push({ name: 'groq:llama-3.1-8b-instant', model: groq('llama-3.1-8b-instant') });
  }

  // 2. Google Gemini (Prioridad a modelos Lite ultra-rápidos de producción)
  const googleApiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY;
  if (googleApiKey) {
    const google = createGoogleGenerativeAI({ apiKey: googleApiKey });
    // 1. Modelos Lite ultra-rápidos (~1s): Máxima estabilidad en producción
    candidates.push({ name: 'google:gemini-3.5-flash-lite', model: google('gemini-3.5-flash-lite') });
    candidates.push({ name: 'google:gemini-flash-lite-latest', model: google('gemini-flash-lite-latest') });
    // 2. Respaldo secundario si los anteriores no estuvieran disponibles
    candidates.push({ name: 'google:gemini-3.6-flash', model: google('gemini-3.6-flash') });
    candidates.push({ name: 'google:gemini-flash-latest', model: google('gemini-flash-latest') });
  }

  return candidates;
}

export async function processChatStream(messages) {
  let availableCars = [];
  let businessGuide = null;
  
  try {
    const context = await getCachedAgentContext();
    availableCars = context.availableCars;
    businessGuide = context.businessGuide;
  } catch (dbError) {
    console.error('[Chat API] Error al obtener datos de DB:', dbError);
  }

  // Generación Pura y Síncrona del Prompt (SRP cumplido)
  const systemPrompt = buildAgentSystemPrompt(availableCars, businessGuide);
  
  const conversationMessages = messages.slice(-10).map((m) => ({
    role: m.role,
    content: m.content,
  }));

  const candidates = getCandidateModels();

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
        temperature: 0.65,
        maxTokens: 600,
        maxRetries: 0, // No esperar reintentos largos; saltar inmediatamente al siguiente candidato
      });

      const iter = streamResult.textStream[Symbol.asyncIterator]();
      const first = await iter.next();

      firstChunk = first.done ? '' : first.value;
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
