import { DEFAULT_PAGE_SIZE } from '../../shared/constants.js';
import { api } from '../lib/apiClient.js';
import { normalizeCarPhotos } from '../lib/carNormalizer.js';
import { saveCatalogSnapshot, getStoredCatalogVersion } from '../lib/catalogCache.js';
import { isCatalogVersionBehind } from '../lib/catalogRevision.js';

const queryCache = new Map();
let queryCacheGeneration = 0;
const QUERY_CACHE_TTL_MS = 300_000; // 5 minutos (desalojado automáticamente en mutaciones o al cambiar de versión)

export function getCachedCatalogQuery(filters = {}) {
  const key = JSON.stringify(filters);
  const entry = queryCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp >= QUERY_CACHE_TTL_MS ||
      isCatalogVersionBehind(entry.data.version, getStoredCatalogVersion())) {
    queryCache.delete(key);
    return null;
  }
  return entry.data;
}

function setCachedCatalogQuery(filters, data) {
  const key = JSON.stringify(filters);
  queryCache.set(key, { data, timestamp: Date.now() });
  if (queryCache.size > 60) {
    const oldestKey = queryCache.keys().next().value;
    queryCache.delete(oldestKey);
  }
}

export function clearCatalogQueryCache() {
  queryCacheGeneration += 1;
  api.invalidateCatalogRequests();
  queryCache.clear();
}

/**
 * Petición al catálogo con normalización estricta de la clave de caché:
 * Omitimos parámetros por defecto para que la URL sea limpia ("/api/autos")
 * y las solicitudes públicas simultáneas puedan compartir la petición en vuelo.
 */
export async function fetchAutosRows(filters = {}) {
  const cleanParams = {};

  if (filters.query?.trim()) cleanParams.query = filters.query.trim();
  if (filters.estado && filters.estado !== 'Todos') cleanParams.estado = filters.estado;
  if (filters.tipo_vehiculo) cleanParams.tipo_vehiculo = filters.tipo_vehiculo;
  if (filters.sortBy && filters.sortBy !== 'price_desc') cleanParams.sortBy = filters.sortBy;
  if (filters.page && Number(filters.page) !== 1) cleanParams.page = filters.page;
  if (filters.pageSize && Number(filters.pageSize) !== DEFAULT_PAGE_SIZE) cleanParams.pageSize = filters.pageSize;
  if (filters.minPrice !== undefined && filters.minPrice !== null) cleanParams.minPrice = filters.minPrice;
  if (filters.maxPrice !== undefined && filters.maxPrice !== null) cleanParams.maxPrice = filters.maxPrice;
  if (filters.currency) cleanParams.currency = filters.currency;
  if (filters.photos) cleanParams.photos = filters.photos;

  const cached = getCachedCatalogQuery(cleanParams);
  if (cached) {
    return cached;
  }

  const generation = queryCacheGeneration;
  const result = await api.get('/api/autos', cleanParams);
  // Una mutación invalidó esta petición: revalidar antes de publicar o guardar su respuesta.
  if (generation !== queryCacheGeneration) return fetchAutosRows(filters);
  const newer = getCachedCatalogQuery(cleanParams);
  if (newer && isCatalogVersionBehind(result?.version, newer.version)) return newer;
  if (result && Array.isArray(result.data) &&
      !isCatalogVersionBehind(result.version, getStoredCatalogVersion())) {
    setCachedCatalogQuery(cleanParams, result);
    // Sincronizar el snapshot persistente si es la vista inicial por defecto
    const isDefaultCatalog = Object.keys(cleanParams).length === 0;
    if (isDefaultCatalog) {
      saveCatalogSnapshot(result.data, result.total, result.version ?? null);
    }
  }
  return result;
}


export async function fetchAutoPhotosById(id) {
  const result = await api.get(`/api/autos/${id}/fotos`);
  return normalizeCarPhotos(result.fotos);
}

// Las listas cambian aunque cada archivo de R2 sea inmutable. Acotar su vigencia
// y comprobar la revisión del vehículo evita retener fotos eliminadas.
const photosCache = new Map();
const PHOTOS_TTL_MS = 300_000;
let photosCacheGeneration = 0;
const inFlightPhotos = new Map();

export function getCachedPhotos(id, revision) {
  const key = String(id);
  const entry = photosCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp >= PHOTOS_TTL_MS ||
      (revision != null && String(entry.revision) !== String(revision))) {
    photosCache.delete(key);
    return null;
  }
  return entry.photos;
}

export function clearPhotosCache() {
  photosCacheGeneration += 1;
  api.invalidateCatalogRequests();
  photosCache.clear();
  inFlightPhotos.clear();
}

export async function fetchAndCachePhotos(id, revision) {
  const cached = getCachedPhotos(id, revision);
  if (cached) return cached;
  const key = JSON.stringify([String(id), revision ?? null]);
  if (inFlightPhotos.has(key)) return inFlightPhotos.get(key);

  const generation = photosCacheGeneration;
  const request = api.get(`/api/autos/${id}/fotos`)
    .then((result) => {
      if (generation !== photosCacheGeneration) return fetchAndCachePhotos(id, revision);
      if (revision != null && String(result.revision) !== String(revision)) {
        const error = Object.assign(new Error('Las fotos todavía se están actualizando.'), {
          code: 'STALE_PHOTO_REVISION',
        });
        throw error;
      }
      const photos = normalizeCarPhotos(result.fotos);
      if (Array.isArray(photos) && photos.length > 0) {
        photosCache.set(String(id), { photos, revision: result.revision ?? null, timestamp: Date.now() });
        if (photosCache.size > 100) photosCache.delete(photosCache.keys().next().value);
      }
      return photos;
    })
    .finally(() => {
      if (inFlightPhotos.get(key) === request) inFlightPhotos.delete(key);
    });

  inFlightPhotos.set(key, request);
  return request;
}


export async function fetchAdminAutosRows(filters) {
  const params = {
    query: filters.query,
    estado: filters.estado,
    sortBy: filters.sortBy,
    page: filters.page,
    pageSize: filters.pageSize,
    minPrice: filters.minPrice,
    maxPrice: filters.maxPrice,
    photos: 'all',
  };
  if (filters.trash) params.trash = filters.trash;
  if (filters.sold) params.sold = filters.sold;
  return api.get('/api/autos', params);
}
