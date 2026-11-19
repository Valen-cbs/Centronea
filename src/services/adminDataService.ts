import { api } from '../lib/apiClient.js';
import { getAdminSession } from '../lib/adminAuth.js';
import { isCatalogVersionBehind } from '../lib/catalogRevision.js';
import { getCachedAdminAuto } from './catalogService.js';
import { getCachedAdminData, readAdminData, invalidateAdminData, setCachedAdminData } from './adminDataCache.js';
import type { AdminReadOptions } from './adminDataCache.js';
import type { AdminVehicleRow, VehicleId, VehicleRevision } from '../types/catalog.js';
import type { AdminAnalytics, AdminAnalyticsDay } from '../../shared/adminAnalytics.js';

interface InventoryOverview {
  total: number;
  published: number;
  sold: number;
  trash: number;
  owners?: Record<string, number>;
}

type AdminConfig = Record<string, string | undefined>;

export const getCachedAdminOverview = () => getCachedAdminData<InventoryOverview>('inventory:overview');
export const fetchAdminOverview = (options: AdminReadOptions = {}) => readAdminData('inventory:overview',
  () => api.get<InventoryOverview>('/api/config', { scope: 'admin', view: 'overview' }), options);

export const getCachedAdminConfig = () => getCachedAdminData<AdminConfig>('config');
export const fetchAdminConfig = (options: AdminReadOptions = {}) => readAdminData('config',
  () => api.get<AdminConfig>('/api/config', { scope: 'admin' }), options);
export const invalidateAdminConfig = () => invalidateAdminData('config');
export function updateCachedAdminConfig(clave: string, valor: string) {
  const previous = getCachedAdminConfig();
  if (previous) setCachedAdminData('config', { ...previous, [clave]: valor });
  else invalidateAdminConfig();
}

export function getCachedAdminDetail(id: VehicleId | undefined, revision: VehicleRevision | null = null): AdminVehicleRow | null {
  const key = `detail:${id}`;
  const detail = getCachedAdminData<AdminVehicleRow>(key);
  const catalog = id == null ? null : getCachedAdminAuto(id);
  const cached = !detail || (catalog && isCatalogVersionBehind(detail.revision, catalog.revision)) ? catalog : detail;
  if (cached && revision != null && isCatalogVersionBehind(cached.revision, revision)) {
    invalidateAdminData(key);
    return null;
  }
  return cached;
}
export const fetchAdminDetail = (id: VehicleId | undefined): Promise<AdminVehicleRow> => {
  if (!getAdminSession()?.token) return Promise.reject(Object.assign(new Error('No autorizado'), { status: 401 }));
  const cached = getCachedAdminDetail(id);
  if (cached) return Promise.resolve(cached);
  return readAdminData(`detail:${id}`, () => api.get<AdminVehicleRow>(`/api/autos/${id}`, {}, { admin: true }));
};

export const getCachedAdminAnalytics = () => getCachedAdminData<AdminAnalytics>('analytics:summary');
export const fetchAdminAnalytics = () => readAdminData('analytics:summary',
  () => api.get<AdminAnalytics>('/api/config', { scope: 'admin', view: 'analytics' }), { ttlMs: 120_000 });

export const fetchAdminAnalyticsDay = (date: string, end = date) => readAdminData(`analytics:day:${date}:${end}`,
  () => api.get<AdminAnalyticsDay>('/api/config', { scope: 'admin', view: 'analytics-day', date,
    ...(end !== date ? { end } : {}) }), { ttlMs: 120_000 });
