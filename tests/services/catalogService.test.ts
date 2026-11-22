import { beforeEach, expect, it, vi } from 'vitest';
const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../../src/lib/apiClient.js', () => ({ api: { get, invalidateCatalogRequests: vi.fn() } }));
import { fetchAutosRows, fetchAdminAutosRows, fetchAutoPhotosById, fetchAndCachePhotos,
  getCachedPhotos, clearCatalogQueryCache, clearPhotosCache } from '../../src/services/catalogService.js';

beforeEach(() => { get.mockReset(); clearCatalogQueryCache(); clearPhotosCache(); });

it('preserves the canonical URL for the default public catalog', async () => {
  get.mockResolvedValue({ data: [], total: 0 });
  await fetchAutosRows({ query: '  ', estado: 'Todos', sortBy: 'price_desc', page: '1', pageSize: '12' });
  expect(get).toHaveBeenCalledWith('/api/autos', {});
});

it('applies zero prices, currency, search and pagination locally without changing the input', async () => {
  get.mockResolvedValue({ data: [
    { id: 'one', marca: 'Ford', modelo: 'Ka', estado: 'Nuevo', precio: 5000 },
    { id: 'two', marca: 'Ford', modelo: 'Focus', estado: 'Nuevo', precio: 9000 },
    { id: 'three', marca: 'Toyota', estado: 'Usado', precio: 20000 },
  ], total: 3, exchangeRate: 1200 });
  const filters = { query: '  Ford  ', estado: 'Nuevo', sortBy: 'price_asc', page: 2,
    pageSize: 1, minPrice: 0, maxPrice: 10000, currency: 'USD' };
  const result = await fetchAutosRows(filters);
  expect(result?.total).toBe(2);
  expect(result?.data.map(car => car.id)).toEqual(['two']);
  expect(get).toHaveBeenCalledExactlyOnceWith('/api/autos', {});
  expect(filters.query).toBe('  Ford  ');
});

it('filters vehicle type without another request', async () => {
  get.mockResolvedValue({ data: [{ id: 'one', tipo_vehiculo: 'moto' }, { id: 'two', tipo_vehiculo: 'auto' }], total: 2 });
  await fetchAutosRows();
  const result = await fetchAutosRows({ tipo_vehiculo: 'moto' });
  expect(result?.data.map(car => car.id)).toEqual(['one']);
  expect(get).toHaveBeenCalledExactlyOnceWith('/api/autos', {});
});

it('loads complete administrative photos once and derives the requested page locally', async () => {
  get.mockResolvedValue({ data: [{ id: 'one' }], total: 1 });
  await fetchAdminAutosRows({ query: '', estado: 'Todos', sortBy: 'published_desc', page: 1, pageSize: 12 });
  expect(get).toHaveBeenCalledExactlyOnceWith('/api/autos', { sortBy: 'price_desc', pageSize: 100, photos: 'all', inventory: 'all' });
});
it('keeps archives private and separate when downloading the complete administrative list', async () => {
  get.mockResolvedValue({ data: [], total: 0 });
  await fetchAdminAutosRows({ sold: 'only', trash: 'exclude' });
  expect(get).toHaveBeenCalledExactlyOnceWith('/api/autos', expect.objectContaining({ photos: 'all', inventory: 'all' }));
});

it('normalizes photos and reuses only populated cached results', async () => {
  get.mockResolvedValueOnce({ fotos: [' https://example.com/one.webp ', { url: 'https://example.com/two.webp' }] });
  const expected = ['https://example.com/one.webp', 'https://example.com/two.webp'];
  expect(await fetchAndCachePhotos('populated')).toEqual(expected);
  expect(getCachedPhotos('populated')).toEqual(expected);
  expect(await fetchAndCachePhotos('populated')).toEqual(expected);
  expect(get).toHaveBeenCalledTimes(1);
  get.mockResolvedValue({ fotos: [] });
  expect(await fetchAndCachePhotos('empty')).toEqual([]);
  expect(getCachedPhotos('empty')).toBeNull();
  await fetchAndCachePhotos('empty');
  expect(get).toHaveBeenCalledTimes(3);
});

it('propagates failed photo requests without caching a failure', async () => {
  get.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ fotos: [] });
  await expect(fetchAndCachePhotos('retry')).rejects.toThrow('offline');
  expect(getCachedPhotos('retry')).toBeNull();
  expect(await fetchAutoPhotosById('retry')).toEqual([]);
});
