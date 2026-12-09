import { z } from 'zod';
import { carIdSchema, photoUrlSchema } from '../../shared/carSchemas.ts';
import { MAX_MEDIA_BYTES } from './mediaSchemas.ts';
import { isThumbnailPhotoUrl } from '../../shared/photoVariants.ts';
import { PHOTO_MIME_TYPES } from '../../shared/photoUploadTransport.ts';

const imageDataUrlSchema = z.string().min(1, 'Falta la imagen').max(4 * Math.ceil(MAX_MEDIA_BYTES / 3) + 50)
  .regex(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/, 'Formato de imagen inválido.');

const uploadTargetSchema = z.object({
  autoId: carIdSchema.optional().nullable(),
  operation: z.object({ id: carIdSchema, index: z.number().int().nonnegative() }).strict().optional(),
});
export const uploadSchema = uploadTargetSchema.extend({
  dataUrl: imageDataUrlSchema,
  thumbnailDataUrl: imageDataUrlSchema.optional(),
});
export const binaryUploadSchema = uploadTargetSchema.extend({
  mimeType: z.enum(PHOTO_MIME_TYPES),
  fullLength: z.string().regex(/^[1-9]\d{0,6}$/).transform(Number).optional(),
  operation: uploadTargetSchema.shape.operation.unwrap().extend({
    index: z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().nonnegative()),
  }).optional(),
});
export const uploadReadSchema = z.object({ url: photoUrlSchema });
export const uploadDeleteSchema = z.object({
  urls: z.array(photoUrlSchema.refine(url => !isThumbnailPhotoUrl(url), 'Se debe eliminar la imagen original.'))
    .min(1, 'Se requiere al menos una URL para eliminar').max(50),
});
