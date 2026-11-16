/** @vitest-environment happy-dom */
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { api } from '../../src/lib/apiClient.js';
import { invalidateAdminData, readAdminData, getCachedAdminData } from '../../src/services/adminDataCache.js';
import { fetchAdminOverview, fetchAdminConfig, fetchAdminDetail, fetchAdminAnalytics,
  fetchAdminAnalyticsDay, updateCachedAdminConfig } from '../../src/services/adminDataService.js';

const session = token => sessionStorage.setItem('centronea_admin_session', JSON.stringify({ token }));
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); invalidateAdminData(); session('first'); });
afterEach(() => vi.restoreAllMocks());

it('reuses private reads across screens without writing their data to browser storage', async () => {
  const get = vi.spyOn(api, 'get').mockResolvedValue({ private_notes: 'PrivateOwner' });
  const reads = [fetchAdminOverview, fetchAdminConfig, () => fetchAdminDetail('one'), fetchAdminAnalytics,
    () => fetchAdminAnalyticsDay('2026-11-15')];
  for (const read of reads) { await read(); await read(); }
  expect(get).toHaveBeenCalledTimes(5);
  expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('PrivateOwner');
  const copy = await fetchAdminOverview(); copy.private_notes = 'changed';
  expect((await fetchAdminOverview()).private_notes).toBe('PrivateOwner');
});

it('shares simultaneous reads and never caches a rejected request', async () => {
  let resolve;
  const load = vi.fn().mockImplementationOnce(() => new Promise(done => { resolve = done; }))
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
  let resolve;
  const load = vi.fn().mockImplementationOnce(() => new Promise(done => { resolve = done; })).mockResolvedValue('second-session');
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
  let resolve;
  const load = vi.fn().mockImplementationOnce(() => new Promise(done => { resolve = done; })).mockResolvedValue('after-mutation');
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
  window.dispatchEvent(new StorageEvent('storage', { key: 'centronea_admin_inventory_change', newValue: '{}' }));
  expect(getCachedAdminData('inventory:overview')).toBeNull();
  expect(getCachedAdminData('config').agent_business_guide).toBe('saved');
});
