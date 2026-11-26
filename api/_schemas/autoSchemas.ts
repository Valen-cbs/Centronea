import { z } from 'zod';
import { CAR_STATES, VEHICLE_TYPES, carIdSchema, carUpdateSchema, carWriteSchema } from '../../shared/carSchemas.ts';
import { DEFAULT_PAGE_SIZE } from '../../shared/constants.ts';
export { autoPhotoUpdateSchema, autoOwnerAssignmentSchema } from '../../shared/vehicleCommands.ts';

export type AutoQuery = z.output<typeof autoQuerySchema>;

export const autoIdQuerySchema = z.strictObject({ id: carIdSchema });
export const autoReadQuerySchema = z.object({
  id: carIdSchema,
  fotosOnly: z.union([z.enum(['1', 'true', '0', 'false', '']), z.boolean()]).optional()
    .transform(value => value === true || value === '1' || value === 'true'),
  action: z.literal('fotos').optional(),
}).transform(({ id, fotosOnly, action }) => ({ id, fotosOnly: fotosOnly || action === 'fotos' }));
export const autoActionQuerySchema = autoIdQuerySchema.extend({
  action: z.enum(['assign-owner', 'update-photo', 'restore-photo', 'restore', 'sell', 'unsell', 'permanent-delete'], { error: 'Acción no válida' }),
});
export const autoRepublishSchema = z.strictObject({ estado: z.enum(CAR_STATES).optional() });
export const autoQuerySchema = z.object({
  query: z.string().trim().max(200).optional().default(''),
  estado: z.enum(['Todos', ...CAR_STATES]).optional().default('Todos'),
  tipo_vehiculo: z.enum(VEHICLE_TYPES).optional(),
  sortBy: z.enum(['published_desc', 'published_asc', 'created_desc', 'created_asc', 'price_asc', 'price_desc', 'year_asc', 'year_desc']).optional().default('price_desc'),
  page: z.coerce.number().int().min(1).max(100000).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(DEFAULT_PAGE_SIZE),
  minPrice: z.coerce.number().nonnegative().optional(),
  maxPrice: z.coerce.number().nonnegative().optional(),
  currency: z.enum(['USD', 'ARS']).optional(),
  rate: z.unknown().optional(), // Compatibilidad: nunca interviene en el cálculo.
  photos: z.enum(['', 'all']).optional().default(''),
  inventory: z.literal('all').optional(),
  trash: z.enum(['exclude', 'only']).optional().default('exclude'),
  sold: z.enum(['exclude', 'only']).optional().default('exclude'),
}).strict().refine((q) => !(q.trash === 'only' && q.sold === 'only'), {
  path: ['sold'], message: 'Seleccioná vendidos o papelera, no ambos.',
}).refine((q) => q.minPrice === undefined || q.maxPrice === undefined || q.minPrice <= q.maxPrice, {
  path: ['maxPrice'], message: 'El precio máximo debe ser mayor o igual al mínimo.',
}).transform(({ rate: _clientRate, ...query }) => query);

export const autoCreateSchema = carWriteSchema;
export const autoUpdateSchema = carUpdateSchema;
