import { z } from 'zod';

export const aiProfileNames = {
  medium: 'Mediano', powerful: 'Potente', groqChat: 'Chat Groq', groqDraft: 'Borrador Groq',
  dictation: 'Dictado', visionBackup: 'Respaldo para imágenes',
} as const;
export const aiWorkflowNames = {
  chat: 'Chat escrito', voiceChat: 'Respuesta al chat por voz', chatDictation: 'Dictado del chat',
  adminDictation: 'Dictado de edición de autos', parse: 'Edición escrita de autos',
  voiceParse: 'Interpretación de edición por voz', vision: 'Fotos de financiación', catalog: 'Sugerencias del catálogo',
} as const;
export const aiCapability = {
  chat: 'stream', voiceChat: 'stream', chatDictation: 'audio', adminDictation: 'audio',
  parse: 'json', voiceParse: 'json', vision: 'image', catalog: 'json',
} as const;
export const profileIdSchema = z.enum(['medium', 'powerful', 'groqChat', 'groqDraft', 'dictation', 'visionBackup']);
export const workflowSchema = z.enum(['chat', 'voiceChat', 'chatDictation', 'adminDictation', 'parse', 'voiceParse', 'vision', 'catalog']);
export const modelRefSchema = z.strictObject({
  provider: z.enum(['google', 'groq']), id: z.string().trim().regex(/^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,119}$/),
});
export const aiPolicySchema = z.strictObject({
  profiles: z.record(profileIdSchema, modelRefSchema),
  routes: z.record(workflowSchema, z.array(profileIdSchema).min(1).max(4).refine(items => new Set(items).size === items.length)),
  weeklyCatalog: z.boolean(),
}).refine(policy => policy.routes.catalog.length <= 2, { path: ['routes', 'catalog'], message: 'El informe de catálogo admite un respaldo.' });
export type AiPolicy = z.infer<typeof aiPolicySchema>;
export type ModelRef = z.infer<typeof modelRefSchema>;
export type AiWorkflow = z.infer<typeof workflowSchema>;
export type AiCapability = typeof aiCapability[AiWorkflow];
export type AiProfile = z.infer<typeof profileIdSchema>;
export type AiModelOption = ModelRef & { label: string; capabilities: AiCapability[] };
export type ModelListing = { provider: ModelRef['provider']; checkedAt: string | null; models: AiModelOption[]; unavailable: boolean };
export type PolicyRevision = { revision: number; policy: AiPolicy; canRestore: boolean };
export type AiUsageDay = { day: string; workflow: AiWorkflow; provider: string; model: string; attempts: number;
  failures: number; fallbacks: number; measured: number; input_tokens: number | null; output_tokens: number | null;
  audio_seconds: number | null; avg_ms: number; avg_first_ms: number | null; outcome: string; status_code: number | null };
export type CatalogAdvice = { id: string; vehicle: string; issue: string; suggestion: string };
export type CatalogReport = { createdAt: string; items: CatalogAdvice[]; source: 'rules' | 'ai' };

export const defaultAiPolicy: AiPolicy = {
  profiles: {
    medium: { provider: 'google', id: 'gemini-3.5-flash-lite' }, powerful: { provider: 'google', id: 'gemini-3.6-flash' },
    groqChat: { provider: 'groq', id: 'openai/gpt-oss-120b' }, groqDraft: { provider: 'groq', id: 'qwen/qwen3.8-27b' },
    dictation: { provider: 'groq', id: 'whisper-large-v3-turbo' }, visionBackup: { provider: 'google', id: 'gemini-flash-lite-latest' },
  },
  routes: {
    chat: ['groqChat', 'medium', 'powerful'], voiceChat: ['groqChat', 'medium', 'powerful'],
    chatDictation: ['dictation', 'medium', 'powerful'], adminDictation: ['dictation', 'medium', 'powerful'],
    parse: ['medium', 'powerful', 'groqDraft', 'groqChat'], voiceParse: ['medium', 'powerful', 'groqDraft', 'groqChat'],
    vision: ['medium', 'visionBackup'], catalog: ['medium', 'powerful'],
  },
  weeklyCatalog: false,
};

export const modelKey = ({ provider, id }: ModelRef) => `${provider}:${id}`;
