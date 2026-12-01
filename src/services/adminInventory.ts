import { getAdminSession } from '../lib/adminAuth.js';
import { isPublishedVehicle, isSoldVehicle } from '../../shared/vehiclePublication.js';
import { api } from '../lib/apiClient.js';
import { getStoredCatalogVersion } from '../lib/catalogCache.js';
import { isAdminVehicleDetail, isAdminCatalogPage } from '../lib/catalogPayload.js';
import { isCompleteCatalog, selectCatalog } from '../lib/catalogQuery.js';
import { isCatalogVersionBehind } from '../lib/catalogRevision.js';
import { adminReadCache } from './adminDataCache.js';
import type { AdminReadCache } from './adminDataCache.js';
import type { CachePeekOptions } from '../lib/readCache.js';
import type { AdminVehicleRow, CatalogPage, InventoryFilters, VehicleId } from '../types/catalog.js';

type Inventory = CatalogPage<AdminVehicleRow>;
const SNAPSHOT_KEY = 'inventory:snapshot';
const INVENTORY_TTL_MS = 300_000;

type InventoryParams = InventoryFilters & { inventory?: 'all' };
interface AdminInventoryDependencies {
  cache: AdminReadCache;
  readInventory(params: InventoryParams): Promise<Inventory>;
  getKnownVersion(): Inventory['version'];
}

export function createAdminInventoryQueries({ cache, readInventory, getKnownVersion }: AdminInventoryDependencies) {
  const isCurrent = (catalog: Inventory) => !isCatalogVersionBehind(catalog.version, getKnownVersion());
  const peekInventory = (options?: CachePeekOptions) => cache.peek(SNAPSHOT_KEY, isCurrent, options);
  const confirmedSnapshot = (catalog: Inventory | null): Inventory | null =>
    isCompleteCatalog(catalog) && isCurrent(catalog) ? catalog : null;
  const peek = (options?: CachePeekOptions) => confirmedSnapshot(peekInventory(options));
  const snapshot = async ({ force = false } = {}): Promise<Inventory | null> => {
    const catalog = await cache.read(SNAPSHOT_KEY,
      async () => {
        const inventory = await readInventory({ sortBy: 'price_desc', pageSize: 100, photos: 'all', inventory: 'all' });
        // Un inventario parcial sólo necesita conservar la revisión y el total.
        return isCompleteCatalog(inventory) ? inventory : { ...inventory, data: [] };
      },
      { ttlMs: INVENTORY_TTL_MS, accept: isCurrent, force });
    return confirmedSnapshot(catalog);
  };
  return {
    peek, snapshot,
    version: (options?: CachePeekOptions) => cache.inspect<Inventory, NonNullable<Inventory['version']>>(
      SNAPSHOT_KEY, catalog => isCompleteCatalog(catalog) ? (catalog.version ?? null) : null, isCurrent, options),
    joinPending: () => cache.joinPending<Inventory>(SNAPSHOT_KEY)?.then(confirmedSnapshot) ?? null,
    async rows(filters: InventoryFilters = {}, options?: { force?: boolean }) {
      const partial = cache.inspect<Inventory, boolean>(SNAPSHOT_KEY, catalog => !isCompleteCatalog(catalog), isCurrent);
      const catalog = partial ? null : await snapshot(options);
      if (catalog) return selectInventory(catalog, filters);
      const params = { ...filters, photos: 'all' };
      return cache.read(`inventory:section:${JSON.stringify(params)}`, () => readInventory(params),
        { accept: isCurrent, force: options?.force });
    },
    invalidate() {
      cache.invalidate(SNAPSHOT_KEY);
      cache.invalidate('inventory:section:');
      cache.invalidate('inventory:owner-assignment');
    },
  };
}

export function selectInventory(catalog: Inventory, filters: InventoryFilters): Inventory {
  const data = catalog.data.filter(car => filters.trash === 'only' ? Boolean(car.deleted_at)
    : filters.sold === 'only' ? !car.deleted_at && isSoldVehicle(car) : isPublishedVehicle(car));
  return selectCatalog({ ...catalog, data, total: data.length }, filters, { admin: true });
}

const queries = createAdminInventoryQueries({
  cache: adminReadCache, readInventory: loadInventory, getKnownVersion: getStoredCatalogVersion,
});
export const getCachedAdminInventory = queries.peek;
export const getCachedAdminInventoryVersion = queries.version;
export const fetchAdminInventorySnapshot = queries.snapshot;
export const joinPendingAdminInventory = queries.joinPending;
export const fetchAdminAutosRows = queries.rows;
export const clearAdminCatalogCache = queries.invalidate;

/** La ficha requiere fotos completas, historial, propietario y revisión. */
export function getCachedAdminAuto(id: VehicleId, options?: CachePeekOptions): AdminVehicleRow | null {
  return findInventoryAuto(getCachedAdminInventory(options), id);
}

export async function refreshRetainedAdminAuto(id: VehicleId): Promise<AdminVehicleRow | null> {
  if (!getCachedAdminAuto(id, { allowStale: true })) return null;
  return findInventoryAuto(await fetchAdminInventorySnapshot(), id);
}

export function findInventoryAuto(catalog: Inventory | null, id: VehicleId): AdminVehicleRow | null {
  const row = catalog?.data.find(car => String(car.id) === String(id));
  if (!catalog || !isAdminVehicleDetail(row) || !Array.isArray(row.fotos) || row.revision == null) return null;
  return { ...row, version: catalog.version };
}

export function getCachedAdminCatalog(filters: InventoryFilters = {}, options?: CachePeekOptions): Inventory | null {
  const catalog = getCachedAdminInventory(options);
  return catalog ? selectInventory(catalog, filters) : null;
}

export async function prefetchAdminInventory() {
  if (!getAdminSession()) return;
  await Promise.allSettled([fetchAdminInventorySnapshot()]);
}

async function loadInventory(params: InventoryParams): Promise<Inventory> {
  const result = await api.get<unknown>('/api/autos', params);
  if (!isAdminCatalogPage(result)) throw new Error('Respuesta inválida del inventario.');
  return result;
}
