import { z } from 'zod';
import { carIdSchema, photoUrlSchema } from '../../shared/carSchemas.js';
import { MAX_MEDIA_BYTES } from './mediaSchemas.js';

export const uploadSchema = z.object({
  dataUrl: z.string().min(1, 'Falta la imagen').max(4 * Math.ceil(MAX_MEDIA_BYTES / 3) + 50)
    .regex(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/, 'Formato de imagen inválido.'),
  autoId: carIdSchema.optional().nullable(),
});
export const uploadDeleteSchema = z.object({
  urls: z.array(photoUrlSchema).min(1, 'Se requiere al menos una URL para eliminar').max(50),
});
