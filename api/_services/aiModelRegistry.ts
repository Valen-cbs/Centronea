import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import type { LanguageModel, streamText } from 'ai';

interface ModelCandidate {
  name: string;
  model: LanguageModel;
  providerOptions?: Parameters<typeof streamText>[0]['providerOptions'];
}

/**
 * Retorna la lista de modelos de IA candidatos en orden de prioridad y estabilidad según el contexto:
 * - Chat cliente (texto / audio): Groq tiene prioridad por respuesta ultra-rápida (LPU).
 * - Modo Parse: Flash-Lite primero para extraer fichas sin esperar a un modelo de razonamiento pesado.
 * Si el proveedor prioritario no responde o agota cuota, actúa automáticamente el otro como fallback de respaldo.
 */
export function getCandidateModels({ purpose = 'chat' }: { purpose?: 'chat' | 'parse' } = {}): ModelCandidate[] {
  const googleCandidates: ModelCandidate[] = [];
  const groqCandidates: ModelCandidate[] = [];

  // 1. Google Gemini (Líder en fluidez conversacional, 1M TPM y calidez en español)
  const googleApiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY;
  const configuredModel = (key: string, fallback: string) => process.env[key]?.trim() || fallback;
  const geminiChatModel = configuredModel('GEMINI_CHAT_MODEL', 'gemini-3.5-flash-lite');
  const geminiFallbackModel = configuredModel('GEMINI_FALLBACK_MODEL', 'gemini-3.6-flash');
  const geminiParseModel = configuredModel('GEMINI_PARSE_MODEL', 'gemini-3.5-flash-lite');
  const geminiParseFallbackModel = configuredModel('GEMINI_PARSE_FALLBACK_MODEL', 'gemini-3.6-flash');
  if (googleApiKey) {
    const google = createGoogleGenerativeAI({ apiKey: googleApiKey });
    const modelIds = purpose === 'parse'
      ? [geminiParseModel, geminiParseFallbackModel]
      : [geminiChatModel, geminiFallbackModel];
    for (const modelId of new Set(modelIds)) {
      const thinkingLevel = process.env[purpose === 'parse' ? 'GEMINI_PARSE_THINKING_LEVEL' : 'GEMINI_CHAT_THINKING_LEVEL'];
      // Gemini 3.8 y Pro no admiten "minimal"; respetar también modelos personalizados de otras familias.
      const defaultLevel = /gemini-3\.(?:5-flash-lite|6-flash)/.test(modelId) ? 'minimal' : 'low';
      const level = thinkingLevel && ['minimal', 'low', 'medium', 'high'].includes(thinkingLevel) ? thinkingLevel : defaultLevel;
      const compatibleLevel = level === 'minimal' && !/flash-lite|gemini-3\.6-flash|gemini-3-flash/.test(modelId) ? 'low' : level;
      googleCandidates.push({ name: `google:${modelId}`, model: google(modelId),
        ...(/^gemini-[34]/.test(modelId) ? { providerOptions: { google: { thinkingConfig: { thinkingLevel: compatibleLevel } } } } : {}),
      });
    }
  }

  // 2. Groq (Ultra-rápido por hardware LPU)
  const groqApiKey = process.env.GROQ_API_KEY;
  const groqParseModel = configuredModel('GROQ_PARSE_MODEL', 'qwen/qwen3.8-27b');
  const groqChatModel = configuredModel('GROQ_CHAT_MODEL', 'openai/gpt-oss-120b');
  if (groqApiKey) {
    const groq = createOpenAI({
      baseURL: 'https://api.groq.com/openai/v1',
      apiKey: groqApiKey,
    });
    if (purpose === 'parse') {
      groqCandidates.push({ name: `groq:${groqParseModel}`, model: groq.chat(groqParseModel) });
    }
    groqCandidates.push({ name: `groq:${groqChatModel}`, model: groq.chat(groqChatModel),
      ...(/^openai\/gpt-oss-/.test(groqChatModel) ? { providerOptions: { openai: { reasoningEffort: 'low' } } } : {}),
    });
  }

  // Priorización contextual:
  // - Chat cliente (texto o notas de audio en chat estándar): Groq primero, Gemini de respaldo.
  // - Carga de vehículos (Parse): Gemini primero, Groq de respaldo.
  if (purpose === 'chat') {
    return [...new Map([...groqCandidates, ...googleCandidates].map(candidate => [candidate.name, candidate])).values()];
  }

  return [...new Map([...googleCandidates, ...groqCandidates].map(candidate => [candidate.name, candidate])).values()];
}
