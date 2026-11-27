import type { ZodType } from 'zod';
import { api } from '../lib/apiClient.js';
import { carFieldsSchema, carIdSchema } from '../../shared/carSchemas.js';
import { MAX_CAR_PHOTOS } from '../../shared/constants.js';
import { normalizeCarPayload } from '../lib/carForm.js';
import { removeCarImages, uploadCarImages } from '../lib/storage.js';
import { measureAdminOperation } from '../lib/adminTiming.js';
import type { CarPayload, SaveCarInput } from '../types/vehicleWrites.js';
export type { PreparedCarWrite, SaveCarInput, VehicleCreationAttempt, VehicleSaveProgress } from '../types/vehicleWrites.js';
import { applyVehicleMutationEffects, isRetryableAdminWrite, parseVehicleWriteReceipt, wasVehicleWriteRejected } from './vehicleMutationEffects.js';
import {
  emptyTrashReceiptSchema, permanentDeleteReceiptSchema, vehicleDeleteReceiptSchema,
  vehicleSaveReceiptSchema, vehicleSectionReceiptSchema,
} from '../../shared/vehicleCommands.js';
import type { MutationReceipt, TrashTarget } from '../../shared/vehicleCommands.js';
import type { CarState } from '../../shared/vehiclePublication.js';
import type { VehicleId } from '../types/catalog.js';
import type { EditableVehiclePhoto, VehiclePhotoRevision } from '../types/vehiclePhotos.js';

export { assignCarOwner, saveCarPhoto } from './vehicleCommands.js';
export { fetchUnassignedCars, getCachedUnassignedCars } from './ownerAssignmentQueries.js';

type VehicleReference = { id: VehicleId; deletedAt?: string };
type PendingPhoto = Partial<Pick<EditableVehiclePhoto, 'url' | 'history' | 'pendingFile'>>;
export async function saveCar({ id, expectedRevision, creation = {}, values, existingPhotos = [], newFiles = [], onProgress, assertSession, operation }: SaveCarInput) {
  assertSession?.();
  if (operation?.prepared) {
    return submitVehicle(operation.prepared.payload, operation.prepared.uploadedUrls,
      { id, expectedRevision, onProgress, assertSession, operation });
  }
  const pending = !id ? creation.pending : undefined;
  const fields = !id ? JSON.stringify(values) : '';
  if (pending) {
    if (fields !== pending.fields || newFiles.length !== pending.files.length || newFiles.some((file, i) => file !== pending.files[i])) {
      throw new Error('La publicación anterior no se pudo confirmar. Revisá el inventario antes de enviar un borrador distinto.');
    }
    return submitVehicle(pending.payload, pending.uploadedUrls, { creation, onProgress, assertSession }, true);
  }
  carFieldsSchema.parse(values);
  if (existingPhotos.length + newFiles.length < 1 || existingPhotos.length + newFiles.length > MAX_CAR_PHOTOS) {
    throw new Error('El vehículo debe tener entre 1 y 50 fotos.');
  }
  const photos: PendingPhoto[] = [...existingPhotos.map(photo => typeof photo === 'string' ? { url: photo } : photo),
    ...newFiles.map(file => ({ pendingFile: file, history: file.history || [] }))];
  const files = [...new Set(photos.flatMap(photo => [photo.pendingFile,
    ...(photo.history || []).map(revision => revision.file)]).filter((file): file is File => Boolean(file)))];
  // El alta usa el mismo UUID para el prefijo de R2 y la clave de idempotencia.
  const creationId = id ? undefined : operation?.vehicleId ?? globalThis.crypto?.randomUUID?.()
    ?? carIdSchema.parse((await api.post<{ id: string }>('/api/autos?action=allocate-id')).id);
  const photoOwnerId = id || creationId;
  const checkpoints = { ...operation?.uploads };
  const stageUpload = operation?.stageUpload;
  const uploadedUrls = operation && stageUpload
    ? await uploadCarImages(files, photoOwnerId, onProgress, assertSession, {
      id: operation.id, urls: checkpoints,
      async record(index, url) {
        checkpoints[index] = url;
        await stageUpload(index, url);
      },
    }).catch(async (error: unknown) => {
      assertSession?.();
      if (!isRetryableAdminWrite(error)) await compensateUpload(Object.values(checkpoints), error);
      throw error;
    })
    : assertSession ? await uploadCarImages(files, photoOwnerId, onProgress, assertSession)
    : onProgress
    ? await uploadCarImages(files, photoOwnerId, onProgress)
    : await uploadCarImages(files, photoOwnerId);
  const uploaded = new Map(files.map((file, index) => [file, uploadedUrls[index]]));
  const resolveUrl = (photo: VehiclePhotoRevision) => photo.file ? uploaded.get(photo.file) : photo.url;
  let payload: CarPayload;
  try {
    const urls = photos.map(photo => photo.pendingFile ? uploaded.get(photo.pendingFile) : photo.url);
    const history = Object.fromEntries(photos.flatMap((photo, index) => photo.history?.length
      ? [[urls[index], photo.history.map(revision => ({ url: resolveUrl(revision), savedAt: revision.savedAt }))]] : []));
    const hasHistory = photos.some(photo => Object.hasOwn(photo, 'history'));
    payload = normalizeCarPayload({ ...values, ...(hasHistory ? { fotos_historial: history } : {}) }, urls);
  } catch (error) {
    assertSession?.();
    await compensateUpload(uploadedUrls, error);
    throw error;
  }
  if (creationId) {
    creation.pending = { id: creationId, fields, files: [...newFiles], payload, uploadedUrls };
  }
  if (operation) {
    try {
      await operation.stage({ payload, uploadedUrls });
    } catch (error) {
      assertSession?.();
      await compensateUpload(uploadedUrls, error);
      throw error;
    }
  }
  return submitVehicle(payload, uploadedUrls, { id, expectedRevision, creation, onProgress, assertSession, operation });
}

async function compensateUpload(urls: string[], error: unknown) {
  if (!urls.length) return;
  try { await removeCarImages(urls); } catch {
    if (error instanceof Error) error.message += ' Quedaron fotos pendientes de limpieza.';
  }
}

async function submitVehicle(payload: CarPayload, uploadedUrls: string[], {
  id, expectedRevision, creation, onProgress, assertSession, operation,
}: Pick<SaveCarInput, 'id' | 'expectedRevision' | 'creation' | 'onProgress' | 'assertSession' | 'operation'>, replay = false) {
  try {
    assertSession?.();
    onProgress?.({ phase: 'saving-vehicle' });
    const requestId = operation?.vehicleId ?? creation?.pending?.id;
    const operationHeaders = operation ? { 'X-Admin-Operation': operation.id } : undefined;
    const reply = await measureAdminOperation('vehicle-save', () => {
      if (id) return expectedRevision || operationHeaders
        ? api.put(`/api/autos/${id}`, payload, { headers: { ...operationHeaders,
          ...(expectedRevision ? { 'X-Vehicle-Revision': String(expectedRevision) } : {}) } })
        : api.put(`/api/autos/${id}`, payload);
      return requestId
        ? api.post('/api/autos', payload, { headers: { ...operationHeaders, 'Idempotency-Key': requestId } })
        : api.post('/api/autos', payload);
    });
    const result = parseVehicleWriteReceipt(vehicleSaveReceiptSchema, reply);
    assertSession?.();
    if (creation) delete creation.pending;
    applyVehicleMutationEffects(result.version, id ? 'update' : 'create', id || result.id,
      id ? { entry: result.catalogEntry } : undefined);
    return result;
  } catch (error) {
    // Una interrupción de red puede ocurrir después de confirmar la escritura.
    // Sólo compensar si sabemos que el servidor rechazó la petición.
    if (!replay && wasVehicleWriteRejected(error)) {
      assertSession?.();
      if (creation) delete creation.pending;
      await compensateUpload(uploadedUrls, error);
    }
    throw error;
  }
}
function operationHeaders(id: string, trashDate?: string) {
  return { 'X-Admin-Operation': id, ...(trashDate ? { 'X-Trash-Date': trashDate } : {}) };
}

export async function deleteCar(auto: VehicleReference, operationId?: string) {
  const path = `/api/autos/${auto.id}`;
  const response = operationId
    ? await api.delete(path, undefined, { headers: operationHeaders(operationId) })
    : await api.delete(path);
  const result = parseVehicleWriteReceipt(vehicleDeleteReceiptSchema, response);
  applyVehicleMutationEffects(result.version, 'delete', auto.id);
  return result;
}

export async function restoreCar(auto: VehicleReference, operationId?: string) {
  const path = `/api/autos/${auto.id}?action=restore`;
  const response = operationId
    ? await api.post(path, undefined, { headers: operationHeaders(operationId, auto.deletedAt) })
    : await api.post(path);
  const result = parseVehicleWriteReceipt(vehicleSectionReceiptSchema, response);
  applyVehicleMutationEffects(result.version, 'restore', auto.id);
  return result;
}

export async function emptyTrashCars(operationId?: string, targets?: TrashTarget[]) {
  const path = '/api/autos?action=empty-trash';
  const response = operationId
    ? await api.post(path, { targets }, { headers: operationHeaders(operationId) })
    : await api.post(path);
  const result = parseVehicleWriteReceipt(emptyTrashReceiptSchema, response);
  applyVehicleMutationEffects(result.version, operationId ? 'update' : 'empty-trash');
  return result;
}

async function changeCarSection<Result extends MutationReceipt>(
  auto: VehicleReference, action: 'sell' | 'unsell' | 'permanent-delete', schema: ZodType<Result>,
  body?: { estado: CarState }, operationId?: string,
) {
  const path = `/api/autos/${auto.id}?action=${action}`;
  const response = operationId ? await api.post(path, body, { headers: operationHeaders(operationId, auto.deletedAt) })
    : body ? await api.post(path, body) : await api.post(path);
  const result = parseVehicleWriteReceipt(schema, response);
  applyVehicleMutationEffects(result.version, action, auto.id);
  return result;
}

export const markCarSold = (auto: VehicleReference, operationId?: string) => changeCarSection(auto, 'sell', vehicleSectionReceiptSchema, undefined, operationId);
export const unmarkCarSold = (auto: VehicleReference & { republishCondition?: CarState }, operationId?: string) =>
  changeCarSection(auto, 'unsell', vehicleSectionReceiptSchema, auto.republishCondition ? { estado: auto.republishCondition } : undefined, operationId);
// La eliminación definitiva ya se confirmó en Neon; la limpieza de fotos se
// procesa de forma durable en segundo plano y no debe bloquear ni ensuciar la
// confirmación visible del administrador.
export const permanentlyDeleteCar = async (auto: VehicleReference, operationId?: string) => {
  const result = await changeCarSection(auto, 'permanent-delete', permanentDeleteReceiptSchema, undefined, operationId);
  return { ...result, cleanupPending: false };
};
