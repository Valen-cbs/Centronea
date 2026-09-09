import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';

/**
 * Retorna la lista de modelos de IA candidatos en orden de prioridad y estabilidad.
 * En modo Live (voz hablada), Gemini tiene prioridad por su prosodia humana,
 * calidez y dialecto rioplatense sin sonar acartonado ni robotizado.
 */
export function getCandidateModels({ isLive = false } = {}) {
  const googleCandidates = [];
  const groqCandidates = [];

  // 1. Google Gemini (Líder en fluidez conversacional y calidez en español)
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
    groqCandidates.push({ name: 'groq:openai/gpt-oss-120b', model: groq.chat('openai/gpt-oss-120b') });
    groqCandidates.push({ name: 'groq:openai/gpt-oss-20b', model: groq.chat('openai/gpt-oss-20b') });
    groqCandidates.push({ name: 'groq:qwen/qwen3.8-27b', model: groq.chat('qwen/qwen3.8-27b') });
    groqCandidates.push({ name: 'groq:llama-3.3-70b-versatile', model: groq.chat('llama-3.3-70b-versatile') });
    groqCandidates.push({ name: 'groq:llama-3.1-8b-instant', model: groq.chat('llama-3.1-8b-instant') });
  }

  // En modo Live priorizamos Gemini para garantizar voz humana y natural. Groq queda como fallback.
  if (isLive) {
    return [...googleCandidates, ...groqCandidates];
  }

  // En chat de texto estándar, Groq provee mínima latencia de streaming con fallback a Gemini.
  return [...groqCandidates, ...googleCandidates];
}
