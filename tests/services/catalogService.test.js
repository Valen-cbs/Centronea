import { beforeEach, expect, it, vi } from 'vitest';
const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../../src/lib/apiClient.js', () => ({ api: { get } }));
import { fetchAutosRows, fetchAdminAutosRows, fetchAutoPhotosById, fetchAndCachePhotos,
  getCachedPhotos } from '../../src/services/catalogService.js';
import { catalogPagination } from '../../src/lib/catalogPagination.js';

beforeEach(() => { get.mockReset(); });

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

it('keeps the administrative all-photos request contract', async () => {
  const filters = { query: '', estado: 'Todos', sortBy: 'published_desc', page: 1,
    pageSize: 12, minPrice: undefined, maxPrice: undefined };
  await fetchAdminAutosRows(filters);
  expect(get).toHaveBeenCalledWith('/api/autos', { ...filters, photos: 'all' });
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

it.each([
  [0, 1, 12, 1, false],
  [25, 1, 12, 3, true],
  [25, 3, 12, 3, false],
  [25, 4, 12, 3, false],
])('preserves pagination for total=%s page=%s', (total, page, pageSize, totalPages, hasMore) => {
  expect(catalogPagination(total, { page, pageSize })).toEqual({ total, page, pageSize, totalPages, hasMore });
});
