import { z } from 'zod';

export const configUpdateSchema = z
  .object({
    clave: z.string().trim().min(1, 'La clave es requerida'),
    valor: z.union([z.string(), z.number()]).refine(
      (val) => String(val).trim().length > 0,
      { message: 'El valor es requerido' }
    ),
  })
  .refine(
    (data) => {
      if (data.clave === 'usd_to_ars_rate') {
        const parsed = Number(data.valor);
        return Number.isFinite(parsed) && parsed > 0;
      }
      return true;
    },
    {
      message: 'La cotización debe ser un número mayor a 0.',
      path: ['valor'],
    }
  );
