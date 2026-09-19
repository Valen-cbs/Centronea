import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';

/**
 * Retorna la lista de modelos de IA candidatos en orden de prioridad y estabilidad.
 * En modo Live (voz hablada), Gemini tiene prioridad por su prosodia humana,
 * calidez y dialecto rioplatense sin sonar acartonado ni robotizado.
 */
export function getCandidateModels({ isLive = false, purpose = 'chat' } = {}) {
  const googleCandidates = [];
  const groqCandidates = [];

  // 1. Google Gemini (Líder en fluidez conversacional, 1M TPM y calidez en español)
  const googleApiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY;
  if (googleApiKey) {
    const google = createGoogleGenerativeAI({ apiKey: googleApiKey });
    googleCandidates.push({ name: 'google:gemini-3.5-flash-lite', model: google('gemini-3.5-flash-lite') });
    googleCandidates.push({ name: 'google:gemini-3.6-flash', model: google('gemini-3.6-flash') });
  }

  // 2. Groq (Ultra-rápido por hardware LPU)
  const groqApiKey = process.env.GROQ_API_KEY;
  if (groqApiKey) {
    const groq = createOpenAI({
      baseURL: 'https://api.groq.com/openai/v1',
      apiKey: groqApiKey,
    });
    if (purpose === 'parse') {
      groqCandidates.push({ name: 'groq:qwen/qwen3.8-27b', model: groq.chat('qwen/qwen3.8-27b') });
    }
    groqCandidates.push({ name: 'groq:openai/gpt-oss-120b', model: groq.chat('openai/gpt-oss-120b') });
  }

  // Para tareas de parseo corto de vehículos, Groq es prioritario por su bajísima latencia sub-300ms.
  if (purpose === 'parse' && !isLive) {
    return [...groqCandidates, ...googleCandidates];
  }

  // Para chat conversacional y modo Live (con inventario extenso), Gemini es prioritario
  // por su cuota generosa de 1.000.000 TPM (evita errores 429 de Groq) y dialecto rioplatense natural.
  return [...googleCandidates, ...groqCandidates];
}
