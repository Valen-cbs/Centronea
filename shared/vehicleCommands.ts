import { z } from 'zod';
import { CAR_OWNERS } from './carOwners.ts';
import { MAX_CAR_PHOTOS } from './constants.ts';
import { photoUrlSchema } from './carSchemas.ts';

export const autoPhotoUpdateSchema = z.object({
  index: z.number().int().min(0).max(MAX_CAR_PHOTOS - 1),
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

export type ReplacePhotoBody = z.input<typeof autoPhotoUpdateSchema>;
export type ReplacePhotoCommand = z.output<typeof autoPhotoUpdateSchema>;
export type AssignOwnerBody = z.input<typeof autoOwnerAssignmentSchema>;
export type AssignOwnerCommand = z.output<typeof autoOwnerAssignmentSchema>;

export type PhotoReplacementRow = { id: string; fotos: string[] };
export type OwnerAssignmentRow = AssignOwnerCommand & { id: string };

export type MutationReceipt = { ok: true; version: string | null };
export type VehicleSaveReceipt = MutationReceipt & { id?: string; cleanupPending?: boolean };
export type VehicleDeleteReceipt = MutationReceipt & { cleanupPending: boolean; softDeleted?: true };
export type VehicleSectionReceipt = MutationReceipt & { id: string; sold_at: string | null };
export type PermanentDeleteReceipt = MutationReceipt & { id: string; cleanupPending: boolean };
export type EmptyTrashReceipt = MutationReceipt & { count: number };
export type ReplacePhotoReceipt = MutationReceipt & Pick<PhotoReplacementRow, 'fotos'>;
export type AssignOwnerReceipt = MutationReceipt & OwnerAssignmentRow;
