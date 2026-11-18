import { getAdminSession } from '../lib/adminAuth.js';
import { api } from '../lib/apiClient.js';
import { getStoredCatalogVersion } from '../lib/catalogCache.js';
import { isCatalogPage } from '../lib/catalogPayload.js';
import { isCompleteCatalog, selectCatalog } from '../lib/catalogQuery.js';
import { isCatalogVersionBehind } from '../lib/catalogRevision.js';
import type { AdminVehicleRow, CatalogPage, InventoryFilters, VehicleId } from '../types/catalog.js';

type Inventory = CatalogPage<AdminVehicleRow>;
interface InventoryEntry {
  promise: Promise<Inventory>;
  timestamp: number;
  catalog: Inventory | null;
}

const INVENTORY_TTL_MS = 300_000;
let inventory: InventoryEntry | null = null;
let generation = 0;
let session: string | null = null;

export function clearAdminCatalogCache() {
  generation++;
  inventory = null;
}

function currentSession(): string | null {
  const token = getAdminSession()?.token ?? null;
  if (session !== token) {
    clearAdminCatalogCache();
    session = token;
  }
  return token;
}

function ensureSession(token: string | null) {
  if (currentSession() !== token) throw new Error('La sesión administrativa cambió.');
}

if (typeof window !== 'undefined') {
  window.addEventListener('centronea_admin_auth', clearAdminCatalogCache);
  window.addEventListener('storage', event => {
    if (event.key === 'centronea_admin_inventory_change') clearAdminCatalogCache();
  });
}

function selectInventory(catalog: Inventory, filters: InventoryFilters): Inventory {
  const data = catalog.data.filter(car => filters.trash === 'only' ? Boolean(car.deleted_at)
    : !car.deleted_at && (filters.sold === 'only'
      ? Boolean(car.sold_at) || car.estado === 'Vendido'
      : !car.sold_at && car.estado !== 'Vendido'));
  return selectCatalog({ ...catalog, data, total: data.length }, filters, { admin: true });
}

function getCurrentInventory(): Inventory | null {
  if (!currentSession() || !inventory?.catalog ||
      Date.now() - inventory.timestamp >= INVENTORY_TTL_MS ||
      isCatalogVersionBehind(inventory.catalog.version, getStoredCatalogVersion())) return null;
  return inventory.catalog;
}

/** La ficha requiere fotos completas, historial, propietario y revisión. */
export function getCachedAdminAuto(id: VehicleId): AdminVehicleRow | null {
  const catalog = getCurrentInventory();
  const row = catalog?.data.find(car => String(car.id) === String(id));
  if (!catalog || !row || row.revision == null || !Object.hasOwn(row, 'fotos_historial') ||
      !Object.hasOwn(row, 'propietario') || !Array.isArray(row.fotos) ||
      row.fotos.length < Number(row.fotos_total ?? 0)) return null;
  return { ...row, version: catalog.version };
}

export function getCachedAdminCatalog(filters: InventoryFilters = {}): Inventory | null {
  const catalog = getCurrentInventory();
  return catalog ? selectInventory(catalog, filters) : null;
}

export async function prefetchAdminInventory() {
  if (!currentSession()) return;
  await Promise.allSettled([fetchAdminAutosRows()]);
}

async function loadInventory(params: InventoryFilters & { inventory?: 'all' }): Promise<Inventory> {
  const result = await api.get<unknown>('/api/autos', params);
  if (!isCatalogPage(result)) throw new Error('Respuesta inválida del inventario.');
  return result;
}

async function fetchAdminSection(filters: InventoryFilters, token: string | null, startedIn: number): Promise<Inventory> {
  const page = await loadInventory({ ...filters, photos: 'all' });
  ensureSession(token);
  return startedIn === generation ? page : fetchAdminAutosRows(filters);
}

/** Una lectura por vigencia y sesión para el resumen y las tres secciones. */
export async function fetchAdminAutosRows(filters: InventoryFilters = {}): Promise<Inventory> {
  const token = currentSession();
  const cached = token ? inventory : null;
  if (cached && Date.now() - cached.timestamp < INVENTORY_TTL_MS) {
    const startedIn = generation;
    const catalog = await cached.promise;
    ensureSession(token);
    if (startedIn !== generation) return fetchAdminAutosRows(filters);
    if (!isCatalogVersionBehind(catalog.version, getStoredCatalogVersion())) {
      return isCompleteCatalog(catalog)
        ? selectInventory(catalog, filters) : fetchAdminSection(filters, token, startedIn);
    }
    if (inventory === cached) inventory = null;
  }
  const startedIn = generation;
  const promise = loadInventory({ sortBy: 'price_desc', pageSize: 100, photos: 'all', inventory: 'all' });
  const entry: InventoryEntry = { promise, timestamp: Date.now(), catalog: null };
  if (token) inventory = entry;
  try {
    const catalog = await promise;
    ensureSession(token);
    if (startedIn !== generation) return fetchAdminAutosRows(filters);
    if (!isCompleteCatalog(catalog)) {
      if (inventory === entry) inventory = null;
      return fetchAdminSection(filters, token, startedIn);
    }
    entry.catalog = catalog;
    entry.timestamp = Date.now();
    return selectInventory(catalog, filters);
  } catch (error) {
    if (inventory === entry) inventory = null;
    throw error;
  }
}
