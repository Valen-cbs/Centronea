import { z } from 'zod';

export const loginSchema = z.object({
  username: z.string().trim().min(1, 'Usuario requerido').max(128, 'Usuario demasiado largo'),
  password: z.string().min(1, 'Contraseña requerida').max(1024, 'Contraseña demasiado larga'),
});
