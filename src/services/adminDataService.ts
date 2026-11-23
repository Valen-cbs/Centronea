import { api } from '../lib/apiClient.js';
import { getAdminSession } from '../lib/adminAuth.js';
import { isCatalogVersionBehind } from '../lib/catalogRevision.js';
import { isCompleteCatalog } from '../lib/catalogQuery.js';
import { isAdminVehicleDetail } from '../lib/catalogPayload.js';
import { fetchAdminInventorySnapshot, findInventoryAuto, getCachedAdminInventory, refreshRetainedAdminAuto } from './adminInventory.js';
import { CAR_OWNERS } from '../../shared/carOwners.js';
import { isSoldVehicle } from '../../shared/vehiclePublication.js';
import { getCachedAdminData, readAdminData, invalidateAdminData, setCachedAdminData } from './adminDataCache.js';
import type { AdminReadOptions } from './adminDataCache.js';
import type { CachePeekOptions } from '../lib/readCache.js';
import type { AdminVehicleRow, CatalogPage, VehicleId, VehicleRevision } from '../types/catalog.js';
import type { AdminAnalytics, AdminAnalyticsDay } from '../../shared/adminAnalytics.js';

export interface InventoryOverview {
  total: number;
  published: number;
  sold: number;
  trash: number;
  owners?: Record<string, number>;
}

export interface InventoryOverviewReader {
  peek(): InventoryOverview | null;
  read(): Promise<InventoryOverview>;
  invalidate(): void;
}

type AdminConfig = Record<string, string | undefined>;

export const getCachedAdminOverview = () => getCachedAdminData<InventoryOverview>('inventory:overview');
export const fetchAdminOverview = (options: AdminReadOptions = {}) => readAdminData('inventory:overview',
  () => api.get<InventoryOverview>('/api/config', { scope: 'admin', view: 'overview' }), options);

function summarizeAdminInventory(inventory: CatalogPage<AdminVehicleRow> | null): InventoryOverview | null {
  if (!isCompleteCatalog(inventory) || inventory.data.some(row => row.propietario === undefined)) return null;
  const owners: Record<string, number> = Object.fromEntries([...CAR_OWNERS, 'Sin asignar'].map(owner => [owner, 0]));
  const counts = { total: inventory.total, published: 0, sold: 0, trash: 0, owners };
  for (const row of inventory.data) {
    if (row.deleted_at) counts.trash++;
    else if (isSoldVehicle(row)) counts.sold++;
    else counts.published++;
    const owner = row.propietario ?? 'Sin asignar';
    if (Object.hasOwn(owners, owner)) owners[owner]++;
  }
  return counts;
}

export const overviewEndpoint: InventoryOverviewReader = {
  peek: getCachedAdminOverview,
  read: fetchAdminOverview,
  invalidate: () => invalidateAdminData('inventory:overview'),
};

/** El panel puede proyectar su resumen del mismo inventario que usan las listas. */
export const inventoryOverview: InventoryOverviewReader = {
  peek: () => summarizeAdminInventory(getCachedAdminInventory({ allowStale: true })) ?? overviewEndpoint.peek(),
  async read() {
    const snapshot = getAdminSession() ? await fetchAdminInventorySnapshot() : null;
    return summarizeAdminInventory(snapshot) ?? overviewEndpoint.read();
  },
  invalidate: overviewEndpoint.invalidate,
};

export const getCachedAdminConfig = () => getCachedAdminData<AdminConfig>('config');
export const fetchAdminConfig = (options: AdminReadOptions = {}) => readAdminData('config',
  () => api.get<AdminConfig>('/api/config', { scope: 'admin' }), options);
export const invalidateAdminConfig = () => invalidateAdminData('config');
export function updateCachedAdminConfig(clave: string, valor: string) {
  const previous = getCachedAdminConfig();
  if (previous) setCachedAdminData('config', { ...previous, [clave]: valor });
  else invalidateAdminConfig();
}

export function getCachedAdminDetail(id: VehicleId | undefined, revision: VehicleRevision | null = null, options?: CachePeekOptions): AdminVehicleRow | null {
  const key = `detail:${id}`;
  if (id == null) return null;
  const detail = getCachedAdminData<AdminVehicleRow>(key, isAdminVehicleDetail, options);
  const inventory = getCachedAdminInventory(options);
  if (detail && detail.version != null && inventory?.version != null &&
      isCatalogVersionBehind(detail.version, inventory.version) &&
      !inventory.data.some(row => String(row.id) === String(id))) {
    invalidateAdminData(key);
    return null;
  }
  const catalog = findInventoryAuto(inventory, id);
  const cached = !detail || (catalog && isCatalogVersionBehind(detail.revision, catalog.revision)) ? catalog : detail;
  if (cached && revision != null && isCatalogVersionBehind(cached.revision, revision)) {
    invalidateAdminData(key);
    return null;
  }
  return cached;
}
export const fetchAdminDetail = async (id: VehicleId | undefined, { force = false } = {}): Promise<AdminVehicleRow> => {
  if (!getAdminSession()?.token) throw Object.assign(new Error('No autorizado'), { status: 401 });
  const cached = getCachedAdminDetail(id);
  if (cached && !force) return cached;
  if (!force && id != null) {
    const refreshed = await refreshRetainedAdminAuto(id);
    if (refreshed) return refreshed;
  }
  return readAdminData(`detail:${id}`, async () => {
    const row = await api.get<unknown>(`/api/autos/${id}`, {}, { admin: true });
    if (!isAdminVehicleDetail(row) || String(row.id) !== String(id)) {
      throw new Error('La respuesta no contiene la ficha administrativa completa.');
    }
    return row;
  }, { force });
};

export const getCachedAdminAnalytics = () => getCachedAdminData<AdminAnalytics>('analytics:summary');
export const fetchAdminAnalytics = () => readAdminData('analytics:summary',
  () => api.get<AdminAnalytics>('/api/config', { scope: 'admin', view: 'analytics' }), {
    ttlMs: 120_000,
    accept: report => report.google?.status !== 'unavailable' && report.vercel?.status !== 'unavailable',
  });

export const fetchAdminAnalyticsDay = (date: string, end = date) => readAdminData(`analytics:day:${date}:${end}`,
  () => api.get<AdminAnalyticsDay>('/api/config', { scope: 'admin', view: 'analytics-day', date,
    ...(end !== date ? { end } : {}) }), { ttlMs: 120_000 });
