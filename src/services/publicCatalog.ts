import { DEFAULT_PAGE_SIZE } from '../../shared/constants.js';
import { api } from '../lib/apiClient.js';
import {
  saveCatalogSnapshot, readCatalogSnapshot, getStoredCatalogVersion, saveCatalogVersion, CATALOG_CHANGED_EVENT,
} from '../lib/catalogCache.js';
import { isCatalogPage, isVehicleRow } from '../lib/catalogPayload.js';
import { isCatalogVersionBehind } from '../lib/catalogRevision.js';
import { isCompleteCatalog, selectCatalog } from '../lib/catalogQuery.js';
import { createMemoryReadCache } from '../lib/memoryReadCache.js';
import type { CatalogFilters, CatalogPage, CatalogVersion, InventoryFilters } from '../types/catalog.js';

const queryCache = createMemoryReadCache<CatalogPage>({ ttlMs: 300_000, maxEntries: 60 });
let generation = 0;
let snapshotRefresh: Promise<void> | null = null;
let snapshotRefreshAt = 0;

export function clearPublicCatalogQueries({ invalidatePending = true } = {}) {
  queryCache.invalidate();
  if (!invalidatePending) return;
  generation++;
  api.invalidateCatalogRequests();
  snapshotRefresh = null;
  snapshotRefreshAt = 0;
}

export function getCachedCatalogQuery(filters: CatalogFilters = {}): CatalogPage | null {
  return queryCache.peek(JSON.stringify(filters), entry => !isCatalogVersionBehind(entry.version, getStoredCatalogVersion()));
}

function cacheQuery(filters: CatalogFilters, data: CatalogPage) {
  queryCache.set(JSON.stringify(filters), data);
}

function getMemoryCatalog() {
  const catalog = getCachedCatalogQuery({});
  return isCompleteCatalog(catalog) ? catalog : getCachedCatalogQuery({ pageSize: 100 });
}

/** Render inmediato de cualquier filtro, con todo el stock disponible. */
export function getCatalogSnapshotForFilters(filters: CatalogFilters = {}, { allowStale = false } = {}): CatalogPage | null {
  const snapshot = getMemoryCatalog() || readCatalogSnapshot(undefined, { allowStale });
  return isCompleteCatalog(snapshot) ? selectCatalog(snapshot, filters) : null;
}

function revalidateSnapshot(version: CatalogVersion | null | undefined, force = false) {
  if (snapshotRefresh || (!force && snapshotRefreshAt && Date.now() - snapshotRefreshAt < 30_000)) return;
  snapshotRefreshAt = Date.now();
  const startedIn = generation;
  const request = fetchCatalogPage().then(result => {
    if (startedIn !== generation || !isCompleteCatalog(result) ||
        isCatalogVersionBehind(result.version, version) ||
        isCatalogVersionBehind(result.version, getStoredCatalogVersion())) return;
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
  if (filters.sortBy && filters.sortBy !== 'price_desc' && filters.sortBy !== 'mixed') params.sortBy = filters.sortBy;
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
    if ('catalogData' in response) {
      const { catalogData, ...page } = response;
      if (Array.isArray(catalogData) && catalogData.length === page.total && catalogData.every(isVehicleRow)) {
        result = { ...page, data: catalogData };
      }
    } else {
      result = response;
    }
  }
  const latest = getCachedCatalogQuery(params);
  if (latest && isCatalogVersionBehind(result?.version, latest.version)) return latest;
  if (isCompleteCatalog(latest) && !isCompleteCatalog(result) &&
      !isCatalogVersionBehind(latest.version, result?.version)) return latest;
  const retained = readCatalogSnapshot(undefined, { allowStale: true });
  // Si falló la lectura auxiliar de la revisión después del PUT, tampoco
  // sustituir la edición confirmada con la misma versión del CDN.
  if (retained?.retainedAfterEdit && String(result?.version) === String(retained.version)) return null;
  if (result &&
      !isCatalogVersionBehind(result.version, retained?.version) &&
      !isCatalogVersionBehind(result.version, getStoredCatalogVersion())) {
    cacheQuery(params, result);
    const keys = Object.keys(params);
    const completeDefault = keys.every(key => key === 'pageSize') && isCompleteCatalog(result);
    if (completeDefault) cacheQuery({}, result);
    if (completeDefault) {
      saveCatalogSnapshot(result.data, result.total, result.version ?? null, result.exchangeRate ?? null);
      saveCatalogVersion(result.version, { notify: false });
    }
  }
  return result;
}

export async function fetchPublicCatalog(filters: InventoryFilters, { force = false } = {}): Promise<CatalogPage | null> {
  const memory = getMemoryCatalog();
  if (isCompleteCatalog(memory)) return selectCatalog(memory, filters);
  const snapshot = readCatalogSnapshot(undefined, { allowStale: true });
  const knownVersion = getStoredCatalogVersion();
  if (isCompleteCatalog(snapshot) && (snapshot.retainedAfterEdit || snapshot.pricingVersion === knownVersion ||
      !isCatalogVersionBehind(snapshot.version, knownVersion))) {
    revalidateSnapshot(knownVersion ?? snapshot.version, force);
    return selectCatalog(snapshot, filters);
  }
  let catalog = await fetchCatalogPage();
  // Compatibilidad con el deploy anterior, que entregaba sólo la primera página.
  if (catalog && !isCompleteCatalog(catalog)) catalog = await fetchCatalogPage({ pageSize: 100 });
  return isCompleteCatalog(catalog) ? selectCatalog(catalog, filters) : fetchCatalogPage(filters);
}
