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
  const geminiChatModel = process.env.GEMINI_CHAT_MODEL || 'gemini-3.6-flash';
  const geminiFallbackModel = process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.5-flash-lite';
  if (googleApiKey) {
    const google = createGoogleGenerativeAI({ apiKey: googleApiKey });
    googleCandidates.push({ name: `google:${geminiChatModel}`, model: google(geminiChatModel) });
    googleCandidates.push({ name: `google:${geminiFallbackModel}`, model: google(geminiFallbackModel) });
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

  // Google Gemini tiene máxima prioridad por su fluidez conversacional rioplatense,
  // redacción comercial limpia y cuota de 1.000.000 TPM sin saturación.
  // Groq actúa como fallback ultra-rápido de respaldo.
  return [...googleCandidates, ...groqCandidates];
}

