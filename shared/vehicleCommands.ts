import type { z } from 'zod';
import type { autoOwnerAssignmentSchema, autoPhotoUpdateSchema } from '../api/_schemas/autoSchemas.ts';

export type ReplacePhotoBody = z.input<typeof autoPhotoUpdateSchema>;
export type ReplacePhotoCommand = z.output<typeof autoPhotoUpdateSchema>;
export type AssignOwnerBody = z.input<typeof autoOwnerAssignmentSchema>;
export type AssignOwnerCommand = z.output<typeof autoOwnerAssignmentSchema>;

export type PhotoReplacementRow = { id: string; fotos: string[] };
export type OwnerAssignmentRow = AssignOwnerCommand & { id: string };

type MutationReceipt = { ok: true; version: string | null };
export type ReplacePhotoReceipt = MutationReceipt & Pick<PhotoReplacementRow, 'fotos'>;
export type AssignOwnerReceipt = MutationReceipt & OwnerAssignmentRow;
