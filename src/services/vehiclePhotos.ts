import { api } from '../lib/apiClient.js';
import { getCachedDetail } from '../lib/catalogCache.js';
import { normalizeCarPhotos } from '../lib/carNormalizer.js';
import type { VehicleId, VehicleRevision } from '../types/catalog.js';

interface PhotoSnapshot {
  fotos: unknown;
  revision?: VehicleRevision | null;
}

// Las listas cambian aunque cada archivo de R2 sea inmutable.
const PHOTO_TTL_MS = 300_000;
const photosCache = new Map<string, { photos: string[]; revision: VehicleRevision | null; timestamp: number }>();
const inFlightPhotos = new Map<string, Promise<string[]>>();
let generation = 0;

export async function fetchAutoPhotosById(id: VehicleId): Promise<string[]> {
  const result = await api.get<PhotoSnapshot>(`/api/autos/${id}/fotos`);
  return normalizeCarPhotos(result.fotos);
}

export function getCachedPhotos(id: VehicleId, revision?: VehicleRevision | null): string[] | null {
  const key = String(id);
  const entry = photosCache.get(key);
  if (entry) {
    if (Date.now() - entry.timestamp < PHOTO_TTL_MS &&
        (revision == null || String(entry.revision) === String(revision))) return entry.photos;
    photosCache.delete(key);
  }
  const detail = getCachedDetail(id, revision);
  const photos = normalizeCarPhotos(detail?.fotos);
  return photos.length && (detail?.fotos_total == null || photos.length >= Number(detail.fotos_total)) ? photos : null;
}

export function clearPhotosCache(id?: VehicleId | null, invalidateTransport = true) {
  generation++;
  if (invalidateTransport) api.invalidateCatalogRequests();
  if (id == null) photosCache.clear();
  else photosCache.delete(String(id));
  inFlightPhotos.clear();
}

export async function fetchAndCachePhotos(id: VehicleId, revision?: VehicleRevision | null): Promise<string[]> {
  const cached = getCachedPhotos(id, revision);
  if (cached) return cached;
  const key = JSON.stringify([String(id), revision ?? null]);
  const pending = inFlightPhotos.get(key);
  if (pending) return pending;

  const startedIn = generation;
  const request = api.get<PhotoSnapshot>(`/api/autos/${id}/fotos`)
    .then(result => {
      if (startedIn !== generation) return fetchAndCachePhotos(id, revision);
      if (revision != null && String(result.revision) !== String(revision)) {
        throw Object.assign(new Error('Las fotos todavía se están actualizando.'), { code: 'STALE_PHOTO_REVISION' });
      }
      const photos = normalizeCarPhotos(result.fotos);
      if (photos.length) {
        photosCache.set(String(id), { photos, revision: result.revision ?? null, timestamp: Date.now() });
        const oldest = photosCache.keys().next().value;
        if (photosCache.size > 100 && oldest !== undefined) photosCache.delete(oldest);
      }
      return photos;
    })
    .finally(() => { if (inFlightPhotos.get(key) === request) inFlightPhotos.delete(key); });
  inFlightPhotos.set(key, request);
  return request;
}
