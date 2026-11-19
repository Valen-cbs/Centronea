import { api } from '../lib/apiClient.js';
import { carFieldsSchema } from '../../shared/carSchemas.js';
import { MAX_CAR_PHOTOS } from '../../shared/constants.js';
import { normalizeCarPayload } from '../lib/carForm.js';
import { removeCarImages, uploadCarImages } from '../lib/storage.js';
import { applyVehicleMutationEffects, wasVehicleWriteRejected } from './vehicleMutationEffects.js';
import type {
  EmptyTrashReceipt, PermanentDeleteReceipt, VehicleDeleteReceipt, VehicleSaveReceipt, VehicleSectionReceipt,
} from '../../shared/vehicleCommands.js';
import type { AdminVehicleRow, VehicleId } from '../types/catalog.js';
import type { EditableVehiclePhoto, UploadPhotoFile, VehiclePhotoRevision } from '../types/vehiclePhotos.js';

export { assignCarOwner, saveCarPhoto } from './vehicleCommands.js';

type VehicleReference = { id: VehicleId };
type ArchiveReceipts = { sell: VehicleSectionReceipt; unsell: VehicleSectionReceipt; 'permanent-delete': PermanentDeleteReceipt };
type PendingPhoto = Partial<Pick<EditableVehiclePhoto, 'url' | 'history' | 'pendingFile'>>;

export interface SaveCarInput {
  id?: VehicleId | null;
  values: object;
  existingPhotos?: (string | PendingPhoto)[];
  newFiles?: UploadPhotoFile[];
}

export async function fetchUnassignedCars() {
  const result = await api.get<{ data: AdminVehicleRow[] }>('/api/autos', { action: 'unassigned' }, { admin: true });
  return result.data;
}

export async function saveCar({ id, values, existingPhotos = [], newFiles = [] }: SaveCarInput) {
  carFieldsSchema.parse(values);
  if (existingPhotos.length + newFiles.length < 1 || existingPhotos.length + newFiles.length > MAX_CAR_PHOTOS) {
    throw new Error('El vehículo debe tener entre 1 y 50 fotos.');
  }
  const photos: PendingPhoto[] = [...existingPhotos.map(photo => typeof photo === 'string' ? { url: photo } : photo),
    ...newFiles.map(file => ({ pendingFile: file, history: file.history || [] }))];
  const files = [...new Set(photos.flatMap(photo => [photo.pendingFile,
    ...(photo.history || []).map(revision => revision.file)]).filter((file): file is File => Boolean(file)))];
  const uploadedUrls = await uploadCarImages(files, id);
  const uploaded = new Map(files.map((file, index) => [file, uploadedUrls[index]]));
  const resolveUrl = (photo: VehiclePhotoRevision) => photo.file ? uploaded.get(photo.file) : photo.url;
  let submitted = false;
  try {
    const urls = photos.map(photo => photo.pendingFile ? uploaded.get(photo.pendingFile) : photo.url);
    const history = Object.fromEntries(photos.flatMap((photo, index) => photo.history?.length
      ? [[urls[index], photo.history.map(revision => ({ url: resolveUrl(revision), savedAt: revision.savedAt }))]] : []));
    const hasHistory = photos.some(photo => Object.hasOwn(photo, 'history'));
    const payload = normalizeCarPayload({ ...values, ...(hasHistory ? { fotos_historial: history } : {}) }, urls);
    submitted = true;
    const result = id ? await api.put<VehicleSaveReceipt>(`/api/autos/${id}`, payload) : await api.post<VehicleSaveReceipt>('/api/autos', payload);
    applyVehicleMutationEffects(result?.version, id ? 'update' : 'create', id || result?.id);
    return result;
  } catch (error) {
    // Una interrupción de red puede ocurrir después de confirmar la escritura.
    // Sólo compensar si sabemos que el servidor rechazó la petición.
    if (uploadedUrls.length && (!submitted || wasVehicleWriteRejected(error))) {
      try { await removeCarImages(uploadedUrls); } catch {
        if (error instanceof Error) error.message += ' Quedaron fotos pendientes de limpieza.';
      }
    }
    throw error;
  }
}
export async function deleteCar(auto: VehicleReference) {
  const result = await api.delete<VehicleDeleteReceipt>(`/api/autos/${auto.id}`);
  applyVehicleMutationEffects(result?.version, 'delete', auto.id);
  return result;
}

export async function restoreCar(auto: VehicleReference) {
  const result = await api.post<VehicleSectionReceipt>(`/api/autos/${auto.id}?action=restore`);
  applyVehicleMutationEffects(result?.version, 'restore', auto.id);
  return result;
}

export async function emptyTrashCars() {
  const result = await api.post<EmptyTrashReceipt>('/api/autos?action=empty-trash');
  applyVehicleMutationEffects(result?.version, 'empty-trash');
  return result;
}

async function changeCarSection<Action extends keyof ArchiveReceipts>(auto: VehicleReference, action: Action) {
  const result = await api.post<ArchiveReceipts[Action]>(`/api/autos/${auto.id}?action=${action}`);
  applyVehicleMutationEffects(result?.version, action, auto.id);
  return result;
}

export const markCarSold = (auto: VehicleReference) => changeCarSection(auto, 'sell');
export const unmarkCarSold = (auto: VehicleReference) => changeCarSection(auto, 'unsell');
// La eliminación definitiva ya se confirmó en Neon; la limpieza de fotos se
// procesa de forma durable en segundo plano y no debe bloquear ni ensuciar la
// confirmación visible del administrador.
export const permanentlyDeleteCar = async (auto: VehicleReference) => {
  const result = await changeCarSection(auto, 'permanent-delete');
  return { ...result, cleanupPending: false };
};
