import { z } from 'zod';
import { MAX_CHAT_MESSAGE_LENGTH, MAX_CHAT_REQUEST_MESSAGES } from '../../shared/chatLimits.ts';

export type ChatCommand = z.output<typeof chatRequestSchema>;

export const chatRequestSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().min(1, 'El mensaje no puede estar vacío').max(MAX_CHAT_MESSAGE_LENGTH, 'El mensaje es demasiado largo'),
      })
    )
    .min(1, 'Debe enviar al menos un mensaje')
    .max(MAX_CHAT_REQUEST_MESSAGES, 'Demasiados mensajes en el historial')
    .refine(messages => messages.at(-1)?.role === 'user', 'El último mensaje debe ser del usuario.'),
  sessionId: z.string().max(100).optional(),
  currentCarId: z.string().max(100).optional(),
  inputMode: z.enum(['text', 'voice']).optional(),
});
