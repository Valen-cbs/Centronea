/** @vitest-environment happy-dom */
import { requireTestValue } from '../helpers/requireTestValue.js';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import type { CatalogVersionChange } from '../../src/types/catalog.js';
import { api } from '../../src/lib/apiClient.js';
import { saveCatalogSnapshot, readCatalogSnapshot, saveCatalogVersion, getStoredCatalogVersion, retainCatalogPricing,
  saveCachedDetail, clearAutoDetailCache, getCachedDetail, CATALOG_CHANGED_EVENT } from '../../src/lib/catalogCache.js';
import { clearCatalogQueryCache, fetchAutosRows, getCachedCatalogQuery, fetchAndCachePhotos,
  getCachedPhotos, clearPhotosCache } from '../../src/services/catalogService.js';
import { invalidateCatalogCaches } from '../../src/services/catalogInvalidation.js';

const cars = [
  { id: 'one', marca: 'Toyota', precio: 20000, revision: '100', fotos: ['cover', 'interior'] },
  { id: 'two', marca: 'Ford', precio: 10000, revision: '100', fotos: ['other'] },
];
const snapshot = { data: cars, total: 2, version: '100', exchangeRate: 1200 };
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); clearCatalogQueryCache(); clearPhotosCache(); clearAutoDetailCache(); });
afterEach(() => vi.restoreAllMocks());

it('stores a single public copy and recovers an update from the session fallback', () => {
  const key = 'centronea_default_catalog_cache_v3';
  sessionStorage.setItem(key, JSON.stringify({ ...snapshot, timestamp: Date.now() }));
  saveCatalogSnapshot(cars, 2, '100', 1200);
  expect(localStorage.getItem(key)).not.toBeNull();
  expect(sessionStorage.getItem(key)).toBeNull();

  const primary = localStorage;
  const blocked = vi.spyOn(window, 'localStorage', 'get').mockReturnValue({
    length: primary.length,
    getItem: primary.getItem.bind(primary),
    key: primary.key.bind(primary),
    clear: primary.clear.bind(primary),
    removeItem: primary.removeItem.bind(primary),
    setItem: () => { throw new DOMException('Full', 'QuotaExceededError'); },
  });
  retainCatalogPricing('200', 1600);
  expect(readCatalogSnapshot()?.exchangeRate).toBe(1600);
  expect(sessionStorage.getItem(key)).not.toBeNull();
  blocked.mockRestore();

  saveCatalogSnapshot(cars, 2, '200', 1600);
  expect(readCatalogSnapshot()?.version).toBe('200');
  expect(sessionStorage.getItem(key)).toBeNull();
});

it('caps persisted detail entries even when the previous visits were in another page load', () => {
  const now = Date.now();
  for (let id = 0; id < 100; id++) {
    sessionStorage.setItem(`centronea_auto_detail_${id}`, JSON.stringify({ timestamp: now - 500 + id, row: { id } }));
  }
  saveCachedDetail(100, { id: 100 });
  expect(Object.keys(sessionStorage).filter(key => key.startsWith('centronea_auto_detail_'))).toHaveLength(100);
  expect(sessionStorage.getItem('centronea_auto_detail_0')).toBeNull();
  expect(getCachedDetail(100)?.id).toBe(100);
});

it('filters and paginates the persisted catalog immediately while one shared refresh is pending', async () => {
  saveCatalogSnapshot(cars, 2, '100', 1200);
  const { promise, resolve } = Promise.withResolvers<typeof snapshot>();
  const get = vi.spyOn(api, 'get').mockReturnValue(promise);
  const events: CatalogVersionChange[] = [];
  const listener = (event: Event) => {
    if (event instanceof CustomEvent) events.push(event.detail);
  };
  window.addEventListener(CATALOG_CHANGED_EVENT, listener);
  try {
    expect(requireTestValue((await fetchAutosRows({ query: 'Toyota' })), "(await fetchAutosRows({ query: 'Toyota' }))").data.map(car => car.id)).toEqual(['one']);
    expect(requireTestValue((await fetchAutosRows({ page: 2, pageSize: 1 })), "(await fetchAutosRows({ page: 2, pageSize: 1 }))").data.map(car => car.id)).toEqual(['two']);
    expect(requireTestValue((await fetchAutosRows({ sortBy: 'price_asc' })), "(await fetchAutosRows({ sortBy: 'price_asc' }))").data[0].id).toBe('two');
    expect(get).toHaveBeenCalledExactlyOnceWith('/api/autos', {});
    resolve({ ...snapshot, data: cars.slice(1), total: 1, version: '200' });
    await vi.waitFor(() => expect(getCachedCatalogQuery()?.version).toBe('200'));
    await vi.waitFor(() => expect(events).toContainEqual({ version: '200', refreshed: true }));
    expect(requireTestValue(readCatalogSnapshot(), "readCatalogSnapshot()").version).toBe('200');
    expect(getStoredCatalogVersion()).toBe('200');
  } finally { window.removeEventListener(CATALOG_CHANGED_EVENT, listener); }
});

it('keeps offline filters usable and does not retry a failed refresh on every control', async () => {
  saveCatalogSnapshot(cars, 2, '100', 1200);
  const get = vi.spyOn(api, 'get').mockRejectedValue(new Error('offline'));
  expect(requireTestValue((await fetchAutosRows({ query: 'Ford' })), "(await fetchAutosRows({ query: 'Ford' }))").total).toBe(1);
  await Promise.resolve(); await Promise.resolve();
  expect(requireTestValue((await fetchAutosRows({ page: 2, pageSize: 1 })), "(await fetchAutosRows({ page: 2, pageSize: 1 }))").data[0].id).toBe('two');
  expect(requireTestValue((await fetchAutosRows({ query: 'Toyota' })), "(await fetchAutosRows({ query: 'Toyota' }))").data[0].id).toBe('one');
  expect(get).toHaveBeenCalledOnce();
  expect(requireTestValue(readCatalogSnapshot(), "readCatalogSnapshot()").data).toEqual(cars);
});

it('never resurrects a persisted snapshot invalidated by a newer committed version', async () => {
  saveCatalogSnapshot(cars, 2, '100', 1200);
  saveCatalogVersion('200', { notify: false });
  const get = vi.spyOn(api, 'get').mockRejectedValue(new Error('offline'));
  await expect(fetchAutosRows({ query: 'Ford' })).rejects.toThrow('offline');
  expect(get).toHaveBeenCalledOnce();
});

it('preserves a newer persisted catalog when the CDN refresh returns an older version', async () => {
  saveCatalogSnapshot(cars, 2, '200', 1200);
  vi.spyOn(api, 'get').mockResolvedValue(snapshot);
  const listener = vi.fn();
  window.addEventListener(CATALOG_CHANGED_EVENT, listener);
  try {
    expect(requireTestValue((await fetchAutosRows({ query: 'Ford' })), "(await fetchAutosRows({ query: 'Ford' }))").version).toBe('200');
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(requireTestValue(readCatalogSnapshot(), "readCatalogSnapshot()").version).toBe('200');
    expect(getCachedCatalogQuery()).toBeNull();
    expect(listener).not.toHaveBeenCalled();
    expect(requireTestValue((await fetchAutosRows({ page: 2, pageSize: 1 })), "(await fetchAutosRows({ page: 2, pageSize: 1 }))").version).toBe('200');
  } finally { window.removeEventListener(CATALOG_CHANGED_EVENT, listener); }
});

it('shows a committed edit from storage while one canonical refresh reconciles the full catalog', async () => {
  saveCatalogSnapshot(cars, 2, '100', 1200);
  const updated = { ...cars[0], marca: 'Honda', revision: '101' };
  invalidateCatalogCaches('101', { vehicleId: updated.id, edit: { entry: updated } });
  const refresh = Promise.withResolvers<typeof snapshot>();
  const get = vi.spyOn(api, 'get').mockResolvedValueOnce(snapshot).mockReturnValueOnce(refresh.promise);
  expect(readCatalogSnapshot()).toBeNull();
  expect(await fetchAutosRows({ query: 'Honda' })).toMatchObject({ data: [updated], version: '100' });
  await vi.waitFor(() => expect(get).toHaveBeenCalledTimes(1));
  await Promise.resolve();
  expect((await fetchAutosRows({ query: 'Ford' }))?.data).toEqual([cars[1]]);
  expect(get).toHaveBeenCalledExactlyOnceWith('/api/autos', {});
  await fetchAutosRows({}, { force: true });
  refresh.resolve({ ...snapshot, version: '101', data: [updated, cars[1]] });
  await vi.waitFor(() => expect(readCatalogSnapshot()?.version).toBe('101'));
  expect(readCatalogSnapshot()).not.toHaveProperty('retainedAfterEdit');
  expect(get.mock.calls).toEqual([['/api/autos', {}], ['/api/autos', {}]]);
});

it('preserves a complete snapshot when a legacy response returns a partial page of the same revision', async () => {
  saveCatalogSnapshot(cars, 2, '100', 1200);
  const get = vi.spyOn(api, 'get').mockResolvedValue({ ...snapshot, data: cars.slice(0, 1) });
  await fetchAutosRows();
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(readCatalogSnapshot()?.data).toEqual(cars);
  expect((await fetchAutosRows({ query: 'Ford' }))?.data.map(car => car.id)).toEqual(['two']);
  expect(get).toHaveBeenCalledExactlyOnceWith('/api/autos', {});
});

it('chooses the newest complete browser copy, even when it was only saved in session storage', () => {
  saveCatalogSnapshot(cars, 2, '100');
  const key = 'centronea_default_catalog_cache_v3';
  sessionStorage.setItem(key, JSON.stringify({ ...snapshot, version: '101', timestamp: Date.now() }));
  expect(readCatalogSnapshot()?.version).toBe('101');
  sessionStorage.setItem(key, JSON.stringify({ ...snapshot, data: cars.slice(0, 1), version: '102', timestamp: Date.now() }));
  expect(readCatalogSnapshot()?.version).toBe('100');
});

it('uses a full public detail as the photo cache and still rejects a different revision', async () => {
  saveCachedDetail('one', cars[0]);
  const get = vi.spyOn(api, 'get').mockResolvedValue({ fotos: ['new'], revision: '200' });
  expect(await fetchAndCachePhotos('one', '100')).toEqual(cars[0].fotos);
  expect(get).not.toHaveBeenCalled();
  expect(await fetchAndCachePhotos('one', '200')).toEqual(['new']);
  expect(get).toHaveBeenCalledOnce();
});

it('filters from retained stock with the confirmed rate while the CDN is stale', async () => {
  saveCatalogSnapshot(cars, 2, '100', 1200);
  retainCatalogPricing('200', 1600);
  invalidateCatalogCaches('200', { pricingOnly: true });
  const get = vi.spyOn(api, 'get').mockResolvedValue(snapshot);
  const result = await fetchAutosRows({ currency: 'ARS', minPrice: 15_000_000 });
  expect(result).toMatchObject({ data: cars, exchangeRate: 1600, version: '100' });
  expect(get).toHaveBeenCalledExactlyOnceWith('/api/autos', {});
  expect(readCatalogSnapshot(undefined, { allowStale: true })).toMatchObject({
    version: '100', pricingVersion: '200', exchangeRate: 1600,
  });
});

it('keeps media across rate changes but discards it after vehicle mutations', async () => {
  saveCatalogSnapshot(cars, 2, '100', 1200);
  saveCachedDetail('one', cars[0]);
  invalidateCatalogCaches('200', { pricingOnly: true });
  expect(readCatalogSnapshot()).toBeNull();
  expect(getCachedDetail('one')).toEqual(cars[0]);
  expect(getCachedPhotos('one', '100')).toEqual(cars[0].fotos);
  invalidateCatalogCaches('300');
  expect(getCachedDetail('one')).toBeNull();
  expect(getCachedPhotos('one', '100')).toBeNull();
});
