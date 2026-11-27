/** @vitest-environment happy-dom */
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ fetch: vi.fn(), post: vi.fn(), delete: vi.fn() }));
vi.mock('../../src/services/catalogService.js', () => ({ fetchAdminAutosRows: mocks.fetch, getCachedAdminCatalog: vi.fn(), clearCatalogQueryCache: vi.fn(), clearAdminCatalogCache: vi.fn(), clearPhotosCache: vi.fn() }));
vi.mock('../../src/lib/apiClient.js', () => ({ api: { post: mocks.post, delete: mocks.delete } }));
import { useAdminAutos } from '../../src/hooks/useAdminAutos.js';
import { notifyAdminInventoryChange } from '../../src/services/adminInventoryEvents.js';

const car = { id: 'one', marca: 'Ford', modelo: 'Ranger', precio: 100, fotos: [] };
function deferred() {
  type InventoryResult = { data: (typeof car)[]; total: number };
  let resolve: (value: InventoryResult) => void = () => { throw new Error('La consulta debe estar pendiente'); };
  let reject: (error: Error) => void = () => { throw new Error('La consulta debe estar pendiente'); };
  const promise = new Promise<InventoryResult>((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}
beforeEach(() => {
  mocks.fetch.mockReset().mockResolvedValue({ data: [car], total: 1 });
  mocks.post.mockReset().mockResolvedValue({ ok: true });
  mocks.delete.mockReset().mockResolvedValue({ ok: true });
});
afterEach(cleanup);

it('muestra que el filtro está en curso y conserva la última lista si falla la consulta', async () => {
  const { result, rerender } = renderHook(({ query }) => useAdminAutos({ query }), { initialProps: { query: '' } });
  await waitFor(() => expect(result.current.autos).toHaveLength(1));
  const pendingFilter = deferred();
  mocks.fetch.mockImplementationOnce(() => pendingFilter.promise);
  rerender({ query: 'Ranger' });
  expect(result.current.isNavigating).toBe(true);
  expect(result.current.autos).toHaveLength(1);
  await act(async () => { pendingFilter.reject(new Error('Inventario temporalmente no disponible')); });
  expect(result.current.isNavigating).toBe(false);
  expect(result.current.queryError).toBe('Inventario temporalmente no disponible');
  expect(result.current.autos).toHaveLength(1);
});

it('removes a confirmed sale and releases saving before the follow-up read; ignores an older read', async () => {
  mocks.post.mockResolvedValueOnce({ ok: true, id: car.id, sold_at: '2026-11-18', version: '2' });
  const { result } = renderHook(() => useAdminAutos());
  await waitFor(() => expect(result.current.autos).toHaveLength(1));
  const older = deferred();
  const latest = deferred();
  mocks.fetch.mockImplementationOnce(() => older.promise).mockImplementationOnce(() => latest.promise);
  act(() => { void result.current.refetch(); });
  await act(async () => { await result.current.markSold(car); });
  expect(result.current.saving).toBe(false);
  expect(result.current.autos).toHaveLength(0);
  expect(result.current.pagination.total).toBe(0);
  await act(async () => { older.resolve({ data: [car], total: 1 }); });
  expect(result.current.autos).toHaveLength(0);
  await act(async () => { latest.resolve({ data: [], total: 0 }); });
  expect(mocks.fetch).toHaveBeenCalledTimes(3);
  expect(result.current.autos).toHaveLength(0);
});

it('keeps a vehicle and avoids refetching when the mutation fails', async () => {
  const { result } = renderHook(() => useAdminAutos());
  await waitFor(() => expect(result.current.autos).toHaveLength(1));
  mocks.delete.mockRejectedValue(new Error('No se pudo guardar'));
  await act(async () => { await expect(result.current.deleteAuto(car)).rejects.toThrow('No se pudo guardar'); });
  expect(result.current.autos).toHaveLength(1);
  expect(mocks.fetch).toHaveBeenCalledOnce();
});

it('agrupa confirmaciones consecutivas de fotos en una sola lectura de inventario', async () => {
  const { result } = renderHook(() => useAdminAutos());
  await waitFor(() => expect(result.current.autos).toHaveLength(1));
  vi.useFakeTimers();
  try {
    await act(async () => {
      notifyAdminInventoryChange('photo', 'one');
      await vi.advanceTimersByTimeAsync(100);
      notifyAdminInventoryChange('photo', 'one');
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(mocks.fetch).toHaveBeenCalledOnce();
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
  } finally {
    vi.useRealTimers();
  }
});

it('clears the entire trash total immediately, including records on other pages', async () => {
  mocks.post.mockResolvedValueOnce({ ok: true, count: 25, version: '2' });
  mocks.fetch.mockResolvedValueOnce({ data: [car], total: 25 });
  const { result } = renderHook(() => useAdminAutos({ trash: 'only', pageSize: 12 }));
  await waitFor(() => expect(result.current.pagination.total).toBe(25));
  const pending = deferred();
  mocks.fetch.mockImplementationOnce(() => pending.promise);
  await act(async () => { await result.current.emptyTrash(); });
  expect(result.current.autos).toHaveLength(0);
  expect(result.current.pagination.total).toBe(0);
  expect(result.current.pagination.totalPages).toBe(1);
  await act(async () => { pending.resolve({ data: [], total: 0 }); });
});

it('refreshes from another tab and on focus without polling', async () => {
  const { result } = renderHook(() => useAdminAutos({ sold: 'only' }));
  await waitFor(() => expect(result.current.autos).toHaveLength(1));
  mocks.fetch.mockResolvedValue({ data: [], total: 0 });
  await act(async () => {
    window.dispatchEvent(new StorageEvent('storage', { key: 'centronea_admin_inventory_change', newValue: JSON.stringify({ action: 'unsell', id: 'one' }) }));
  });
  expect(result.current.autos).toHaveLength(0);
  await act(async () => { window.dispatchEvent(new Event('focus')); });
  expect(mocks.fetch).toHaveBeenCalledTimes(3);
});

it('does not load inventory photos on home and fetches fresh data on entering a list', async () => {
  const { result, rerender } = renderHook(({ enabled }) => useAdminAutos({}, { enabled }), { initialProps: { enabled: false } });
  act(() => notifyAdminInventoryChange('update', 'one'));
  expect(mocks.fetch).not.toHaveBeenCalled();
  rerender({ enabled: true });
  await waitFor(() => expect(result.current.autos).toHaveLength(1));
  expect(mocks.fetch).toHaveBeenCalledOnce();
});
