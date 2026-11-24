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

export type PhotoEdit = Pick<ReplacePhotoBody, 'index' | 'originalUrl'> & { id: VehicleId; file: File };

export async function assignCarOwner(
  id: VehicleId,
  propietario: AssignOwnerBody['propietario'],
  propietarioEntidad = '',
): Promise<AssignOwnerReceipt> {
  const body: AssignOwnerBody = {
    propietario,
    propietario_entidad: propietario === 'Otra entidad' ? propietarioEntidad.trim() : null,
  };
  const result = parseVehicleWriteReceipt(assignOwnerReceiptSchema, await api.post(`/api/autos/${id}?action=assign-owner`, body));
  applyVehicleMutationEffects(result.version, 'update', id);
  return result;
}

export async function saveCarPhoto({ id, index, originalUrl, file }: PhotoEdit, assertSession?: () => void): Promise<string[]> {
  assertSession?.();
  const uploaded = assertSession ? await uploadCarImages([file], id, undefined, assertSession) : await uploadCarImages([file], id);
  const body: ReplacePhotoBody = { index, originalUrl, url: uploaded[0] };
  let result: ReplacePhotoReceipt;
  try {
    assertSession?.();
    result = parseVehicleWriteReceipt(replacePhotoReceiptSchema, await api.post(`/api/autos/${id}?action=update-photo`, body));
  } catch (error) {
    // Un error de red puede llegar después del commit. Compensar un rechazo 4xx.
    if (wasVehicleWriteRejected(error)) {
      assertSession?.();
      try { await removeCarImages(uploaded); } catch { /* Conservar el error de escritura. */ }
    }
    throw error;
  }

  assertSession?.();
  applyVehicleMutationEffects(result.version, 'update', id, {});
  return result.fotos;
}
