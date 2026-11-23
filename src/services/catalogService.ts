import { clearAdminCatalogCache, fetchAdminAutosRows } from './adminInventory.js';
import { clearPublicCatalogQueries, fetchPublicCatalog } from './publicCatalog.js';
import type { InventoryFilters } from '../types/catalog.js';

export { clearAdminCatalogCache, fetchAdminAutosRows, getCachedAdminAuto, getCachedAdminCatalog, prefetchAdminInventory } from './adminInventory.js';
export { getCachedCatalogQuery, getCatalogSnapshotForFilters } from './publicCatalog.js';
export { clearPhotosCache, fetchAndCachePhotos, fetchAutoPhotosById, getCachedPhotos } from './vehiclePhotos.js';

export function clearCatalogQueryCache(options?: { invalidatePending?: boolean }) {
  clearPublicCatalogQueries(options);
  clearAdminCatalogCache();
}

/** Punto de entrada compatible con las consultas antiguas que piden fotos privadas. */
export function fetchAutosRows(filters: InventoryFilters = {}, options?: { force?: boolean }) {
  return filters.photos === 'all' ? fetchAdminAutosRows(filters) : fetchPublicCatalog(filters, options);
}
