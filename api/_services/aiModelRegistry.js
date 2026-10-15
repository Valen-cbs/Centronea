import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';

/**
 * Retorna la lista de modelos de IA candidatos en orden de prioridad y estabilidad según el contexto:
 * - Modo Chat cliente (texto / audio no-live): Groq tiene prioridad por respuesta ultra-rápida (LPU).
 * - Modo Live (voz hablada en vivo): Gemini tiene prioridad por prosodia humana y calidez en dialecto rioplatense.
 * - Modo Parse (carga de fichas vehiculares de Miguel en Admin): modelos Gemini estables dedicados al parseo.
 * Si el proveedor prioritario no responde o agota cuota, actúa automáticamente el otro como fallback de respaldo.
 */
export function getCandidateModels({ isLive = false, purpose = 'chat' } = {}) {
  const googleCandidates = [];
  const groqCandidates = [];

  // 1. Google Gemini (Líder en fluidez conversacional, 1M TPM y calidez en español)
  const googleApiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY;
  const geminiChatModel = process.env.GEMINI_CHAT_MODEL || 'gemini-3.5-flash-lite';
  const geminiFallbackModel = process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.6-flash';
  const geminiParseModel = process.env.GEMINI_PARSE_MODEL || 'gemini-3.8-flash';
  const geminiParseFallbackModel = process.env.GEMINI_PARSE_FALLBACK_MODEL || 'gemini-3.5-flash-lite';
  if (googleApiKey) {
    const google = createGoogleGenerativeAI({ apiKey: googleApiKey });
    if (purpose === 'parse') {
      googleCandidates.push({ name: `google:${geminiParseModel}`, model: google(geminiParseModel) });
      googleCandidates.push({ name: `google:${geminiParseFallbackModel}`, model: google(geminiParseFallbackModel) });
    } else {
      googleCandidates.push({ name: `google:${geminiChatModel}`, model: google(geminiChatModel) });
      googleCandidates.push({ name: `google:${geminiFallbackModel}`, model: google(geminiFallbackModel) });
    }
  }

  // 2. Groq (Ultra-rápido por hardware LPU)
  const groqApiKey = process.env.GROQ_API_KEY;
  const groqParseModel = process.env.GROQ_PARSE_MODEL || 'qwen/qwen3.8-27b';
  const groqChatModel = process.env.GROQ_CHAT_MODEL || 'openai/gpt-oss-120b';
  if (groqApiKey) {
    const groq = createOpenAI({
      baseURL: 'https://api.groq.com/openai/v1',
      apiKey: groqApiKey,
    });
    if (purpose === 'parse') {
      groqCandidates.push({ name: `groq:${groqParseModel}`, model: groq.chat(groqParseModel) });
    }
    groqCandidates.push({ name: `groq:${groqChatModel}`, model: groq.chat(groqChatModel) });
  }

  // Priorización contextual:
  // - Chat cliente (texto o notas de audio en chat estándar): Groq primero, Gemini de respaldo.
  // - Modo llamada en vivo (Live) o Carga de vehículos (Parse): Gemini primero, Groq de respaldo.
  if (purpose === 'chat' && !isLive) {
    return [...groqCandidates, ...googleCandidates];
  }

  return [...googleCandidates, ...groqCandidates];
}
