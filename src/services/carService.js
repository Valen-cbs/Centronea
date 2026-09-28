import { api } from '../lib/apiClient.js';
import { carFieldsSchema } from '../../shared/carSchemas.js';
import { normalizeCarPayload } from '../lib/carForm.js';
import { removeCarImages, uploadCarImages } from '../lib/storage.js';
import { clearCatalogSnapshot, clearAutoDetailCache, saveCatalogVersion } from '../lib/catalogCache.js';
import { clearCatalogQueryCache, clearPhotosCache } from './catalogService.js';

export async function saveCar({ id, values, existingPhotos = [], newFiles = [] }) {
  carFieldsSchema.parse(values);
  if (existingPhotos.length + newFiles.length < 1 || existingPhotos.length + newFiles.length > 50) {
    throw new Error('El vehículo debe tener entre 1 y 50 fotos.');
  }
  const uploadedUrls = await uploadCarImages(newFiles, id);
  let submitted = false;
  try {
    const payload = normalizeCarPayload(values, existingPhotos, uploadedUrls);
    submitted = true;
    const result = id ? await api.put(`/api/autos/${id}`, payload) : await api.post('/api/autos', payload);
    if (result?.version) {
      saveCatalogVersion(result.version);
    }
    clearCatalogSnapshot();
    clearCatalogQueryCache();
    clearAutoDetailCache();
    clearPhotosCache();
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
  if (result?.version) {
    saveCatalogVersion(result.version);
  }
  clearCatalogSnapshot();
  clearCatalogQueryCache();
  clearAutoDetailCache();
  clearPhotosCache();
  return result;
}

export async function restoreCar(auto) {
  const result = await api.post(`/api/autos/${auto.id}?action=restore`);
  if (result?.version) {
    saveCatalogVersion(result.version);
  }
  clearCatalogSnapshot();
  clearCatalogQueryCache();
  clearAutoDetailCache();
  clearPhotosCache();
  return result;
}

export async function emptyTrashCars() {
  const result = await api.post('/api/autos?action=empty-trash');
  if (result?.version) {
    saveCatalogVersion(result.version);
  }
  clearCatalogSnapshot();
  clearCatalogQueryCache();
  clearAutoDetailCache();
  clearPhotosCache();
  return result;
}
