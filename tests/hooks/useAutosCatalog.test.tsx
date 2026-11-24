/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useAutosCatalog } from '../../src/hooks/useAutosCatalog.js';
import { clearCatalogQueryCache, clearPhotosCache, getCachedCatalogQuery } from '../../src/services/catalogService.js';
import { readCatalogSnapshot, saveCatalogSnapshot, saveCatalogVersion } from '../../src/lib/catalogCache.js';

const mocks = vi.hoisted(() => ({ get: vi.fn(), invalidateCatalogRequests: vi.fn() }));
vi.mock('../../src/lib/apiClient.js', () => ({ api: mocks }));
vi.mock('../../src/contexts/ConfigContext.jsx', () => ({ useConfig: () => ({ catalogVersion: null }) }));

const catalog = (version: string, id = `car-${version}`) => ({ data: [{ id, marca: 'Toyota', fotos: [] }], total: 1, version });

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  sessionStorage.clear();
  clearCatalogQueryCache();
  clearPhotosCache();
  vi.clearAllMocks();
});
afterEach(() => vi.useRealTimers());

it('no sella una respuesta CDN vieja con la revisión conocida y revalida usando la misma URL', async () => {
  saveCatalogVersion('200');
  mocks.get.mockResolvedValueOnce(catalog('100')).mockResolvedValueOnce(catalog('100')).mockResolvedValue(catalog('200'));
  const { result } = renderHook(() => useAutosCatalog());
  await act(async () => {});
  expect(result.current.autos.map(car => car.id)).toEqual(['car-100']);
  expect(result.current.error).toBe('');
  expect(getCachedCatalogQuery()).toBeNull();
  expect(readCatalogSnapshot()).toBeNull();
  await act(async () => { await vi.advanceTimersByTimeAsync(239_999); });
  expect(mocks.get).toHaveBeenCalledTimes(1);
  await act(async () => { await vi.advanceTimersByTimeAsync(1); });
  expect(mocks.get).toHaveBeenCalledTimes(2);
  await act(async () => { await vi.advanceTimersByTimeAsync(5_000); });
  expect(result.current.autos[0].id).toBe('car-200');
  expect(readCatalogSnapshot()).toMatchObject({ version: '200' });
  expect(mocks.get.mock.calls).toEqual(Array(3).fill(['/api/autos', {}]));
  await act(async () => { await vi.advanceTimersByTimeAsync(3_600_000); });
  expect(mocks.get).toHaveBeenCalledTimes(3);
});

it('limita a dos reintentos una discrepancia persistente sin polling', async () => {
  saveCatalogVersion('200');
  mocks.get.mockResolvedValue(catalog('100'));
  const { unmount } = renderHook(() => useAutosCatalog());
  await act(async () => {});
  await act(async () => { await vi.advanceTimersByTimeAsync(240_000); });
  await act(async () => { await vi.advanceTimersByTimeAsync(5_000); });
  await act(async () => { await vi.advanceTimersByTimeAsync(3_600_000); });
  expect(mocks.get).toHaveBeenCalledTimes(3);
  unmount();
});

it('conocer la primera versión durante el arranque no duplica la petición inicial', async () => {
  let resolve: ((value: ReturnType<typeof catalog>) => void) | undefined;
  mocks.get.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  const { result } = renderHook(() => useAutosCatalog());
  act(() => { saveCatalogVersion('200'); });
  expect(mocks.get).toHaveBeenCalledTimes(1);
  const finish = resolve;
  if (!finish) throw new Error('La lectura inicial debe estar pendiente');
  await act(async () => { finish(catalog('200')); });
  expect(result.current.autos[0].id).toBe('car-200');
  await act(async () => { await vi.advanceTimersByTimeAsync(600_000); });
  expect(mocks.get).toHaveBeenCalledTimes(1);
});

it('una revisión nueva invalida la consulta en memoria antes de mostrar el resultado nuevo', async () => {
  saveCatalogVersion('100');
  mocks.get.mockResolvedValueOnce(catalog('100')).mockResolvedValue(catalog('200'));
  const { result } = renderHook(() => useAutosCatalog());
  await act(async () => {});
  await act(async () => { saveCatalogVersion('200'); });
  expect(mocks.get).toHaveBeenCalledTimes(2);
  expect(result.current.autos[0].id).toBe('car-200');
  expect(getCachedCatalogQuery()).toMatchObject({ version: '200' });
});

it('mantiene las filas y el total del snapshot vigente mientras el CDN devuelve una revisión vieja', async () => {
  saveCatalogSnapshot(catalog('200').data, 1, '200');
  saveCatalogVersion('201');
  mocks.get.mockResolvedValueOnce({ data: [], total: 0, version: '199' }).mockResolvedValue(catalog('201'));
  const { result } = renderHook(() => useAutosCatalog());
  expect(result.current.autos.map(car => car.id)).toEqual(['car-200']);
  expect(result.current.loading).toBe(false);
  await act(async () => {});
  expect(result.current.autos.map(car => car.id)).toEqual(['car-200']);
  expect(result.current.pagination.total).toBe(1);
  await act(async () => { await vi.advanceTimersByTimeAsync(240_000); });
  expect(result.current.autos.map(car => car.id)).toEqual(['car-201']);
  expect(mocks.get.mock.calls).toEqual(Array(2).fill(['/api/autos', {}]));
});

it('cancela el reintento pendiente al cambiar filtros y al desmontar', async () => {
  saveCatalogVersion('200');
  mocks.get.mockResolvedValueOnce(catalog('100')).mockResolvedValue(catalog('200'));
  const { rerender, unmount } = renderHook(({ query }) => useAutosCatalog({ query }), { initialProps: { query: '' } });
  await act(async () => {});
  rerender({ query: 'Toyota' });
  await act(async () => {});
  await act(async () => { await vi.advanceTimersByTimeAsync(240_000); });
  expect(mocks.get).toHaveBeenCalledTimes(2);
  unmount();
  await act(async () => { await vi.advanceTimersByTimeAsync(600_000); });
  expect(mocks.get).toHaveBeenCalledTimes(2);
});

it('restaura una búsqueda filtrada inmediatamente desde un snapshot completo persistido', async () => {
  saveCatalogSnapshot([{ id: 'ford', marca: 'Ford', fotos: [] }, { id: 'honda', marca: 'Honda', fotos: [] }], 2, '200', 1200);
  mocks.get.mockReturnValue(new Promise(() => {}));
  const { result, unmount } = renderHook(() => useAutosCatalog({ query: 'Honda' }));
  expect(result.current.autos.map(car => car.id)).toEqual(['honda']);
  expect(result.current.loading).toBe(false);
  expect(mocks.get).toHaveBeenCalledExactlyOnceWith('/api/autos', {});
  unmount();
});

it('restaura también la página y sus metadatos sin esperar la revalidación', async () => {
  const cars = Array.from({ length: 30 }, (_, id) => ({ id: String(id), marca: 'Toyota', fotos: [], precio: 30000 - id }));
  saveCatalogSnapshot(cars, 30, '200', 1200);
  mocks.get.mockReturnValue(new Promise(() => {}));
  const { result, unmount } = renderHook(() => useAutosCatalog({ page: 2, pageSize: 12 }));
  expect(result.current.autos[0].id).toBe('12');
  expect(result.current.pagination).toMatchObject({ page: 2, pageSize: 12, total: 30, totalPages: 3, hasMore: true });
  unmount();
});
