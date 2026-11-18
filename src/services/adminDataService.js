import { api } from '../lib/apiClient.js';
import { getAdminSession } from '../lib/adminAuth.js';
import { isCatalogVersionBehind } from '../lib/catalogRevision.js';
import { getCachedAdminAuto } from './catalogService.js';
import { getCachedAdminData, readAdminData, invalidateAdminData, setCachedAdminData } from './adminDataCache.js';

export const getCachedAdminOverview = () => getCachedAdminData('inventory:overview');
export const fetchAdminOverview = (options = {}) => readAdminData('inventory:overview',
  () => api.get('/api/config', { scope: 'admin', view: 'overview' }), options);

export const getCachedAdminConfig = () => getCachedAdminData('config');
export const fetchAdminConfig = (options = {}) => readAdminData('config',
  () => api.get('/api/config', { scope: 'admin' }), options);
export const invalidateAdminConfig = () => invalidateAdminData('config');
export function updateCachedAdminConfig(clave, valor) {
  const previous = getCachedAdminConfig();
  if (previous) setCachedAdminData('config', { ...previous, [clave]: valor });
  else invalidateAdminConfig();
}

export function getCachedAdminDetail(id, revision = null) {
  const key = `detail:${id}`;
  const detail = getCachedAdminData(key);
  const catalog = getCachedAdminAuto(id);
  const cached = !detail || (catalog && isCatalogVersionBehind(detail.revision, catalog.revision)) ? catalog : detail;
  if (cached && revision != null && isCatalogVersionBehind(cached.revision, revision)) {
    invalidateAdminData(key);
    return null;
  }
  return cached;
}
export const fetchAdminDetail = id => {
  if (!getAdminSession()?.token) return Promise.reject(Object.assign(new Error('No autorizado'), { status: 401 }));
  const cached = getCachedAdminDetail(id);
  if (cached) return Promise.resolve(cached);
  return readAdminData(`detail:${id}`, () => api.get(`/api/autos/${id}`, {}, { admin: true }));
};

export const getCachedAdminAnalytics = () => getCachedAdminData('analytics:summary');
export const fetchAdminAnalytics = () => readAdminData('analytics:summary',
  () => api.get('/api/config', { scope: 'admin', view: 'analytics' }), { ttlMs: 120_000 });

export const fetchAdminAnalyticsDay = (date, end = date) => readAdminData(`analytics:day:${date}:${end}`,
  () => api.get('/api/config', { scope: 'admin', view: 'analytics-day', date,
    ...(end !== date ? { end } : {}) }), { ttlMs: 120_000 });
