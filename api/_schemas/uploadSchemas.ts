import { z } from 'zod';
import { carIdSchema, photoUrlSchema } from '../../shared/carSchemas.ts';
import { MAX_MEDIA_BYTES } from './mediaSchemas.ts';
import { isThumbnailPhotoUrl } from '../../shared/photoVariants.ts';

const imageDataUrlSchema = z.string().min(1, 'Falta la imagen').max(4 * Math.ceil(MAX_MEDIA_BYTES / 3) + 50)
  .regex(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/, 'Formato de imagen inválido.');

export const uploadSchema = z.object({
  dataUrl: imageDataUrlSchema,
  thumbnailDataUrl: imageDataUrlSchema.optional(),
  autoId: carIdSchema.optional().nullable(),
  operation: z.object({ id: carIdSchema, index: z.number().int().nonnegative() }).strict().optional(),
});
export const uploadReadSchema = z.object({ url: photoUrlSchema });
export const uploadDeleteSchema = z.object({
  urls: z.array(photoUrlSchema.refine(url => !isThumbnailPhotoUrl(url), 'Se debe eliminar la imagen original.'))
    .min(1, 'Se requiere al menos una URL para eliminar').max(50),
});
