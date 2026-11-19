/** @vitest-environment happy-dom */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from '../../src/lib/apiClient.js';
import { logoutAdmin } from '../../src/lib/adminAuth.js';
import { invalidateAdminData } from '../../src/services/adminDataCache.js';
import { prefetchAdminInventory } from '../../src/services/adminInventory.js';
import { fetchUnassignedCars, getCachedUnassignedCars } from '../../src/services/ownerAssignmentQueries.js';

const row = (id, fields = {}) => ({ id, propietario: null, ...fields });
const snapshot = (data, total = data.length) => ({ data, total, version: '10', exchangeRate: '1200' });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.setItem('centronea_admin_session', JSON.stringify({ token: 'session' }));
  invalidateAdminData();
});
afterEach(() => { logoutAdmin(); vi.restoreAllMocks(); });

it('projects the same section, currency and tie ordering as the SQL queue, with cover only', async () => {
  const get = vi.spyOn(api, 'get').mockResolvedValue(snapshot([
    row('trash', { deleted_at: '2026-11-18', precio: 600 }),
    row('sold', { estado: 'Vendido', precio: 500 }),
    row('b', { precio: 100 }), row('a', { precio_ars: 120_000, fotos: ['cover', 'extra'] }),
    row('c', { precio_ars: 0, precio: 150 }), row('d'), row('owner', { propietario: 'Miguel' }),
  ]));
  await prefetchAdminInventory();
  const cached = getCachedUnassignedCars();
  expect(cached.map(car => car.id)).toEqual(['a', 'b', 'c', 'd', 'sold', 'trash']);
  expect(cached[0].fotos).toEqual(['cover']);
  expect(await fetchUnassignedCars()).toEqual(cached);
  expect(get).toHaveBeenCalledOnce();
  logoutAdmin();
  expect(getCachedUnassignedCars()).toBeNull();
});

it('joins the inventory already being prefetched when the dialog opens cold', async () => {
  let finish;
  const get = vi.spyOn(api, 'get').mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const prefetch = prefetchAdminInventory();
  const queue = fetchUnassignedCars();
  await vi.waitFor(() => expect(get).toHaveBeenCalledOnce());
  finish(snapshot([row('first')]));
  expect((await queue).map(car => car.id)).toEqual(['first']);
  await prefetch;
  expect(get).toHaveBeenCalledOnce();
});

it.each([snapshot([row('partial')], 120), snapshot([{ id: 'legacy' }])])(
  'uses the private fallback for an incomplete or legacy inventory and forces refresh on request', async inventory => {
    const get = vi.spyOn(api, 'get').mockResolvedValueOnce(inventory)
      .mockResolvedValueOnce({ data: [{ id: 'pending' }] }).mockResolvedValueOnce({ data: [] });
    expect(await fetchUnassignedCars()).toEqual([{ id: 'pending' }]);
    expect(await fetchUnassignedCars()).toEqual([{ id: 'pending' }]);
    expect(get).toHaveBeenCalledTimes(2);
    expect(await fetchUnassignedCars({ force: true })).toEqual([]);
    expect(getCachedUnassignedCars()).toEqual([]);
    expect(get).toHaveBeenLastCalledWith('/api/autos', { action: 'unassigned' }, { admin: true });
    window.dispatchEvent(new StorageEvent('storage', { key: 'centronea_admin_inventory_change' }));
    expect(getCachedUnassignedCars()).toBeNull();
  },
);
