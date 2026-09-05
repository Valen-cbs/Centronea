import { z } from 'zod';

export const uploadSchema = z.object({
  dataUrl: z.string().min(1, 'Falta la imagen'),
  autoId: z.union([z.string(), z.number()]).optional().nullable(),
});
