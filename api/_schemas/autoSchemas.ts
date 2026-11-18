import { z } from 'zod';
import { CAR_STATES, VEHICLE_TYPES, carIdSchema, carUpdateSchema, carWriteSchema, photoUrlSchema } from '../../shared/carSchemas.js';
import { DEFAULT_PAGE_SIZE } from '../../shared/constants.js';
import { CAR_OWNERS } from '../../shared/carOwners.js';

export type AutoQuery = z.output<typeof autoQuerySchema>;

export const autoPhotoUpdateSchema = z.object({
  index: z.number().int().min(0).max(49),
  originalUrl: photoUrlSchema,
  url: photoUrlSchema,
}).strict();

export const autoOwnerAssignmentSchema = z.object({
  propietario: z.enum(CAR_OWNERS),
  propietario_entidad: z.string().trim().max(100).nullable().optional(),
}).strict().superRefine((data, ctx) => {
  if (data.propietario === 'Otra entidad' && !data.propietario_entidad) {
    ctx.addIssue({ code: 'custom', path: ['propietario_entidad'], message: 'Ingresá el nombre de la entidad propietaria.' });
  }
}).transform(data => ({ ...data, propietario_entidad: data.propietario === 'Otra entidad' ? (data.propietario_entidad ?? null) : null }));

export const autoIdQuerySchema = z.object({
  id: carIdSchema,
  fotosOnly: z.union([z.string(), z.boolean()]).optional(),
  action: z.string().optional(),
});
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
  photos: z.enum(['', 'all']).optional().default(''),
  inventory: z.literal('all').optional(),
  trash: z.enum(['exclude', 'only']).optional().default('exclude'),
  sold: z.enum(['exclude', 'only']).optional().default('exclude'),
}).refine((q) => !(q.trash === 'only' && q.sold === 'only'), {
  path: ['sold'], message: 'Seleccioná vendidos o papelera, no ambos.',
}).refine((q) => q.minPrice === undefined || q.maxPrice === undefined || q.minPrice <= q.maxPrice, {
  path: ['maxPrice'], message: 'El precio máximo debe ser mayor o igual al mínimo.',
});

export const autoCreateSchema = carWriteSchema;
export const autoUpdateSchema = carUpdateSchema;
