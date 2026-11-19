import { getAdminSession } from '../lib/adminAuth.js';
import { api } from '../lib/apiClient.js';
import { getStoredCatalogVersion } from '../lib/catalogCache.js';
import { isCatalogPage } from '../lib/catalogPayload.js';
import { isCompleteCatalog, selectCatalog } from '../lib/catalogQuery.js';
import { isCatalogVersionBehind } from '../lib/catalogRevision.js';
import { getCachedAdminData, invalidateAdminData, readAdminData } from './adminDataCache.js';
import type { AdminVehicleRow, CatalogPage, InventoryFilters, VehicleId } from '../types/catalog.js';

type Inventory = CatalogPage<AdminVehicleRow>;
const SNAPSHOT_KEY = 'inventory:snapshot';
const INVENTORY_TTL_MS = 300_000;

export function clearAdminCatalogCache() {
  invalidateAdminData(SNAPSHOT_KEY);
  invalidateAdminData('inventory:section:');
  invalidateAdminData('inventory:owner-assignment');
}

function isCurrentInventory(catalog: Inventory) {
  return isCompleteCatalog(catalog) && !isCatalogVersionBehind(catalog.version, getStoredCatalogVersion());
}

function selectInventory(catalog: Inventory, filters: InventoryFilters): Inventory {
  const data = catalog.data.filter(car => filters.trash === 'only' ? Boolean(car.deleted_at)
    : !car.deleted_at && (filters.sold === 'only'
      ? Boolean(car.sold_at) || car.estado === 'Vendido'
      : !car.sold_at && car.estado !== 'Vendido'));
  return selectCatalog({ ...catalog, data, total: data.length }, filters, { admin: true });
}

export function getCachedAdminInventory(): Inventory | null {
  return getCachedAdminData(SNAPSHOT_KEY, isCurrentInventory);
}

/** La ficha requiere fotos completas, historial, propietario y revisión. */
export function getCachedAdminAuto(id: VehicleId): AdminVehicleRow | null {
  const catalog = getCachedAdminInventory();
  const row = catalog?.data.find(car => String(car.id) === String(id));
  if (!catalog || !row || row.revision == null || !Object.hasOwn(row, 'fotos_historial') ||
      !Object.hasOwn(row, 'propietario') || !Array.isArray(row.fotos) ||
      row.fotos.length < Number(row.fotos_total ?? 0)) return null;
  return { ...row, version: catalog.version };
}

export function getCachedAdminCatalog(filters: InventoryFilters = {}): Inventory | null {
  const catalog = getCachedAdminInventory();
  return catalog ? selectInventory(catalog, filters) : null;
}

export async function prefetchAdminInventory() {
  if (!getAdminSession()) return;
  await Promise.allSettled([fetchAdminAutosRows()]);
}

async function loadInventory(params: InventoryFilters & { inventory?: 'all' }): Promise<Inventory> {
  const result = await api.get<unknown>('/api/autos', params);
  if (!isCatalogPage(result)) throw new Error('Respuesta inválida del inventario.');
  return result;
}

export async function fetchAdminInventorySnapshot(): Promise<Inventory | null> {
  const catalog = await readAdminData(SNAPSHOT_KEY,
    () => loadInventory({ sortBy: 'price_desc', pageSize: 100, photos: 'all', inventory: 'all' }),
    { ttlMs: INVENTORY_TTL_MS, accept: isCurrentInventory });
  return isCurrentInventory(catalog) ? catalog : null;
}

/** Una lectura por vigencia y sesión para el resumen y las tres secciones. */
export async function fetchAdminAutosRows(filters: InventoryFilters = {}): Promise<Inventory> {
  const catalog = await fetchAdminInventorySnapshot();
  if (catalog) return selectInventory(catalog, filters);
  const params = { ...filters, photos: 'all' };
  return readAdminData(`inventory:section:${JSON.stringify(params)}`, () => loadInventory(params), { accept: () => false });
}
