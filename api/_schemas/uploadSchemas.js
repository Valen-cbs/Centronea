import { z } from 'zod';

export const uploadSchema = z.object({
  dataUrl: z.string().min(1, 'Falta la imagen'),
  autoId: z.union([z.string(), z.number()]).optional().nullable(),
});

export const uploadDeleteSchema = z.object({
  urls: z.array(z.string().min(1)).min(1, 'Se requiere al menos una URL para eliminar'),
});

