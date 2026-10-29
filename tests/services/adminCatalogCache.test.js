/** @vitest-environment happy-dom */
import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../../src/lib/apiClient.js', () => ({ api: { get: mocks.get, invalidateCatalogRequests: vi.fn() } }));
import { fetchAdminAutosRows, fetchAutosRows, clearCatalogQueryCache, clearAdminCatalogCache } from '../../src/services/catalogService.js';
import { readCatalogSnapshot } from '../../src/lib/catalogCache.js';
const result = { data: [{ id: 'one', marca: 'Toyota', precio: 20000 }, { id: 'two', marca: 'Ford', precio: 10000 }], total: 2, version: '1', exchangeRate: 1200 };
const session = token => sessionStorage.setItem('centronea_admin_session', JSON.stringify({ token }));
beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); clearCatalogQueryCache();
  mocks.get.mockReset().mockResolvedValue(result); session('first');
});
it('deduplica carga privada en vuelo y filtra en memoria sin persistir datos privados', async () => {
  let resolve;
  mocks.get.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  const first = fetchAdminAutosRows({ query: 'Toyota' });
  const second = fetchAdminAutosRows({ query: 'Ford' });
  expect(mocks.get).toHaveBeenCalledOnce();
  resolve(result);
  expect((await first).data[0].marca).toBe('Toyota');
  expect((await second).data[0].marca).toBe('Ford');
  await fetchAdminAutosRows({ sortBy: 'price_asc' });
  expect(mocks.get).toHaveBeenCalledOnce();
  expect(readCatalogSnapshot()).toBeNull();
});
it('separa publicados, vendidos y papelera y vuelve a consultar tras invalidar', async () => {
  await fetchAdminAutosRows(); await fetchAdminAutosRows({ sold: 'only' }); await fetchAdminAutosRows({ trash: 'only' });
  expect(mocks.get).toHaveBeenCalledTimes(3);
  clearAdminCatalogCache();
  await fetchAdminAutosRows(); expect(mocks.get).toHaveBeenCalledTimes(4);
});
it('no reutiliza datos al cambiar/cerrar la sesión ni los comparte con la caché pública', async () => {
  await fetchAdminAutosRows(); session('second'); await fetchAdminAutosRows();
  sessionStorage.removeItem('centronea_admin_session'); await fetchAdminAutosRows();
  await fetchAutosRows();
  expect(mocks.get).toHaveBeenCalledTimes(4);
  expect(mocks.get).toHaveBeenLastCalledWith('/api/autos', {});
});
it('una invalidación durante un GET no publica la respuesta administrativa anterior', async () => {
  let resolve;
  mocks.get.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  const first = fetchAdminAutosRows(); const second = fetchAdminAutosRows();
  clearAdminCatalogCache();
  mocks.get.mockResolvedValue({ ...result, data: [], total: 0, version: '2' });
  resolve(result);
  expect((await first).version).toBe('2');
  expect((await second).version).toBe('2');
  expect(mocks.get).toHaveBeenCalledTimes(2);
});
