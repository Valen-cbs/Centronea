import { beforeEach, expect, it, vi } from 'vitest';
import { getCatalog, getAutoPhotoSnapshot, getAutoPhotos } from '../../api/_services/autoService.js';
import { invalidateData, resetDataCacheForTests } from '../../api/_lib/dataCache.js';

const mocks = vi.hoisted(() => ({ catalog: vi.fn(), photos: vi.fn(), rate: vi.fn() }));
vi.mock('../../api/_repositories/autosRepository.js', () => ({
  getPaginatedCatalog: mocks.catalog,
  getAutoPhotoSnapshot: mocks.photos,
}));
vi.mock('../../api/_services/configService.js', () => ({ getExchangeRate: mocks.rate }));
vi.mock('../../api/_services/flyerAnalysisService.js', () => ({ scanCarForFinancing: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
  resetDataCacheForTests();
});

it('keeps a cached catalog labelled with its own revision and rate until the data refreshes', async () => {
  const query = { sortBy: 'price_desc' };
  const original = { data: [{ id: 'one', precio: 100, revision: 'old' }], total: 1, version: '30', exchangeRate: '1500' };
  mocks.catalog.mockResolvedValueOnce(original)
    .mockResolvedValueOnce({ data: [], total: 0, version: '31', exchangeRate: '1600' });
  mocks.rate.mockResolvedValue(1600);

  expect(await getCatalog(query)).toEqual({ ...original, exchangeRate: 1500 });
  expect(await getCatalog(query)).toEqual({ ...original, exchangeRate: 1500 });
  expect(mocks.catalog).toHaveBeenCalledOnce();
  expect(mocks.rate).not.toHaveBeenCalled();

  invalidateData('vehicles');
  expect(await getCatalog(query)).toEqual({ data: [], total: 0, version: '31', exchangeRate: 1600 });
});

it('does not retain an invalid price conversion in the local catalog cache', async () => {
  mocks.catalog.mockResolvedValueOnce({ data: [], total: 0, version: '31', exchangeRate: null })
    .mockResolvedValueOnce({ data: [], total: 0, version: '32', exchangeRate: '1500' });
  await expect(getCatalog({ sortBy: 'price_desc' })).rejects.toMatchObject({ status: 503 });
  await expect(getCatalog({ sortBy: 'price_desc' })).resolves.toMatchObject({ version: '32', exchangeRate: 1500 });
});

it('keeps photo metadata attached to the same cached URLs and preserves the array helper', async () => {
  const snapshot = { fotos: ['old-cover', 'old-interior'], revision: 'old', version: '30' };
  mocks.photos.mockResolvedValueOnce(snapshot)
    .mockResolvedValueOnce({ fotos: ['new-cover', 'new-interior'], revision: 'new', version: '31' });
  expect(await getAutoPhotoSnapshot('one')).toEqual(snapshot);
  expect(await getAutoPhotos('one')).toEqual(snapshot.fotos);
  expect(mocks.photos).toHaveBeenCalledOnce();
  expect(await getAutoPhotoSnapshot('one', true)).toMatchObject({ revision: 'new', version: '31' });
  expect(mocks.photos).toHaveBeenLastCalledWith('one', true);
});

it('admin obtiene stock, cotización y revisión juntos sin otra consulta ni caché pública', async () => {
  const snapshot = { data: [], total: 0, version: '60', exchangeRate: '1300' };
  mocks.catalog.mockResolvedValue(snapshot);
  mocks.rate.mockResolvedValue(9999);
  expect(await getCatalog({ sortBy: 'price_desc' }, true)).toEqual({ ...snapshot, exchangeRate: 1300 });
  expect(mocks.catalog).toHaveBeenCalledExactlyOnceWith({ sortBy: 'price_desc' }, true);
  expect(mocks.rate).not.toHaveBeenCalled();
  await getCatalog({ sortBy: 'price_desc' }, true);
  expect(mocks.catalog).toHaveBeenCalledTimes(2);
});
