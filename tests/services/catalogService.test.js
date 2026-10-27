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

it('preserves zero-valued price filters, currency and non-default pagination', async () => {
  const filters = { query: '  Ford  ', estado: 'Nuevo', sortBy: 'price_asc', page: 2,
    pageSize: 20, minPrice: 0, maxPrice: 10000, currency: 'USD', photos: 'all' };
  await fetchAutosRows(filters);
  expect(get).toHaveBeenCalledWith('/api/autos', { ...filters, query: 'Ford' });
  expect(filters.query).toBe('  Ford  ');
});

it('sends a vehicle type only for category-filtered requests', async () => {
  get.mockResolvedValue({ data: [], total: 0 });
  await fetchAutosRows({ tipo_vehiculo: 'moto' });
  expect(get).toHaveBeenCalledWith('/api/autos', { tipo_vehiculo: 'moto' });
});

it('keeps the administrative all-photos request contract', async () => {
  const filters = { query: '', estado: 'Todos', sortBy: 'published_desc', page: 1,
    pageSize: 12, minPrice: undefined, maxPrice: undefined };
  await fetchAdminAutosRows(filters);
  expect(get).toHaveBeenCalledWith('/api/autos', { ...filters, photos: 'all' });
});
it('transports the sold archive filter while retaining administrative authentication', async () => {
  await fetchAdminAutosRows({ sold: 'only', trash: 'exclude' });
  expect(get).toHaveBeenCalledWith('/api/autos', expect.objectContaining({ photos: 'all', sold: 'only', trash: 'exclude' }));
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
