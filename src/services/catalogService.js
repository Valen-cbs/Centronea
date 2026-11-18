import { DEFAULT_PAGE_SIZE } from '../../shared/constants.js';
import { api } from '../lib/apiClient.js';
import { normalizeCarPhotos } from '../lib/carNormalizer.js';
import { saveCatalogSnapshot, readCatalogSnapshot, getStoredCatalogVersion, getCachedDetail, saveCatalogVersion, CATALOG_CHANGED_EVENT } from '../lib/catalogCache.js';
import { isCatalogVersionBehind } from '../lib/catalogRevision.js';
import { isCompleteCatalog, selectCatalog } from '../lib/catalogQuery.js';
import { getAdminSession } from '../lib/adminAuth.js';

const queryCache = new Map();
let queryCacheGeneration = 0;
const QUERY_CACHE_TTL_MS = 300_000; // 5 minutos (desalojado automáticamente en mutaciones o al cambiar de versión)
const adminCatalogs = new Map();
let adminGeneration = 0;
let adminSessionToken = null;
let snapshotRefresh = null;
let snapshotRefreshAt = 0;

export function clearAdminCatalogCache() {
  adminGeneration++;
  adminCatalogs.clear();
}

if (typeof window !== 'undefined') {
  window.addEventListener('centronea_admin_auth', clearAdminCatalogCache);
  window.addEventListener('storage', event => {
    if (event.key === 'centronea_admin_inventory_change') clearAdminCatalogCache();
  });
}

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
  snapshotRefresh = null;
  snapshotRefreshAt = 0;
  clearAdminCatalogCache();
}

function revalidateSnapshot(snapshotVersion) {
  if (snapshotRefresh || (snapshotRefreshAt && Date.now() - snapshotRefreshAt < 30_000)) return;
  snapshotRefreshAt = Date.now();
  const generation = queryCacheGeneration;
  const request = fetchCatalogPage().then(result => {
    if (generation !== queryCacheGeneration || !isCompleteCatalog(result) ||
        isCatalogVersionBehind(result.version, snapshotVersion) ||
        isCatalogVersionBehind(result.version, getStoredCatalogVersion())) return;
    saveCatalogVersion(result.version, { notify: false });
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(CATALOG_CHANGED_EVENT, {
      detail: { version: result.version, refreshed: true },
    }));
  }).catch(() => { /* El snapshot válido sostiene la navegación si la red falla. */ })
    .finally(() => { if (snapshotRefresh === request) snapshotRefresh = null; });
  snapshotRefresh = request;
}

/** Render inmediato de cualquier filtro, sólo si el snapshot contiene todo el stock. */
export function getCatalogSnapshotForFilters(filters = {}) {
  const snapshot = getCachedCatalogQuery({}) || getCachedCatalogQuery({ pageSize: 100 }) || readCatalogSnapshot();
  return isCompleteCatalog(snapshot) ? selectCatalog(snapshot, filters) : null;
}

/**
 * Petición al catálogo con normalización estricta de la clave de caché:
 * Omitimos parámetros por defecto para que la URL sea limpia ("/api/autos")
 * y las solicitudes públicas simultáneas puedan compartir la petición en vuelo.
 */
async function fetchCatalogPage(filters = {}) {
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
  const response = await api.get('/api/autos', cleanParams);
  const { catalogData, ...page } = response || {};
  const result = Array.isArray(catalogData) ? { ...page, data: catalogData } : response;
  // Una mutación invalidó esta petición: revalidar antes de publicar o guardar su respuesta.
  if (generation !== queryCacheGeneration) return fetchCatalogPage(filters);
  const newer = getCachedCatalogQuery(cleanParams);
  if (newer && isCatalogVersionBehind(result?.version, newer.version)) return newer;
  if (result && Array.isArray(result.data) &&
      !isCatalogVersionBehind(result.version, readCatalogSnapshot()?.version) &&
      !isCatalogVersionBehind(result.version, getStoredCatalogVersion())) {
    setCachedCatalogQuery(cleanParams, result);
    // Sincronizar el snapshot persistente si es la vista inicial por defecto
    const isDefaultCatalog = Object.keys(cleanParams).length === 0;
    const isFullDefault = Object.keys(cleanParams).every(key => key === 'pageSize') && isCompleteCatalog(result);
    if (isDefaultCatalog || isFullDefault) {
      if (isFullDefault) setCachedCatalogQuery({}, result);
      saveCatalogSnapshot(result.data, result.total, result.version ?? null, result.exchangeRate ?? null);
    }
  }
  return result;
}

/** Una respuesta pública compartida; filtros, orden y páginas se resuelven en memoria. */
export async function fetchAutosRows(filters = {}) {
  if (filters.photos === 'all') return fetchAdminAutosRows(filters);
  const memory = getCachedCatalogQuery({}) || getCachedCatalogQuery({ pageSize: 100 });
  if (isCompleteCatalog(memory)) return selectCatalog(memory, filters);
  const snapshot = readCatalogSnapshot();
  if (isCompleteCatalog(snapshot)) {
    revalidateSnapshot(snapshot.version);
    return selectCatalog(snapshot, filters);
  }
  let catalog = await fetchCatalogPage();
  // Compatibilidad con un CDN/snapshot del deploy anterior que aún entrega 12.
  if (Array.isArray(catalog?.data) && !isCompleteCatalog(catalog)) catalog = await fetchCatalogPage({ pageSize: 100 });
  return isCompleteCatalog(catalog) ? selectCatalog(catalog, filters) : fetchCatalogPage(filters);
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
  if (entry) {
    if (Date.now() - entry.timestamp < PHOTOS_TTL_MS &&
        (revision == null || String(entry.revision) === String(revision))) return entry.photos;
    photosCache.delete(key);
  }
  // Un detalle público completo ya contiene la galería: no descargarla de nuevo.
  const detail = getCachedDetail(id, revision);
  const photos = normalizeCarPhotos(detail?.fotos);
  return photos.length && (detail.fotos_total == null || photos.length >= detail.fotos_total) ? photos : null;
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


function readAdminCatalogSession() {
  const token = getAdminSession()?.token ?? null;
  if (adminSessionToken !== token) {
    clearAdminCatalogCache();
    adminSessionToken = token;
  }
  return token;
}

function selectAdminCatalog(catalog, filters) {
  const data = catalog.data.filter(car => filters.trash === 'only' ? Boolean(car.deleted_at)
    : !car.deleted_at && (filters.sold === 'only'
      ? Boolean(car.sold_at) || car.estado === 'Vendido'
      : !car.sold_at && car.estado !== 'Vendido'));
  return selectCatalog({ ...catalog, data, total: data.length }, filters, { admin: true });
}

/** Ficha completa ya autenticada, conservada sólo durante la sesión actual. */
export function getCachedAdminAuto(id) {
  if (!readAdminCatalogSession()) return null;
  const entry = adminCatalogs.get('inventory');
  if (!entry?.catalog || Date.now() - entry.timestamp >= QUERY_CACHE_TTL_MS ||
      isCatalogVersionBehind(entry.catalog.version, getStoredCatalogVersion())) return null;
  const row = entry.catalog.data.find(car => String(car.id) === String(id));
  if (!row || row.revision == null || !Object.hasOwn(row, 'fotos_historial') ||
      !Object.hasOwn(row, 'propietario') || !Array.isArray(row.fotos) || row.fotos.length < (row.fotos_total ?? 0)) return null;
  return { ...row, version: entry.catalog.version };
}

/** Lectura síncrona privada para que cambiar de sección no desmonte la tabla. */
export function getCachedAdminCatalog(filters = {}) {
  if (!readAdminCatalogSession()) return null;
  const key = 'inventory';
  const entry = adminCatalogs.get(key);
  if (!entry?.catalog || Date.now() - entry.timestamp >= QUERY_CACHE_TTL_MS ||
      isCatalogVersionBehind(entry.catalog.version, getStoredCatalogVersion())) return null;
  return selectAdminCatalog(entry.catalog, filters);
}

/** Una lectura por vigencia, compartida por inicio, publicados, vendidos y papelera. */
export async function prefetchAdminInventory() {
  if (!getAdminSession()?.token) return;
  await Promise.allSettled([fetchAdminAutosRows()]);
}

export async function fetchAdminAutosRows(filters = {}) {
  const token = readAdminCatalogSession();
  const key = 'inventory';
  const cached = token ? adminCatalogs.get(key) : null;
  if (cached && Date.now() - cached.timestamp < QUERY_CACHE_TTL_MS) {
    const generation = adminGeneration;
    const catalog = await cached.promise;
    if ((getAdminSession()?.token ?? null) !== token) throw new Error('La sesión administrativa cambió.');
    if (generation !== adminGeneration) return fetchAdminAutosRows(filters);
    if (!isCatalogVersionBehind(catalog?.version, getStoredCatalogVersion())) {
      return isCompleteCatalog(catalog) ? selectAdminCatalog(catalog, filters)
        : api.get('/api/autos', { ...filters, photos: 'all' });
    }
    adminCatalogs.delete(key);
  }
  const generation = adminGeneration;
  const params = {
    sortBy: 'price_desc',
    pageSize: 100,
    photos: 'all',
    inventory: 'all',
  };
  const promise = api.get('/api/autos', params);
  const entry = { promise, timestamp: Date.now(), catalog: null };
  if (token) adminCatalogs.set(key, entry);
  try {
    const catalog = await promise;
    if ((getAdminSession()?.token ?? null) !== token) throw new Error('La sesión administrativa cambió.');
    if (generation !== adminGeneration) return fetchAdminAutosRows(filters);
    // Mantener una salida segura si el inventario supera el techo previsto.
    if (!isCompleteCatalog(catalog)) {
      if (adminCatalogs.get(key) === entry) adminCatalogs.delete(key);
      return api.get('/api/autos', { ...filters, photos: 'all' });
    }
    entry.catalog = catalog;
    entry.timestamp = Date.now();
    return selectAdminCatalog(catalog, filters);
  } catch (error) {
    if (adminCatalogs.get(key) === entry) adminCatalogs.delete(key);
    throw error;
  }
}
