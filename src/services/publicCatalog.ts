import { DEFAULT_PAGE_SIZE } from '../../shared/constants.js';
import { api } from '../lib/apiClient.js';
import {
  saveCatalogSnapshot, readCatalogSnapshot, getStoredCatalogVersion, saveCatalogVersion, CATALOG_CHANGED_EVENT,
} from '../lib/catalogCache.js';
import { isCatalogPage, isVehicleRow } from '../lib/catalogPayload.js';
import { isCatalogVersionBehind } from '../lib/catalogRevision.js';
import { isCompleteCatalog, selectCatalog } from '../lib/catalogQuery.js';
import type { CatalogFilters, CatalogPage, CatalogVersion, InventoryFilters } from '../types/catalog.js';

const QUERY_TTL_MS = 300_000;
const queryCache = new Map<string, { data: CatalogPage; timestamp: number }>();
let generation = 0;
let snapshotRefresh: Promise<void> | null = null;
let snapshotRefreshAt = 0;

export function clearPublicCatalogQueries() {
  generation++;
  api.invalidateCatalogRequests();
  queryCache.clear();
  snapshotRefresh = null;
  snapshotRefreshAt = 0;
}

export function getCachedCatalogQuery(filters: CatalogFilters = {}): CatalogPage | null {
  const key = JSON.stringify(filters);
  const entry = queryCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp >= QUERY_TTL_MS ||
      isCatalogVersionBehind(entry.data.version, getStoredCatalogVersion())) {
    queryCache.delete(key);
    return null;
  }
  return entry.data;
}

function cacheQuery(filters: CatalogFilters, data: CatalogPage) {
  queryCache.set(JSON.stringify(filters), { data, timestamp: Date.now() });
  const oldestKey = queryCache.keys().next().value;
  if (queryCache.size > 60 && oldestKey !== undefined) queryCache.delete(oldestKey);
}

function getMemoryCatalog() {
  return getCachedCatalogQuery({}) || getCachedCatalogQuery({ pageSize: 100 });
}

/** Render inmediato de cualquier filtro, con todo el stock disponible. */
export function getCatalogSnapshotForFilters(filters: CatalogFilters = {}): CatalogPage | null {
  const snapshot = getMemoryCatalog() || readCatalogSnapshot();
  return isCompleteCatalog(snapshot) ? selectCatalog(snapshot, filters) : null;
}

function revalidateSnapshot(version: CatalogVersion | null | undefined) {
  if (snapshotRefresh || (snapshotRefreshAt && Date.now() - snapshotRefreshAt < 30_000)) return;
  snapshotRefreshAt = Date.now();
  const startedIn = generation;
  const request = fetchCatalogPage().then(result => {
    if (startedIn !== generation || !isCompleteCatalog(result) ||
        isCatalogVersionBehind(result.version, version) ||
        isCatalogVersionBehind(result.version, getStoredCatalogVersion())) return;
    saveCatalogVersion(result.version, { notify: false });
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(CATALOG_CHANGED_EVENT, {
      detail: { version: result.version, refreshed: true },
    }));
  }).catch(() => { /* El snapshot válido sostiene la navegación si falla la red. */ })
    .finally(() => { if (snapshotRefresh === request) snapshotRefresh = null; });
  snapshotRefresh = request;
}

/** Omitir parámetros por defecto comparte la misma URL con el prefetch. */
async function fetchCatalogPage(filters: InventoryFilters = {}): Promise<CatalogPage | null> {
  const params: InventoryFilters = {};
  if (filters.query?.trim()) params.query = filters.query.trim();
  if (filters.estado && filters.estado !== 'Todos') params.estado = filters.estado;
  if (filters.tipo_vehiculo) params.tipo_vehiculo = filters.tipo_vehiculo;
  if (filters.sortBy && filters.sortBy !== 'price_desc') params.sortBy = filters.sortBy;
  if (filters.page && Number(filters.page) !== 1) params.page = filters.page;
  if (filters.pageSize && Number(filters.pageSize) !== DEFAULT_PAGE_SIZE) params.pageSize = filters.pageSize;
  if (filters.minPrice != null) params.minPrice = filters.minPrice;
  if (filters.maxPrice != null) params.maxPrice = filters.maxPrice;
  if (filters.currency) params.currency = filters.currency;
  if (filters.photos) params.photos = filters.photos;

  const cached = getCachedCatalogQuery(params);
  if (cached) return cached;

  const startedIn = generation;
  const response = await api.get<unknown>('/api/autos', params);
  // Una mutación invalidó la petición mientras estaba en vuelo.
  if (startedIn !== generation) return fetchCatalogPage(filters);
  let result: CatalogPage | null = null;
  if (isCatalogPage(response)) {
    if ('catalogData' in response && Array.isArray(response.catalogData) && response.catalogData.every(isVehicleRow)) {
      const { catalogData, ...page } = response;
      result = { ...page, data: catalogData };
    } else {
      result = response;
    }
  }
  const newer = getCachedCatalogQuery(params);
  if (newer && isCatalogVersionBehind(result?.version, newer.version)) return newer;
  if (result &&
      !isCatalogVersionBehind(result.version, readCatalogSnapshot()?.version) &&
      !isCatalogVersionBehind(result.version, getStoredCatalogVersion())) {
    cacheQuery(params, result);
    const keys = Object.keys(params);
    const completeDefault = keys.every(key => key === 'pageSize') && isCompleteCatalog(result);
    if (completeDefault) cacheQuery({}, result);
    if (!keys.length || completeDefault) {
      saveCatalogSnapshot(result.data, result.total, result.version ?? null, result.exchangeRate ?? null);
    }
  }
  return result;
}

export async function fetchPublicCatalog(filters: InventoryFilters): Promise<CatalogPage | null> {
  const memory = getMemoryCatalog();
  if (isCompleteCatalog(memory)) return selectCatalog(memory, filters);
  const snapshot = readCatalogSnapshot();
  if (isCompleteCatalog(snapshot)) {
    revalidateSnapshot(snapshot.version);
    return selectCatalog(snapshot, filters);
  }
  let catalog = await fetchCatalogPage();
  // Compatibilidad con el deploy anterior, que entregaba sólo la primera página.
  if (catalog && !isCompleteCatalog(catalog)) catalog = await fetchCatalogPage({ pageSize: 100 });
  return isCompleteCatalog(catalog) ? selectCatalog(catalog, filters) : fetchCatalogPage(filters);
}
