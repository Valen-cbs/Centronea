import { z } from 'zod';
import { CAR_OWNERS } from './carOwners.ts';
import { MAX_CAR_PHOTOS } from './constants.ts';
import { carIdSchema, photoUrlSchema } from './carSchemas.ts';

export const autoPhotoUpdateSchema = z.object({
  index: z.number().int().min(0).max(MAX_CAR_PHOTOS - 1),
  originalUrl: photoUrlSchema,
  url: photoUrlSchema,
}).strict();
const photoHistorySchema = z.array(z.object({ url: photoUrlSchema, savedAt: z.string() }));

export const autoOwnerAssignmentSchema = z.object({
  propietario: z.enum(CAR_OWNERS),
  propietario_entidad: z.string().trim().max(100).nullable().optional(),
}).strict().superRefine((data, ctx) => {
  if (data.propietario === 'Otra entidad' && !data.propietario_entidad) {
    ctx.addIssue({ code: 'custom', path: ['propietario_entidad'], message: 'Ingresá el nombre de la entidad propietaria.' });
  }
}).transform(data => ({ ...data, propietario_entidad: data.propietario === 'Otra entidad' ? (data.propietario_entidad ?? null) : null }));

export type ReplacePhotoBody = z.input<typeof autoPhotoUpdateSchema>;
export type ReplacePhotoCommand = z.output<typeof autoPhotoUpdateSchema>;
export type AssignOwnerBody = z.input<typeof autoOwnerAssignmentSchema>;
export type AssignOwnerCommand = z.output<typeof autoOwnerAssignmentSchema>;

export type PhotoReplacementRow = { id: string; fotos: string[]; edit_revision?: string; photo_history?: z.output<typeof photoHistorySchema> };
export type OwnerAssignmentRow = AssignOwnerCommand & { id: string };

const mutationReceiptSchema = z.object({
  ok: z.literal(true), version: z.string().nullable(), editRevision: z.string().optional(),
});
export const trashTargetsSchema = z.array(z.object({
  id: carIdSchema,
  deleted_at: z.iso.datetime({ offset: true }),
})).max(5000);
export type TrashTarget = z.output<typeof trashTargetsSchema>[number];
const catalogEntrySchema = z.object({
  id: z.string().min(1),
  marca: z.string(), modelo: z.string(),
  color: z.string().nullable(), combustible: z.string().nullable(), transmision: z.string().nullable(),
  ubicacion: z.string().nullable(), anio: z.number().nullable(), kilometros: z.number().nullable(),
  precio: z.number().nullable(), precio_ars: z.number().nullable(), descripcion: z.string().nullable(),
  estado: z.string().nullable(), tipo_vehiculo: z.string().nullable(),
  fotos: z.array(z.string()).nullable(), fotos_total: z.number().int().nonnegative(),
  revision: z.string(), photoRevision: z.string().optional(),
});
export const vehicleSaveReceiptSchema = mutationReceiptSchema.extend({
  id: z.string().min(1).optional(), cleanupPending: z.boolean().optional(),
  catalogEntry: catalogEntrySchema.optional().catch(undefined),
});
export const vehicleDeleteReceiptSchema = mutationReceiptSchema.extend({ cleanupPending: z.boolean(), softDeleted: z.literal(true).optional(), deletedAt: z.string().optional() });
export const vehicleSectionReceiptSchema = mutationReceiptSchema.extend({
  id: z.string().min(1), sold_at: z.string().nullable(), estado: z.string().nullable().optional(),
});
export const permanentDeleteReceiptSchema = mutationReceiptSchema.extend({ id: z.string().min(1), cleanupPending: z.boolean() });
export const emptyTrashReceiptSchema = mutationReceiptSchema.extend({ count: z.number().int().nonnegative() });
export const replacePhotoReceiptSchema = mutationReceiptSchema.extend({ fotos: z.array(photoUrlSchema), photoHistory: photoHistorySchema.optional().catch(undefined) });
export const assignOwnerReceiptSchema = mutationReceiptSchema.extend({
  id: z.string().min(1), propietario: z.enum(CAR_OWNERS), propietario_entidad: z.string().nullable(),
});
export const photoUploadReceiptSchema = z.object({ ok: z.literal(true), url: photoUrlSchema });

export type MutationReceipt = z.output<typeof mutationReceiptSchema>;
export type VehicleSaveReceipt = z.output<typeof vehicleSaveReceiptSchema>;
export type VehicleCatalogEntry = z.output<typeof catalogEntrySchema>;
export type VehicleDeleteReceipt = z.output<typeof vehicleDeleteReceiptSchema>;
export type VehicleSectionReceipt = z.output<typeof vehicleSectionReceiptSchema>;
export type PermanentDeleteReceipt = z.output<typeof permanentDeleteReceiptSchema>;
export type EmptyTrashReceipt = z.output<typeof emptyTrashReceiptSchema>;
export type ReplacePhotoReceipt = z.output<typeof replacePhotoReceiptSchema>;
export type AssignOwnerReceipt = z.output<typeof assignOwnerReceiptSchema>;
