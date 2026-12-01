/** @vitest-environment happy-dom */
import { beforeEach, afterEach, assert, expect, it, vi } from 'vitest';
import { api } from '../../src/lib/apiClient.js';
import { invalidateAdminData, readAdminData, getCachedAdminData, setCachedAdminData } from '../../src/services/adminDataCache.js';
import { fetchAdminOverview, fetchAdminConfig, fetchAdminDetail, fetchAdminAnalytics,
  fetchAdminAnalyticsDay, getCachedAdminDetail, updateCachedAdminConfig } from '../../src/services/adminDataService.js';
import { fetchAdminAutosRows } from '../../src/services/adminInventory.js';

const session = (token: string) => sessionStorage.setItem('centronea_admin_session', JSON.stringify({ token }));
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); invalidateAdminData(); session('first'); });
afterEach(() => vi.restoreAllMocks());

it('rejects a public projection as private detail and drops old details absent from a newer full inventory', async () => {
  const row = { id: 'one', revision: '100', version: '100', fotos: [] };
  const privateRow = { ...row, fotos_historial: {}, propietario: null };
  const get = vi.spyOn(api, 'get').mockResolvedValueOnce(row).mockResolvedValueOnce(privateRow);
  await expect(fetchAdminDetail('one')).rejects.toThrow('ficha administrativa completa');
  expect(getCachedAdminDetail('one')).toBeNull();
  await expect(fetchAdminDetail('one')).resolves.toEqual(privateRow);
  expect(getCachedAdminDetail('one')).toEqual(privateRow);

  setCachedAdminData('inventory:snapshot', { data: [], total: 0, version: '101' });
  expect(getCachedAdminDetail('one')).toBeNull();
  expect(getCachedAdminData('detail:one')).toBeNull();
  expect(get).toHaveBeenCalledTimes(2);
});

it('rejects malformed administrative reads before they can enter the cache', async () => {
  const malformed = { id: 'one', marca: 42, fotos: [5], fotos_historial: {}, propietario: 'desconocido' };
  const valid = { id: 'one', marca: 'Ford', fotos: [], fotos_historial: {}, propietario: null };
  const get = vi.spyOn(api, 'get')
    .mockResolvedValueOnce(malformed)
    .mockResolvedValueOnce(valid)
    .mockResolvedValueOnce({ data: [{ ...valid, propietario: 'desconocido' }], total: 1 })
    .mockResolvedValueOnce({ data: [valid], total: 1 });

  await expect(fetchAdminDetail('one')).rejects.toThrow('ficha administrativa completa');
  expect(getCachedAdminDetail('one')).toBeNull();
  await expect(fetchAdminDetail('one')).resolves.toEqual(valid);
  await expect(fetchAdminAutosRows()).rejects.toThrow('Respuesta inválida del inventario');
  await expect(fetchAdminAutosRows()).resolves.toMatchObject({ data: [valid] });
  expect(get).toHaveBeenCalledTimes(4);
});

it('reads the 100-row probe just once while a private inventory is partial and caches its sections', async () => {
  const data = Array.from({ length: 100 }, (_, index) => ({ id: index + 1 }));
  const section = { data: data.slice(0, 1), total: 1, version: '5' };
  const get = vi.spyOn(api, 'get').mockResolvedValueOnce({ data, total: 101, version: '5' }).mockResolvedValue(section);
  await expect(fetchAdminAutosRows()).resolves.toEqual(section);
  await expect(fetchAdminAutosRows({ sold: 'only' })).resolves.toEqual(section);
  await expect(fetchAdminAutosRows()).resolves.toEqual(section);
  expect(get.mock.calls).toEqual([
    ['/api/autos', { sortBy: 'price_desc', pageSize: 100, photos: 'all', inventory: 'all' }],
    ['/api/autos', { photos: 'all' }],
    ['/api/autos', { sold: 'only', photos: 'all' }],
  ]);
});

it('reuses private reads across screens without writing their data to browser storage', async () => {
  const get = vi.spyOn(api, 'get').mockImplementation(async path => path === '/api/autos/one'
    ? { id: 'one', fotos: [], fotos_historial: {}, propietario: null }
    : { total: 1, published: 1, sold: 0, trash: 0, owners: { PrivateOwner: 1 } });
  const reads = [fetchAdminOverview, fetchAdminConfig, () => fetchAdminDetail('one'), fetchAdminAnalytics,
    () => fetchAdminAnalyticsDay('2026-11-15')];
  for (const read of reads) { await read(); await read(); }
  expect(get).toHaveBeenCalledTimes(5);
  expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('PrivateOwner');
  const copy = await fetchAdminOverview();
  assert.isDefined(copy.owners);
  copy.owners.PrivateOwner = 2;
  expect((await fetchAdminOverview()).owners).toEqual({ PrivateOwner: 1 });
});

it('shares simultaneous reads and never caches a rejected request', async () => {
  const { promise, resolve } = Promise.withResolvers<string>();
  const load = vi.fn<() => Promise<string>>().mockReturnValueOnce(promise)
    .mockRejectedValueOnce(new Error('offline')).mockResolvedValue('retried');
  const first = readAdminData('one', load);
  const second = readAdminData('one', load);
  await vi.waitFor(() => expect(load).toHaveBeenCalledOnce());
  resolve('ok');
  expect(await Promise.all([first, second])).toEqual(['ok', 'ok']);
  invalidateAdminData('one');
  await expect(readAdminData('one', load)).rejects.toThrow('offline');
  expect(await readAdminData('one', load)).toBe('retried');
});

it('expires private data without extending its lifetime on repeated reads', async () => {
  let now = 1_000_000;
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  const load = vi.fn().mockResolvedValue('first');
  await readAdminData('one', load);
  now += 59_999;
  expect(await readAdminData('one', load)).toBe('first');
  expect(load).toHaveBeenCalledOnce();
  now++;
  load.mockResolvedValue('new');
  expect(await readAdminData('one', load)).toBe('new');
  expect(load).toHaveBeenCalledTimes(2);
});

it('rejects a previous session response and isolates the next operator', async () => {
  const { promise, resolve } = Promise.withResolvers<string>();
  const load = vi.fn<() => Promise<string>>().mockReturnValueOnce(promise).mockResolvedValue('second-session');
  const old = readAdminData('one', load);
  const rejected = expect(old).rejects.toThrow('sesión administrativa cambió');
  await vi.waitFor(() => expect(load).toHaveBeenCalledOnce());
  session('second');
  expect(getCachedAdminData('one')).toBeNull();
  expect(await readAdminData('one', load)).toBe('second-session');
  resolve('first-session'); await rejected;
  expect(getCachedAdminData('one')).toBe('second-session');
  sessionStorage.clear();
  expect(getCachedAdminData('one')).toBeNull();
});

it('does not republish a read invalidated by an inventory mutation', async () => {
  const { promise, resolve } = Promise.withResolvers<string>();
  const load = vi.fn<() => Promise<string>>().mockReturnValueOnce(promise).mockResolvedValue('after-mutation');
  const old = readAdminData('inventory:overview', load);
  await vi.waitFor(() => expect(load).toHaveBeenCalledOnce());
  invalidateAdminData('inventory:');
  expect(await readAdminData('inventory:overview', load)).toBe('after-mutation');
  resolve('before-mutation');
  expect(await old).toBe('after-mutation');
  expect(load).toHaveBeenCalledTimes(2);
});

it('reuses a confirmed guide update and clears private inventory on a cross-tab change', async () => {
  const get = vi.spyOn(api, 'get').mockResolvedValue({ agent_business_guide: 'before' });
  await fetchAdminConfig();
  updateCachedAdminConfig('agent_business_guide', 'saved');
  expect((await fetchAdminConfig()).agent_business_guide).toBe('saved');
  expect(get).toHaveBeenCalledOnce();
  await fetchAdminOverview();
  window.dispatchEvent(new StorageEvent('storage', {
    key: 'centronea_admin_inventory_change', newValue: JSON.stringify({ action: 'update', id: 'one' }),
  }));
  expect(getCachedAdminData('inventory:overview')).toBeNull();
  expect(getCachedAdminData<Record<string, string>>('config')?.agent_business_guide).toBe('saved');
});
