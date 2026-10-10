import { z } from 'zod';
import { CAR_STATES, VEHICLE_TYPES } from '../../shared/carSchemas.js';

export const parseRequestSchema = z.object({
  text: z.string().trim().min(1, 'El texto es obligatorio').max(4000),
  currentState: z.record(z.string(), z.union([z.string().max(10000), z.number(), z.null()])).optional().default({}),
  rate: z.number().positive().optional(),
});

const coerceNullableInt = z.preprocess((val) => {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'string') {
    const cleaned = val.replace(/[^0-9]/g, '');
    return cleaned ? parseInt(cleaned, 10) : null;
  }
  return typeof val === 'number' ? Math.round(val) : val;
}, z.number().int().nullable().optional());

const coerceNullablePositive = z.preprocess((val) => {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'string') {
    const cleaned = val.replace(/[^0-9]/g, '');
    return cleaned ? parseInt(cleaned, 10) : null;
  }
  return typeof val === 'number' ? Math.round(val) : val;
}, z.number().positive().nullable().optional());

export const parsedCarSchema = z.object({
  marca: z.string().max(100).nullable().optional(),
  modelo: z.string().max(200).nullable().optional(),
  color: z.string().max(50).nullable().optional(),
  combustible: z.string().max(50).nullable().optional(),
  transmision: z.string().max(50).nullable().optional(),
  ubicacion: z.string().max(100).nullable().optional(),
  tipo_vehiculo: z.enum(VEHICLE_TYPES).nullable().optional(),
  anio: coerceNullableInt.refine((val) => val === null || val === undefined || (val >= 1900 && val <= 2099), {
    message: 'Año inválido',
  }),
  kilometros: coerceNullableInt.refine((val) => val === null || val === undefined || val >= 0, {
    message: 'Kilómetros inválidos',
  }),
  precio: coerceNullablePositive,
  precio_ars: coerceNullablePositive,
  estado: z.enum(CAR_STATES).nullable().optional(),
  descripcion: z.string().max(10000).nullable().optional(),
  respuestaAsistente: z.string().min(1).max(2000),
});
