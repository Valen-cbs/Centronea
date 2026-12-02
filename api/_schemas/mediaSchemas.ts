import { z } from 'zod';
import { AUDIO_VOCABULARY_LIMIT, MAX_AUDIO_BYTES } from '../../shared/mediaTransport.ts';

export type TtsCommand = z.output<typeof ttsSchema>;
export type TranscriptionCommand = z.output<typeof transcribeSchema>;

export const MAX_MEDIA_BYTES = MAX_AUDIO_BYTES;
export const base64Schema = z.string().min(1).max(4 * Math.ceil(MAX_MEDIA_BYTES / 3))
  .regex(/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/, 'Base64 inválido');
export const transcriptionOptionsSchema = z.object({
  mimeType: z.string().trim().regex(/^audio\/(webm|mp4|m4a|mpeg|mp3|wav|ogg)(\s*;\s*codecs\s*=\s*(?:"[\w., -]+"|[\w.,-]+))?$/i)
    .default('audio/webm').transform(value => value.split(';')[0].trim().toLowerCase()),
  provider: z.literal('gemini').optional(),
  context: z.enum(['chat', 'admin']).optional(),
  vocabulary: z.string().trim().max(AUDIO_VOCABULARY_LIMIT).optional(),
});
export const transcribeSchema = transcriptionOptionsSchema.extend({ audio: base64Schema });
export const ttsSchema = z.object({
  text: z.string().trim().min(1, 'El texto a sintetizar es requerido.').max(5000),
  voice: z.string().regex(/^[a-z]{2}-[A-Z]{2}-[A-Za-z]+Neural$/).default('es-AR-TomasNeural'),
  rate: z.string().regex(/^[+-](?:[0-9]|[1-4][0-9]|50)%$/).default('+4%'),
});
