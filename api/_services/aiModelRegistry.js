import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';

/**
 * Retorna la lista de modelos de IA candidatos en orden de prioridad y estabilidad.
 * En modo Live (voz hablada), Gemini tiene prioridad por su prosodia humana,
 * calidez y dialecto rioplatense sin sonar acartonado ni robotizado.
 */
export function getCandidateModels({ isLive = false, purpose = 'chat' } = {}) {
  void isLive;
  const googleCandidates = [];
  const groqCandidates = [];

  // 1. Google Gemini (Líder en fluidez conversacional, 1M TPM y calidez en español)
  const googleApiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY;
  if (googleApiKey) {
    const google = createGoogleGenerativeAI({ apiKey: googleApiKey });
    googleCandidates.push({ name: 'google:gemini-2.5-flash', model: google('gemini-2.5-flash') });
    googleCandidates.push({ name: 'google:gemini-2.5-flash-lite', model: google('gemini-2.5-flash-lite') });
    googleCandidates.push({ name: 'google:gemini-2.0-flash', model: google('gemini-2.0-flash') });
  }

  // 2. Groq (Ultra-rápido por hardware LPU)
  const groqApiKey = process.env.GROQ_API_KEY;
  if (groqApiKey) {
    const groq = createOpenAI({
      baseURL: 'https://api.groq.com/openai/v1',
      apiKey: groqApiKey,
    });
    if (purpose === 'parse') {
      groqCandidates.push({ name: 'groq:llama-3.3-70b-versatile', model: groq.chat('llama-3.3-70b-versatile') });
    }
    groqCandidates.push({ name: 'groq:llama-3.1-8b-instant', model: groq.chat('llama-3.1-8b-instant') });
  }

  // Google Gemini tiene máxima prioridad por su fluidez conversacional rioplatense,
  // redacción comercial limpia y cuota de 1.000.000 TPM sin saturación.
  // Groq actúa como fallback ultra-rápido de respaldo.
  return [...googleCandidates, ...groqCandidates];
}

