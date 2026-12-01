/** @vitest-environment happy-dom */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from '../../src/lib/apiClient.js';
import { logoutAdmin } from '../../src/lib/adminAuth.js';
import { CacheScopeChangedError } from '../../src/lib/readCache.js';
import { invalidateAdminData } from '../../src/services/adminDataCache.js';
import { prefetchAdminInventory } from '../../src/services/adminInventory.js';
import { fetchUnassignedCars, getCachedUnassignedCars } from '../../src/services/ownerAssignmentQueries.js';
import type { AdminVehicleRow, CatalogPage } from '../../src/types/catalog.js';

const row = (id: string, fields: Partial<AdminVehicleRow> = {}): AdminVehicleRow => ({ id, propietario: null, ...fields });
const snapshot = (data: AdminVehicleRow[], total = data.length): CatalogPage<AdminVehicleRow> =>
  ({ data, total, version: '10', exchangeRate: '1200' });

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
  if (!cached) throw new Error('El inventario completo debe alimentar la cola de propietarios');
  expect(cached.map(car => car.id)).toEqual(['a', 'b', 'c', 'd', 'sold', 'trash']);
  expect(cached[0].cover).toBe('cover');
  expect(await fetchUnassignedCars()).toEqual(cached);
  expect(get).toHaveBeenCalledOnce();
  logoutAdmin();
  expect(getCachedUnassignedCars()).toBeNull();
});

it('joins the inventory already being prefetched when the dialog opens cold', async () => {
  let finish: ((value: ReturnType<typeof snapshot>) => void) | undefined;
  const get = vi.spyOn(api, 'get').mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const prefetch = prefetchAdminInventory();
  const queue = fetchUnassignedCars();
  await vi.waitFor(() => expect(get).toHaveBeenCalledOnce());
  if (!finish) throw new Error('La lectura de inventario debe estar pendiente');
  finish(snapshot([row('first')]));
  expect((await queue).map(car => car.id)).toEqual(['first']);
  await prefetch;
  expect(get).toHaveBeenCalledOnce();
});

it('uses only the private queue when the snapshot is cold, sharing concurrent reads', async () => {
  const get = vi.spyOn(api, 'get').mockResolvedValue({ data: [{ id: 'pending' }] });
  const results = await Promise.all([fetchUnassignedCars(), fetchUnassignedCars()]);
  expect(results).toEqual([[{ id: 'pending' }], [{ id: 'pending' }]]);
  expect(get).toHaveBeenCalledExactlyOnceWith('/api/autos', { action: 'unassigned' }, { admin: true });
});

it.each([snapshot([row('partial')], 120), snapshot([{ id: 'legacy' }])])(
  'uses the private fallback for an incomplete or legacy inventory and forces refresh on request', async inventory => {
    const get = vi.spyOn(api, 'get').mockResolvedValueOnce(inventory)
      .mockResolvedValueOnce({ data: [{ id: 'pending' }] }).mockResolvedValueOnce({ data: [] });
    const prefetch = prefetchAdminInventory();
    expect(await fetchUnassignedCars()).toEqual([{ id: 'pending' }]);
    await prefetch;
    expect(await fetchUnassignedCars()).toEqual([{ id: 'pending' }]);
    expect(get).toHaveBeenCalledTimes(2);
    expect(await fetchUnassignedCars({ force: true })).toEqual([]);
    expect(getCachedUnassignedCars()).toEqual([]);
    expect(get).toHaveBeenLastCalledWith('/api/autos', { action: 'unassigned' }, { admin: true });
    window.dispatchEvent(new StorageEvent('storage', {
      key: 'centronea_admin_inventory_change', newValue: JSON.stringify({ action: 'update', id: 'pending' }),
    }));
    expect(getCachedUnassignedCars()).toBeNull();
  },
);

it('keeps a forced empty queue ahead of an older complete inventory, even after the queue expires', async () => {
  const now = Date.now();
  const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
  const get = vi.spyOn(api, 'get').mockResolvedValueOnce(snapshot([row('old')]))
    .mockResolvedValue({ data: [], version: '11' });
  await prefetchAdminInventory();
  expect(getCachedUnassignedCars()?.map(car => car.id)).toEqual(['old']);
  expect(await fetchUnassignedCars({ force: true })).toEqual([]);
  expect(getCachedUnassignedCars()).toEqual([]);
  expect(await fetchUnassignedCars()).toEqual([]);
  expect(get).toHaveBeenCalledTimes(2);

  clock.mockReturnValue(now + 60_001);
  expect(getCachedUnassignedCars()).toBeNull();
  expect(getCachedUnassignedCars({ allowStale: true })).toEqual([]);
  expect(await fetchUnassignedCars()).toEqual([]);
  expect(get).toHaveBeenCalledTimes(3);
});

it('lets a newer complete inventory supersede the authenticated queue', async () => {
  vi.spyOn(api, 'get').mockResolvedValueOnce({ data: [], version: '9' })
    .mockResolvedValueOnce(snapshot([row('new')]));
  expect(await fetchUnassignedCars({ force: true })).toEqual([]);
  await prefetchAdminInventory();
  expect(getCachedUnassignedCars()?.map(car => car.id)).toEqual(['new']);
});

it('loads the private queue after an in-flight inventory fails', async () => {
  const get = vi.spyOn(api, 'get').mockRejectedValueOnce(new Error('Inventory unavailable'))
    .mockResolvedValueOnce({ data: [{ id: 'pending' }] });
  const prefetch = prefetchAdminInventory();
  await expect(fetchUnassignedCars()).resolves.toEqual([{ id: 'pending' }]);
  await prefetch;
  expect(get).toHaveBeenCalledTimes(2);
  expect(get).toHaveBeenLastCalledWith('/api/autos', { action: 'unassigned' }, { admin: true });
});

it('discards an in-flight inventory from an earlier session without requesting another queue', async () => {
  let fail = (_error: Error) => {};
  const get = vi.spyOn(api, 'get').mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject; }));
  const prefetch = prefetchAdminInventory();
  const queue = fetchUnassignedCars();
  await vi.waitFor(() => expect(get).toHaveBeenCalledOnce());
  logoutAdmin();
  sessionStorage.setItem('centronea_admin_session', JSON.stringify({ token: 'next-session' }));
  const discarded = expect(queue).rejects.toBeInstanceOf(CacheScopeChangedError);
  fail(new Error('Inventory unavailable'));
  await discarded;
  await prefetch;
  expect(get).toHaveBeenCalledOnce();
  expect(getCachedUnassignedCars()).toBeNull();
});
