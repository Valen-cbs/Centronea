import { z } from 'zod';

export type ChatCommand = z.output<typeof chatRequestSchema>;

export const chatRequestSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().min(1, 'El mensaje no puede estar vacío').max(2500, 'El mensaje es demasiado largo'),
      })
    )
    .min(1, 'Debe enviar al menos un mensaje')
    .max(50, 'Demasiados mensajes en el historial')
    .refine(messages => messages.at(-1)?.role === 'user', 'El último mensaje debe ser del usuario.'),
  sessionId: z.string().max(100).optional(),
  currentCarId: z.string().max(100).optional(),
  inputMode: z.enum(['text', 'voice']).optional(),
});
