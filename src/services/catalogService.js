import { api } from '../lib/apiClient.js';
import { normalizeCarPhotos } from '../lib/carNormalizer.js';

/**
 * Petición al catálogo con normalización estricta de la clave de caché:
 * Omitimos parámetros por defecto para que la URL sea limpia ("/api/autos")
 * y las solicitudes públicas simultáneas puedan compartir la petición en vuelo.
 */
export async function fetchAutosRows(filters = {}) {
  const cleanParams = {};

  if (filters.query?.trim()) cleanParams.query = filters.query.trim();
  if (filters.estado && filters.estado !== 'Todos') cleanParams.estado = filters.estado;
  if (filters.sortBy && filters.sortBy !== 'price_desc') cleanParams.sortBy = filters.sortBy;
  if (filters.page && Number(filters.page) !== 1) cleanParams.page = filters.page;
  if (filters.pageSize && Number(filters.pageSize) !== 12) cleanParams.pageSize = filters.pageSize;
  if (filters.minPrice !== undefined && filters.minPrice !== null) cleanParams.minPrice = filters.minPrice;
  if (filters.maxPrice !== undefined && filters.maxPrice !== null) cleanParams.maxPrice = filters.maxPrice;
  if (filters.currency) cleanParams.currency = filters.currency;
  if (filters.photos) cleanParams.photos = filters.photos;

  return api.get('/api/autos', cleanParams);
}


export async function fetchAutoPhotosById(id) {
  const result = await api.get(`/api/autos/${id}/fotos`);
  return normalizeCarPhotos(result.fotos);
}

// Cache en memoria de fotos completas por id de vehículo.
// Persiste durante toda la sesión sin necesidad de localStorage ni indexedDB.
// Clave: auto.id (string UUID), Valor: string[] de URLs
const photosCache = new Map();

export function getCachedPhotos(id) {
  return photosCache.get(id) ?? null;
}

export async function fetchAndCachePhotos(id) {
  if (photosCache.has(id)) return photosCache.get(id);
  const photos = await fetchAutoPhotosById(id);
  if (photos.length > 0) photosCache.set(id, photos);
  return photos;
}


export async function fetchAdminAutosRows(filters) {
  return api.get('/api/autos', {
    query: filters.query,
    estado: filters.estado,
    sortBy: filters.sortBy,
    page: filters.page,
    pageSize: filters.pageSize,
    minPrice: filters.minPrice,
    maxPrice: filters.maxPrice,
    photos: 'all',
  });
}

