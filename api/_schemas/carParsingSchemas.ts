import { z } from 'zod';
import { CAR_STATES, VEHICLE_TYPES } from '../../shared/carSchemas.ts';

export const parseRequestSchema = z.object({
  text: z.string().trim().min(1, 'El texto es obligatorio').max(4000),
  currentState: z.record(z.string(), z.union([z.string().max(10000), z.number(), z.null()])).optional().default({}),
  rate: z.number().positive().optional(),
  inputMode: z.enum(['text', 'voice']).optional(),
  alternateText: z.string().trim().max(4000).optional(),
});

// Admitir números JSON y miles argentinos; nunca quitar signos o decimales.
function parseDraftNumber(value: unknown): unknown {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string') return value;
  const text = value.trim();
  if (!text) return null;
  if (/^[+-]?\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(text)) {
    return Number(text.replace(/\./g, '').replace(',', '.'));
  }
  if (/^[+-]?\d+(?:[.,]\d+)?$/.test(text)) return Number(text.replace(',', '.'));
  return NaN;
}

const coerceNullableInt = z.preprocess(parseDraftNumber, z.number().int().max(Number.MAX_SAFE_INTEGER).nullable().optional());
const coerceNullablePositive = z.preprocess(value => parseDraftNumber(
  typeof value === 'string' ? value.trim().replace(/^(?:USD|ARS|U\$D|\$)\s*/i, '') : value,
), z.number().positive().max(Number.MAX_SAFE_INTEGER).nullable().optional());

const suggestedVehicleType = z.preprocess(value => {
  if (typeof value !== 'string') return value;
  const type = value.toLowerCase().trim();
  if (/^pick[ -]?up$/.test(type)) return 'camioneta';
  return VEHICLE_TYPES.some(option => option === type) ? type : null;
}, z.enum(VEHICLE_TYPES).nullable().optional());

export const parsedCarSchema = z.object({
  marca: z.string().max(100).nullable().optional(),
  modelo: z.string().max(200).nullable().optional(),
  color: z.string().max(50).nullable().optional(),
  combustible: z.string().max(50).nullable().optional(),
  transmision: z.string().max(50).nullable().optional(),
  ubicacion: z.string().max(100).nullable().optional(),
  tipo_vehiculo: suggestedVehicleType,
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
