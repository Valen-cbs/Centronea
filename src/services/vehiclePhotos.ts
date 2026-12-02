import { api } from '../lib/apiClient.js';
import { getCachedDetail } from '../lib/catalogCache.js';
import { isPhotoSnapshot } from '../lib/catalogPayload.js';
import { isCatalogVersionBehind } from '../lib/catalogRevision.js';
import { normalizeCarPhotos } from '../lib/carNormalizer.js';
import { createMemoryReadCache } from '../lib/memoryReadCache.js';
import type { VehicleId, VehicleRevision } from '../types/catalog.js';

interface PhotoRevision {
  photoRevision?: string;
  revision?: VehicleRevision | null;
}

// Las listas cambian aunque cada archivo de R2 sea inmutable.
const photosCache = createMemoryReadCache<PhotoRevision & { photos: string[] }>({
  ttlMs: 300_000, maxEntries: 100,
});
const inFlightPhotos = new Map<string, Promise<string[]>>();
let generation = 0;

async function readPhotoSnapshot(id: VehicleId) {
  const result = await api.get<unknown>(`/api/autos/${id}/fotos`);
  if (!isPhotoSnapshot(result)) throw new Error('Respuesta inválida de las fotos del vehículo.');
  return result;
}

export async function fetchAutoPhotosById(id: VehicleId): Promise<string[]> {
  return normalizeCarPhotos((await readPhotoSnapshot(id)).fotos);
}

function matchesRevision(value: PhotoRevision, revision?: VehicleRevision | null, photoRevision?: string) {
  if (photoRevision && value.photoRevision) return photoRevision === value.photoRevision;
  return revision == null || String(revision) === String(value.revision);
}

export function getCachedPhotos(id: VehicleId, revision?: VehicleRevision | null, photoRevision?: string): string[] | null {
  const key = String(id);
  const entry = photosCache.peek(key);
  if (entry) {
    if (matchesRevision(entry, revision, photoRevision)) return entry.photos;
    if (isCatalogVersionBehind(entry.revision, revision)) photosCache.delete(key);
  }
  const detail = getCachedDetail(id, photoRevision ? null : revision);
  if (detail && !matchesRevision(detail, revision, photoRevision)) return null;
  const photos = normalizeCarPhotos(detail?.fotos);
  return photos.length && (detail?.fotos_total == null || photos.length >= Number(detail.fotos_total)) ? photos : null;
}

export function clearPhotosCache(id?: VehicleId | null, invalidateTransport = true) {
  generation++;
  if (invalidateTransport) api.invalidateCatalogRequests();
  if (id == null) photosCache.invalidate();
  else photosCache.delete(String(id));
  inFlightPhotos.clear();
}

export async function fetchAndCachePhotos(id: VehicleId, revision?: VehicleRevision | null, photoRevision?: string): Promise<string[]> {
  const cached = getCachedPhotos(id, revision, photoRevision);
  if (cached) return cached;
  const key = JSON.stringify([String(id), revision ?? null, photoRevision ?? null]);
  const pending = inFlightPhotos.get(key);
  if (pending) return pending;

  const startedIn = generation;
  const request = readPhotoSnapshot(id)
    .then(result => {
      if (startedIn !== generation) return fetchAndCachePhotos(id, revision, photoRevision);
      if (!matchesRevision(result, revision, photoRevision)) {
        throw Object.assign(new Error('Las fotos todavía se están actualizando.'), { code: 'STALE_PHOTO_REVISION' });
      }
      const photos = normalizeCarPhotos(result.fotos);
      const latest = photosCache.peek(String(id));
      if (photos.length && !isCatalogVersionBehind(result.revision, latest?.revision)) {
        photosCache.set(String(id), { photos, revision: result.revision, photoRevision: result.photoRevision });
      }
      return photos;
    })
    .finally(() => { if (inFlightPhotos.get(key) === request) inFlightPhotos.delete(key); });
  inFlightPhotos.set(key, request);
  return request;
}
