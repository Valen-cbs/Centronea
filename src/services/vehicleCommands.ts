import type { VehicleId } from '../types/catalog.js';
import type {
  AssignOwnerBody,
  AssignOwnerReceipt,
  ReplacePhotoBody,
  ReplacePhotoReceipt,
} from '../../shared/vehicleCommands.js';
import { assignOwnerReceiptSchema, replacePhotoReceiptSchema } from '../../shared/vehicleCommands.js';
import { api } from '../lib/apiClient.js';
import { removeCarImages, uploadCarImages } from '../lib/storage.js';
import { applyVehicleMutationEffects, parseVehicleWriteReceipt, wasVehicleWriteRejected } from './vehicleMutationEffects.js';

import type { PhotoEdit } from '../types/vehicleWrites.js';
export type { PhotoEdit } from '../types/vehicleWrites.js';

export async function assignCarOwner(
  id: VehicleId,
  propietario: AssignOwnerBody['propietario'],
  propietarioEntidad = '',
  operationId?: string,
): Promise<AssignOwnerReceipt> {
  const body: AssignOwnerBody = {
    propietario,
    propietario_entidad: propietario === 'Otra entidad' ? propietarioEntidad.trim() : null,
  };
  const result = parseVehicleWriteReceipt(assignOwnerReceiptSchema, operationId
    ? await api.post(`/api/autos/${id}?action=assign-owner`, body, { headers: { 'X-Admin-Operation': operationId } })
    : await api.post(`/api/autos/${id}?action=assign-owner`, body));
  applyVehicleMutationEffects(result.version, 'update', id);
  return result;
}

export async function saveCarPhoto(photo: PhotoEdit, assertSession?: () => void): Promise<string[]> {
  return (await commitCarPhoto(photo, assertSession)).fotos;
}

export async function restoreCarPhoto({ id, ...body }: ReplacePhotoBody & { id: VehicleId },
  assertSession: () => void, operationId: string): Promise<ReplacePhotoReceipt> {
  assertSession();
  const result = parseVehicleWriteReceipt(replacePhotoReceiptSchema,
    await api.post(`/api/autos/${id}?action=restore-photo`, body, { headers: { 'X-Admin-Operation': operationId } }));
  assertSession();
  applyVehicleMutationEffects(result.version, 'photo', id, {}, body.originalUrl);
  return result;
}

export async function commitCarPhoto({ id, index, originalUrl, file }: PhotoEdit, assertSession?: () => void, operation?: {
  id: string; url?: string; stage(url: string): Promise<void>;
}): Promise<ReplacePhotoReceipt> {
  assertSession?.();
  const uploaded = operation?.url ? [operation.url]
    : operation ? await uploadCarImages([file], id, undefined, assertSession, {
      id: operation.id,
      async record(_index, url) {
        try { await operation.stage(url); }
        catch (error) {
          assertSession?.();
          try { await removeCarImages([url]); } catch { /* Conservar el error del almacenamiento local. */ }
          throw error;
        }
      },
    })
    : assertSession ? await uploadCarImages([file], id, undefined, assertSession) : await uploadCarImages([file], id);
  const body: ReplacePhotoBody = { index, originalUrl, url: uploaded[0] };
  let result: ReplacePhotoReceipt;
  try {
    assertSession?.();
    result = parseVehicleWriteReceipt(replacePhotoReceiptSchema, operation
      ? await api.post(`/api/autos/${id}?action=update-photo`, body, { headers: { 'X-Admin-Operation': operation.id } })
      : await api.post(`/api/autos/${id}?action=update-photo`, body));
  } catch (error) {
    // Un error de red puede llegar después del commit. Compensar un rechazo 4xx.
    if (wasVehicleWriteRejected(error)) {
      assertSession?.();
      try { await removeCarImages(uploaded); } catch { /* Conservar el error de escritura. */ }
    }
    throw error;
  }

  assertSession?.();
  applyVehicleMutationEffects(result.version, 'photo', id, {}, originalUrl);
  return result;
}
