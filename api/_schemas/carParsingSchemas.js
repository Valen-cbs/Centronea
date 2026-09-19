import { z } from 'zod';
import { CAR_STATES } from '../../shared/carSchemas.js';

export const parseRequestSchema = z.object({
  text: z.string().trim().min(1, 'El texto es obligatorio').max(4000),
  currentState: z.record(z.string(), z.union([z.string().max(10000), z.number(), z.null()])).optional().default({}),
  rate: z.number().positive().optional(),
});

export const parsedCarSchema = z.object({
  marca: z.string().max(100).nullable().optional(), modelo: z.string().max(200).nullable().optional(),
  anio: z.number().int().min(1900).max(2099).nullable().optional(),
  kilometros: z.number().int().nonnegative().nullable().optional(),
  precio: z.number().positive().nullable().optional(), precio_ars: z.number().positive().nullable().optional(),
  estado: z.enum(CAR_STATES).nullable().optional(), descripcion: z.string().max(10000).nullable().optional(),
  respuestaAsistente: z.string().min(1).max(2000),
});

