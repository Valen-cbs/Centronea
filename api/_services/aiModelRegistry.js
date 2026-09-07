import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';

/**
 * Retorna la lista de modelos de IA candidatos en orden de prioridad y estabilidad.
 * Soporta fallbacks automáticos para tolerancia a fallos y picos de demanda.
 */
export function getCandidateModels() {
  const candidates = [];

  // 1. Groq (Ultra-rápido ~300ms) si está configurado
  const groqApiKey = process.env.GROQ_API_KEY;
  if (groqApiKey) {
    const groq = createOpenAI({
      baseURL: 'https://api.groq.com/openai/v1',
      apiKey: groqApiKey,
    });
    candidates.push({ name: 'groq:llama-3.3-70b-versatile', model: groq('llama-3.3-70b-versatile') });
    candidates.push({ name: 'groq:llama-3.1-8b-instant', model: groq('llama-3.1-8b-instant') });
  }

  // 2. Google Gemini (Modelos con fallback en cascada)
  const googleApiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY;
  if (googleApiKey) {
    const google = createGoogleGenerativeAI({ apiKey: googleApiKey });
    // Modelos Flash-Lite ultra-rápidos (<1s) y con cuota fresca sin saturación
    candidates.push({ name: 'google:gemini-3.5-flash-lite', model: google('gemini-3.5-flash-lite') });
    candidates.push({ name: 'google:gemini-3.1-flash-lite', model: google('gemini-3.1-flash-lite') });
    candidates.push({ name: 'google:gemini-flash-lite-latest', model: google('gemini-flash-lite-latest') });
    // Modelos secundarios de respaldo
    candidates.push({ name: 'google:gemini-3.6-flash', model: google('gemini-3.6-flash') });
    candidates.push({ name: 'google:gemini-3.5-flash', model: google('gemini-3.5-flash') });
    candidates.push({ name: 'google:gemini-flash-latest', model: google('gemini-flash-latest') });
  }

  return candidates;
}
