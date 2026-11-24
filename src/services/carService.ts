import type { ZodType } from 'zod';
import { api } from '../lib/apiClient.js';
import { carFieldsSchema, carIdSchema } from '../../shared/carSchemas.js';
import { MAX_CAR_PHOTOS } from '../../shared/constants.js';
import { normalizeCarPayload } from '../lib/carForm.js';
import { removeCarImages, uploadCarImages } from '../lib/storage.js';
import { measureAdminOperation } from '../lib/adminTiming.js';
import type { PhotoUploadProgress } from './photoUploadQueue.js';
import { applyVehicleMutationEffects, parseVehicleWriteReceipt, wasVehicleWriteRejected } from './vehicleMutationEffects.js';
import {
  emptyTrashReceiptSchema, permanentDeleteReceiptSchema, vehicleDeleteReceiptSchema,
  vehicleSaveReceiptSchema, vehicleSectionReceiptSchema,
} from '../../shared/vehicleCommands.js';
import type { MutationReceipt } from '../../shared/vehicleCommands.js';
import type { CarState } from '../../shared/vehiclePublication.js';
import type { VehicleId, VehicleRevision } from '../types/catalog.js';
import type { EditableVehiclePhoto, UploadPhotoFile, VehiclePhotoRevision } from '../types/vehiclePhotos.js';

export { assignCarOwner, saveCarPhoto } from './vehicleCommands.js';
export { fetchUnassignedCars, getCachedUnassignedCars } from './ownerAssignmentQueries.js';

type VehicleReference = { id: VehicleId };
type PendingPhoto = Partial<Pick<EditableVehiclePhoto, 'url' | 'history' | 'pendingFile'>>;
type CarPayload = ReturnType<typeof normalizeCarPayload>;

export interface VehicleCreationAttempt {
  pending?: {
    id: string;
    files: UploadPhotoFile[];
    fields: string;
    payload: CarPayload;
    uploadedUrls: string[];
  };
}

export interface SaveCarInput {
  id?: VehicleId | null;
  expectedRevision?: VehicleRevision | null;
  creation?: VehicleCreationAttempt;
  values: object;
  existingPhotos?: (string | PendingPhoto)[];
  newFiles?: UploadPhotoFile[];
  onProgress?: (progress: VehicleSaveProgress) => void;
  assertSession?: () => void;
}

export type VehicleSaveProgress = PhotoUploadProgress | { phase: 'saving-vehicle' };

export async function saveCar({ id, expectedRevision, creation = {}, values, existingPhotos = [], newFiles = [], onProgress, assertSession }: SaveCarInput) {
  assertSession?.();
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
  const creationId = id ? undefined : globalThis.crypto?.randomUUID?.()
    ?? carIdSchema.parse((await api.post<{ id: string }>('/api/autos?action=allocate-id')).id);
  const photoOwnerId = id || creationId;
  const uploadedUrls = assertSession ? await uploadCarImages(files, photoOwnerId, onProgress, assertSession)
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
  return submitVehicle(payload, uploadedUrls, { id, expectedRevision, creation, onProgress, assertSession });
}

async function compensateUpload(urls: string[], error: unknown) {
  if (!urls.length) return;
  try { await removeCarImages(urls); } catch {
    if (error instanceof Error) error.message += ' Quedaron fotos pendientes de limpieza.';
  }
}

async function submitVehicle(payload: CarPayload, uploadedUrls: string[], {
  id, expectedRevision, creation, onProgress, assertSession,
}: Pick<SaveCarInput, 'id' | 'expectedRevision' | 'creation' | 'onProgress' | 'assertSession'>, replay = false) {
  try {
    assertSession?.();
    onProgress?.({ phase: 'saving-vehicle' });
    const requestId = creation?.pending?.id;
    const reply = await measureAdminOperation('vehicle-save', () => {
      if (id) return expectedRevision
        ? api.put(`/api/autos/${id}`, payload, { headers: { 'X-Vehicle-Revision': String(expectedRevision) } })
        : api.put(`/api/autos/${id}`, payload);
      return requestId
        ? api.post('/api/autos', payload, { headers: { 'Idempotency-Key': requestId } })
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
export async function deleteCar(auto: VehicleReference) {
  const result = parseVehicleWriteReceipt(vehicleDeleteReceiptSchema, await api.delete(`/api/autos/${auto.id}`));
  applyVehicleMutationEffects(result.version, 'delete', auto.id);
  return result;
}

export async function restoreCar(auto: VehicleReference) {
  const result = parseVehicleWriteReceipt(vehicleSectionReceiptSchema, await api.post(`/api/autos/${auto.id}?action=restore`));
  applyVehicleMutationEffects(result.version, 'restore', auto.id);
  return result;
}

export async function emptyTrashCars() {
  const result = parseVehicleWriteReceipt(emptyTrashReceiptSchema, await api.post('/api/autos?action=empty-trash'));
  applyVehicleMutationEffects(result.version, 'empty-trash');
  return result;
}

async function changeCarSection<Result extends MutationReceipt>(
  auto: VehicleReference, action: 'sell' | 'unsell' | 'permanent-delete', schema: ZodType<Result>,
  body?: { estado: CarState },
) {
  const path = `/api/autos/${auto.id}?action=${action}`;
  const result = parseVehicleWriteReceipt(schema, body ? await api.post(path, body) : await api.post(path));
  applyVehicleMutationEffects(result.version, action, auto.id);
  return result;
}

export const markCarSold = (auto: VehicleReference) => changeCarSection(auto, 'sell', vehicleSectionReceiptSchema);
export const unmarkCarSold = (auto: VehicleReference & { republishCondition?: CarState }) =>
  changeCarSection(auto, 'unsell', vehicleSectionReceiptSchema, auto.republishCondition ? { estado: auto.republishCondition } : undefined);
// La eliminación definitiva ya se confirmó en Neon; la limpieza de fotos se
// procesa de forma durable en segundo plano y no debe bloquear ni ensuciar la
// confirmación visible del administrador.
export const permanentlyDeleteCar = async (auto: VehicleReference) => {
  const result = await changeCarSection(auto, 'permanent-delete', permanentDeleteReceiptSchema);
  return { ...result, cleanupPending: false };
};
