import { z } from 'zod';

export type TtsCommand = z.output<typeof ttsSchema>;
export type TranscriptionCommand = z.output<typeof transcribeSchema>;

export const MAX_MEDIA_BYTES = 3 * 1024 * 1024;
export const base64Schema = z.string().min(1).max(4 * Math.ceil(MAX_MEDIA_BYTES / 3))
  .regex(/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/, 'Base64 inválido');
export const transcribeSchema = z.object({
  audio: base64Schema,
  mimeType: z.string().regex(/^audio\/(webm|mp4|mpeg|mp3|wav|ogg)(;codecs=[\w-]+)?$/).default('audio/webm'),
  provider: z.literal('gemini').optional(),
  context: z.enum(['chat', 'admin']).optional(),
});
export const ttsSchema = z.object({
  text: z.string().trim().min(1, 'El texto a sintetizar es requerido.').max(5000),
  voice: z.string().regex(/^[a-z]{2}-[A-Z]{2}-[A-Za-z]+Neural$/).default('es-AR-TomasNeural'),
  rate: z.string().regex(/^[+-](?:[0-9]|[1-4][0-9]|50)%$/).default('+4%'),
});
