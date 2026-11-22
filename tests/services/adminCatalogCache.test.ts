/** @vitest-environment happy-dom */
import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../../src/lib/apiClient.js', () => ({ api: { get: mocks.get, invalidateCatalogRequests: vi.fn() } }));
import { fetchAdminAutosRows, fetchAutosRows, clearCatalogQueryCache, clearAdminCatalogCache } from '../../src/services/catalogService.js';
import { readCatalogSnapshot } from '../../src/lib/catalogCache.js';
const result = { data: [{ id: 'one', marca: 'Toyota', precio: 20000 }, { id: 'two', marca: 'Ford', precio: 10000 }], total: 2, version: '1', exchangeRate: 1200 };
const session = (token: string) => sessionStorage.setItem('centronea_admin_session', JSON.stringify({ token }));
beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); clearCatalogQueryCache();
  mocks.get.mockReset().mockResolvedValue(result); session('first');
});
it('deduplica carga privada en vuelo y filtra en memoria sin persistir datos privados', async () => {
  let resolve: ((value: typeof result) => void) | undefined;
  mocks.get.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  const first = fetchAdminAutosRows({ query: 'Toyota' });
  const second = fetchAdminAutosRows({ query: 'Ford' });
  await vi.waitFor(() => expect(mocks.get).toHaveBeenCalledOnce());
  if (!resolve) throw new Error('La consulta privada debe estar pendiente');
  resolve(result);
  expect((await first).data[0].marca).toBe('Toyota');
  expect((await second).data[0].marca).toBe('Ford');
  await fetchAdminAutosRows({ sortBy: 'price_asc' });
  expect(mocks.get).toHaveBeenCalledOnce();
  expect(readCatalogSnapshot()).toBeNull();
});
it('separa publicados, vendidos y papelera y vuelve a consultar tras invalidar', async () => {
  mocks.get.mockResolvedValue({ ...result, data: [...result.data,
    { id: 'sold', marca: 'Ford', sold_at: '2026-11-01' },
    { id: 'legacy-sold', marca: 'Ford', estado: 'Vendido' },
    { id: 'trash', marca: 'Toyota', sold_at: '2026-11-01', deleted_at: '2026-11-02' },
  ], total: 5 });
  expect((await fetchAdminAutosRows()).data.map(car => car.id)).toEqual(['one', 'two']);
  expect((await fetchAdminAutosRows({ sold: 'only' })).data.map(car => car.id).sort()).toEqual(['legacy-sold', 'sold']);
  expect((await fetchAdminAutosRows({ trash: 'only' })).data.map(car => car.id)).toEqual(['trash']);
  expect(mocks.get).toHaveBeenCalledOnce();
  clearAdminCatalogCache();
  await fetchAdminAutosRows(); expect(mocks.get).toHaveBeenCalledTimes(2);
});
it('invalida la instantánea al editar en otra pestaña sin consultar hasta que se necesite', async () => {
  await fetchAdminAutosRows();
  window.dispatchEvent(new StorageEvent('storage', { key: 'centronea_admin_inventory_change', newValue: JSON.stringify({ action: 'update', id: 'one' }) }));
  expect(mocks.get).toHaveBeenCalledOnce();
  await fetchAdminAutosRows();
  expect(mocks.get).toHaveBeenCalledTimes(2);
});
it('no reutiliza datos al cambiar/cerrar la sesión ni los comparte con la caché pública', async () => {
  await fetchAdminAutosRows(); session('second'); await fetchAdminAutosRows();
  sessionStorage.removeItem('centronea_admin_session'); await fetchAdminAutosRows();
  await fetchAutosRows();
  expect(mocks.get).toHaveBeenCalledTimes(4);
  expect(mocks.get).toHaveBeenLastCalledWith('/api/autos', {});
});
it('una invalidación durante un GET no publica la respuesta administrativa anterior', async () => {
  let resolve: ((value: typeof result) => void) | undefined;
  mocks.get.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  const first = fetchAdminAutosRows(); const second = fetchAdminAutosRows();
  clearAdminCatalogCache();
  mocks.get.mockResolvedValue({ ...result, data: [], total: 0, version: '2' });
  if (!resolve) throw new Error('La consulta invalidada debe seguir pendiente');
  resolve(result);
  expect((await first).version).toBe('2');
  expect((await second).version).toBe('2');
  expect(mocks.get).toHaveBeenCalledTimes(2);
});

it('descarta la lectura de respaldo por sección si se cerró o cambió la sesión', async () => {
  let resolveSection: ((value: typeof result) => void) | undefined;
  mocks.get.mockResolvedValueOnce({ ...result, total: 101 })
    .mockReturnValueOnce(new Promise(resolve => { resolveSection = resolve; }));
  const pending = fetchAdminAutosRows({ sold: 'only' });
  const rejected = expect(pending).rejects.toThrow('La sesión administrativa cambió.');
  await vi.waitFor(() => expect(mocks.get).toHaveBeenLastCalledWith('/api/autos', { sold: 'only', photos: 'all' }));
  session('other-admin');
  if (!resolveSection) throw new Error('La consulta de respaldo debe estar pendiente');
  resolveSection(result);
  await rejected;
  expect(readCatalogSnapshot()).toBeNull();
});
