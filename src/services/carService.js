import { api } from '../lib/apiClient.js';
import { carFieldsSchema } from '../../shared/carSchemas.js';
import { normalizeCarPayload } from '../lib/carForm.js';
import { removeCarImages, uploadCarImages } from '../lib/storage.js';
import { invalidateCatalogCaches } from './catalogInvalidation.js';
import { notifyAdminInventoryChange } from './adminInventoryEvents.js';
import { clearEditableImageCache } from './editableImageCache.js';

function invalidateAllLocalCaches(version) {
  clearEditableImageCache();
  invalidateCatalogCaches(version);
}

export async function fetchUnassignedCars() {
  const result = await api.get('/api/autos', { action: 'unassigned' }, { admin: true });
  return result.data;
}

export async function assignCarOwner(id, propietario, propietarioEntidad = '') {
  const result = await api.post(`/api/autos/${id}?action=assign-owner`, {
    propietario,
    propietario_entidad: propietario === 'Otra entidad' ? propietarioEntidad.trim() : null,
  });
  invalidateAllLocalCaches(result?.version);
  notifyAdminInventoryChange('update', id);
  return result;
}

export async function saveCarPhoto({ id, index, originalUrl, file }) {
  const uploaded = await uploadCarImages([file], id);
  let submitted = false;
  try {
    submitted = true;
    const result = await api.post(`/api/autos/${id}?action=update-photo`, { index, originalUrl, url: uploaded[0] });
    invalidateAllLocalCaches(result?.version);
    notifyAdminInventoryChange('update', id);
    return result.fotos;
  } catch (error) {
    if (!submitted || (error.status >= 400 && error.status < 500)) {
      try { await removeCarImages(uploaded); } catch { /* La limpieza durable del servidor conserva el respaldo. */ }
    }
    throw error;
  }
}

export async function saveCar({ id, values, existingPhotos = [], newFiles = [] }) {
  carFieldsSchema.parse(values);
  if (existingPhotos.length + newFiles.length < 1 || existingPhotos.length + newFiles.length > 50) {
    throw new Error('El vehículo debe tener entre 1 y 50 fotos.');
  }
  const photos = [...existingPhotos.map(photo => typeof photo === 'string' ? { url: photo } : photo),
    ...newFiles.map(file => ({ pendingFile: file, history: file.history || [] }))];
  const files = [...new Set(photos.flatMap(photo => [photo.pendingFile,
    ...(photo.history || []).map(revision => revision.file)]).filter(Boolean))];
  const uploadedUrls = await uploadCarImages(files, id);
  const uploaded = new Map(files.map((file, index) => [file, uploadedUrls[index]]));
  const resolveUrl = photo => photo.file ? uploaded.get(photo.file) : photo.url;
  let submitted = false;
  try {
    const urls = photos.map(photo => photo.pendingFile ? uploaded.get(photo.pendingFile) : photo.url);
    const history = Object.fromEntries(photos.flatMap((photo, index) => photo.history?.length
      ? [[urls[index], photo.history.map(revision => ({ url: resolveUrl(revision), savedAt: revision.savedAt }))]] : []));
    const hasHistory = photos.some(photo => Object.hasOwn(photo, 'history'));
    const payload = normalizeCarPayload({ ...values, ...(hasHistory ? { fotos_historial: history } : {}) }, urls);
    submitted = true;
    const result = id ? await api.put(`/api/autos/${id}`, payload) : await api.post('/api/autos', payload);
    invalidateAllLocalCaches(result?.version);
    notifyAdminInventoryChange(id ? 'update' : 'create', id || result?.id);
    return result;
  } catch (error) {
    // Una interrupción de red puede ocurrir después de confirmar la escritura.
    // Sólo compensar si sabemos que el servidor rechazó la petición.
    if (uploadedUrls.length && (!submitted || (error.status >= 400 && error.status < 500))) {
      try { await removeCarImages(uploadedUrls); } catch { error.message += ' Quedaron fotos pendientes de limpieza.'; }
    }
    throw error;
  }
}
export async function deleteCar(auto) {
  const result = await api.delete(`/api/autos/${auto.id}`);
  invalidateAllLocalCaches(result?.version);
  notifyAdminInventoryChange('delete', auto.id);
  return result;
}

export async function restoreCar(auto) {
  const result = await api.post(`/api/autos/${auto.id}?action=restore`);
  invalidateAllLocalCaches(result?.version);
  notifyAdminInventoryChange('restore', auto.id);
  return result;
}

export async function emptyTrashCars() {
  const result = await api.post('/api/autos?action=empty-trash');
  invalidateAllLocalCaches(result?.version);
  notifyAdminInventoryChange('empty-trash');
  return result;
}

async function changeCarSection(auto, action) {
  const result = await api.post(`/api/autos/${auto.id}?action=${action}`);
  invalidateAllLocalCaches(result?.version);
  notifyAdminInventoryChange(action, auto.id);
  return result;
}

export const markCarSold = auto => changeCarSection(auto, 'sell');
export const unmarkCarSold = auto => changeCarSection(auto, 'unsell');
// La eliminación definitiva ya se confirmó en Neon; la limpieza de fotos se
// procesa de forma durable en segundo plano y no debe bloquear ni ensuciar la
// confirmación visible del administrador.
export const permanentlyDeleteCar = async (auto) => {
  const result = await changeCarSection(auto, 'permanent-delete');
  return { ...result, cleanupPending: false };
};
