import { z } from 'zod';

export const autoQuerySchema = z.object({
  query: z.string().optional().default(''),
  estado: z.string().optional().default('Todos'),
  sortBy: z.string().optional().default('price_desc'),
  page: z.coerce.number().int().positive().optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(12),
  minPrice: z.coerce.number().positive().optional(),
  maxPrice: z.coerce.number().positive().optional(),
  currency: z.string().optional(),
  photos: z.string().optional().default(''),
  rate: z.coerce.number().positive().optional(),
});

export const autoCreateSchema = z.object({
  marca: z.string().trim().min(1, 'La marca es obligatoria'),
  modelo: z.string().trim().min(1, 'El modelo es obligatorio'),
  anio: z.coerce.number().int().min(1900, 'Año inválido').max(2100, 'Año inválido'),
  kilometros: z.coerce.number().nonnegative('Los kilómetros no pueden ser negativos').optional().nullable(),
  precio: z.coerce.number().positive('El precio debe ser mayor a 0').optional().nullable(),
  precio_ars: z.coerce.number().positive('El precio en ARS debe ser mayor a 0').optional().nullable(),
  descripcion: z.string().optional().default(''),
  estado: z.string().optional().default('Usado'),
  fotos: z.array(z.string()).min(1, 'No se puede publicar un vehículo sin fotos. Debes incluir al menos una imagen.'),
});

export const autoUpdateSchema = z.object({
  marca: z.string().trim().min(1, 'La marca es obligatoria'),
  modelo: z.string().trim().min(1, 'El modelo es obligatorio'),
  anio: z.coerce.number().int().min(1900, 'Año inválido').max(2100, 'Año inválido'),
  kilometros: z.coerce.number().nonnegative('Los kilómetros no pueden ser negativos').optional().nullable(),
  precio: z.coerce.number().positive('El precio debe ser mayor a 0').optional().nullable(),
  precio_ars: z.coerce.number().positive('El precio en ARS debe ser mayor a 0').optional().nullable(),
  descripcion: z.string().optional().default(''),
  estado: z.string().optional().default('Usado'),
  fotos: z.array(z.string()).min(1, 'El vehículo debe tener al menos una foto.'),
});
