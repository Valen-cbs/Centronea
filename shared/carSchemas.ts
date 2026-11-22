import { z } from 'zod';
import { MAX_CAR_PHOTOS } from './constants.ts';
import { VEHICLE_TYPES } from './vehicleTypes.ts';
import { CAR_OWNERS } from './carOwners.ts';
import { CAR_STATES } from './vehiclePublication.ts';

export const carIdSchema = z.string().uuid('ID de vehículo inválido');
export { CAR_STATES } from './vehiclePublication.ts';
export { VEHICLE_TYPES } from './vehicleTypes.ts';
const optionalNumber = (schema: z.ZodType<number>) => z.preprocess(
  (value) => value === '' || value === undefined || value === null || (typeof value === 'string' && !value.trim()) ? null : (typeof value === 'string' || typeof value === 'number') ? value : NaN,
  schema.nullable(),
);

const optionalString = (max = 100, defaultValue = '') => z.preprocess(
  (value) => (value === null || value === undefined ? defaultValue : String(value).trim()),
  z.string().max(max).optional().default(defaultValue),
);

const carFields = {
  propietario: z.preprocess(value => value === '' ? null : value, z.enum(CAR_OWNERS).nullable().optional()),
  propietario_entidad: z.string().trim().max(100).nullable().optional(),
  marca: z.string().trim().min(1, 'La marca es obligatoria').max(100),
  modelo: z.string().trim().min(1, 'El modelo es obligatorio').max(200),
  color: optionalString(50, ''),
  combustible: optionalString(50, ''),
  transmision: optionalString(50, ''),
  ubicacion: z.preprocess(
    (value) => (value === null || value === undefined || (typeof value === 'string' && !value.trim()) ? 'Resistencia, Chaco' : String(value).trim()),
    z.string().max(100).optional().default('Resistencia, Chaco'),
  ),
  anio: z.union([z.string(), z.number()]).transform(Number)
    .pipe(z.number().int('El año debe ser entero').min(1900, 'Año inválido').max(2099, 'Año inválido')),
  kilometros: z.preprocess(
    value => value === null || value === undefined || (typeof value === 'string' && !value.trim()) || !['number', 'string'].includes(typeof value) ? undefined : value,
    z.coerce.number({ error: 'El kilometraje es obligatorio' }).int('Los kilómetros deben ser enteros').min(0, 'Los kilómetros no pueden ser negativos').max(Number.MAX_SAFE_INTEGER),
  ),
  precio: optionalNumber(z.coerce.number().positive('El precio debe ser mayor a 0')),
  precio_ars: optionalNumber(z.coerce.number().positive('El precio en ARS debe ser mayor a 0')),
  descripcion: z.string().max(10000).optional().default(''),
  estado: z.enum(CAR_STATES).optional().default('Usado'),
  tipo_vehiculo: z.enum(VEHICLE_TYPES).optional(),
  financiacion_detalle: z.string().max(10000).nullable().optional(),
};

const carFieldObject = z.object(carFields);

function requirePrice(car: z.output<typeof carFieldObject>, ctx: z.RefinementCtx) {
  if (car.propietario === 'Otra entidad' && !car.propietario_entidad?.trim()) {
    ctx.addIssue({ code: 'custom', path: ['propietario_entidad'], message: 'Ingresá el nombre de la entidad propietaria.' });
  }
  if (car.precio === null && car.precio_ars === null) {
    ctx.addIssue({ code: 'custom', path: ['precio'], message: 'Debés ingresar al menos un precio en USD o ARS.' });
  }
}

export const carFieldsSchema = carFieldObject.superRefine(requirePrice);
export const photoUrlSchema = z.string().url().max(2048).refine(
  (value) => /^https?:\/\//i.test(value), 'La foto debe ser una URL HTTP o HTTPS.',
);
const carPayloadSchema = z.object({
  ...carFields,
  fotos: z.array(photoUrlSchema).min(1, 'El vehículo debe tener al menos una foto.').max(MAX_CAR_PHOTOS),
  fotos_historial: z.record(photoUrlSchema, z.array(z.object({
    url: photoUrlSchema,
    savedAt: z.iso.datetime(),
  }))).optional(),
}).strict().superRefine((car, ctx) => {
  requirePrice(car, ctx);
  if (Object.keys(car.fotos_historial || {}).some(url => !car.fotos.includes(url))) {
    ctx.addIssue({ code: 'custom', path: ['fotos_historial'], message: 'El historial debe pertenecer a una foto del vehículo.' });
  }
});
export const carWriteSchema = carPayloadSchema.transform(
  (car) => ({ ...car, tipo_vehiculo: car.tipo_vehiculo ?? 'auto', propietario_entidad: car.propietario === 'Otra entidad' ? car.propietario_entidad : null }),
);
export const carUpdateSchema = carPayloadSchema;
