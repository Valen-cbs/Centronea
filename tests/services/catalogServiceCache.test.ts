import { requireTestValue } from '../helpers/requireTestValue.js';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { apiMock } = vi.hoisted(() => ({
  apiMock: {
    get: vi.fn(),
    invalidateCatalogRequests: vi.fn(),
  },
}));

vi.mock('../../src/lib/apiClient.js', () => ({
  api: apiMock,
}));

vi.mock('../../src/lib/catalogCache.js', async importOriginal => ({
  ...await importOriginal(),
  saveCatalogSnapshot: vi.fn(),
  getStoredCatalogVersion: vi.fn(() => null),
}));

import { saveCatalogSnapshot, getStoredCatalogVersion } from '../../src/lib/catalogCache.js';

import {
  fetchAutosRows,
  getCachedCatalogQuery,
  clearCatalogQueryCache,
  fetchAndCachePhotos,
  getCachedPhotos,
  clearPhotosCache,
} from '../../src/services/catalogService.js';

beforeEach(() => {
  vi.clearAllMocks();
  apiMock.get.mockReset();
  vi.mocked(getStoredCatalogVersion).mockReturnValue(null);
  clearCatalogQueryCache();
  clearPhotosCache();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('catalogServiceCache - Memoria, TTL, Desalojo y Concurrencia', () => {
  describe('queryCache - TTL y Expiración', () => {
    it('almacena en memoria consultas de catálogo y expira a los 5 minutos', async () => {
      let currentTime = 1_000_000;
      const dateSpy = vi.spyOn(Date, 'now').mockImplementation(() => currentTime);

      apiMock.get.mockResolvedValueOnce({
        data: [{ id: '1', marca: 'Toyota', modelo: 'Corolla' }],
        total: 1,
      });

      const filters = { query: 'Toyota' };

      // 1. Primera consulta: ejecuta llamada a la API
      const res1 = await fetchAutosRows(filters);
      expect(apiMock.get).toHaveBeenCalledTimes(1);
      expect(requireTestValue(res1, "res1").total).toBe(1);

      // 2. Segunda consulta a los 2 minutos (120_000 ms): debe responder desde caché
      currentTime += 120_000;
      const res2 = await fetchAutosRows(filters);
      expect(apiMock.get).toHaveBeenCalledTimes(1);
      expect(res2).toEqual(res1);

      // 3. Tercera consulta pasados 5 minutos y 1 segundo (> 300_000 ms): la caché expira
      currentTime += 180_001; // total transcurrido: 300_001 ms
      apiMock.get.mockResolvedValueOnce({
        data: [{ id: '1', marca: 'Toyota', modelo: 'Corolla' }],
        total: 1,
      });

      const res3 = await fetchAutosRows(filters);
      expect(apiMock.get).toHaveBeenCalledTimes(2);
      expect(requireTestValue(res3, "res3").total).toBe(1);

      dateSpy.mockRestore();
    });

    it('clearCatalogQueryCache elimina todas las consultas cacheadas', async () => {
      apiMock.get.mockResolvedValue({
        data: [{ id: '1' }],
        total: 1,
      });

      await fetchAutosRows({ query: 'Hilux' });
      expect(apiMock.get).toHaveBeenCalledTimes(1);

      clearCatalogQueryCache();

      await fetchAutosRows({ query: 'Hilux' });
      expect(apiMock.get).toHaveBeenCalledTimes(2);
    });

    it('resuelve sesenta búsquedas con una sola respuesta completa, sin almacenar sesenta consultas', async () => {
      apiMock.get.mockResolvedValue({ data: [{ id: '1', marca: 'Toyota', modelo: 'Corolla' }], total: 1 });
      for (let i = 1; i <= 60; i++) {
        const result = await fetchAutosRows({ query: `query-${i}` });
        expect(requireTestValue(result, "result").total).toBe(0);
      }
      expect(apiMock.get).toHaveBeenCalledExactlyOnceWith('/api/autos', {});
      expect(getCachedCatalogQuery()).not.toBeNull();
    });

  });

  describe('inFlightPhotos - Deduplicación Concurrente de Fotos', () => {
    it('deduplica peticiones simultáneas de fotos para el mismo auto compartiendo la promesa', async () => {
      const { promise: deferredPromise, resolve: resolvePromise } = Promise.withResolvers<{ fotos: string[] }>();

      apiMock.get.mockReturnValueOnce(deferredPromise);

      const targetId = 'car-concurrency-test';

      // Dos componentes o hooks piden fotos del mismo vehículo en el mismo microtask
      const promiseA = fetchAndCachePhotos(targetId);
      const promiseB = fetchAndCachePhotos(targetId);

      // Solo una llamada HTTP debe haberse disparado a api.get
      expect(apiMock.get).toHaveBeenCalledTimes(1);
      expect(apiMock.get).toHaveBeenCalledWith(`/api/autos/${targetId}/fotos`);

      resolvePromise({ fotos: ['https://r2.centronea.com/foto1.webp'] });

      const [photosA, photosB] = await Promise.all([promiseA, promiseB]);

      expect(photosA).toEqual(['https://r2.centronea.com/foto1.webp']);
      expect(photosB).toEqual(['https://r2.centronea.com/foto1.webp']);
      expect(getCachedPhotos(targetId)).toEqual(['https://r2.centronea.com/foto1.webp']);

      clearPhotosCache();
      expect(getCachedPhotos(targetId)).toBeNull();
    });
  });
});



it('revalida una respuesta de catálogo invalidada antes de guardar el snapshot', async () => {
  clearCatalogQueryCache();
  vi.clearAllMocks();
  const old = Promise.withResolvers<import('../../src/types/catalog.js').CatalogPage | { fotos: string[] }>();
  const fresh = { data: [{ id: 'fresh' }], total: 1, version: '200' };
  apiMock.get.mockReturnValueOnce(old.promise).mockResolvedValueOnce(fresh);
  const pending = fetchAutosRows();
  clearCatalogQueryCache();
  old.resolve({ data: [{ id: 'old' }], total: 1, version: '100' });
  expect(await pending).toEqual(fresh);
  expect(getCachedCatalogQuery()).toEqual(fresh);
  expect(saveCatalogSnapshot).toHaveBeenCalledTimes(1);
  expect(saveCatalogSnapshot).toHaveBeenCalledWith(fresh.data, 1, '200', null);
});

it('una respuesta antigua de fotos no reemplaza ni elimina la petición nueva', async () => {
  clearPhotosCache();
  vi.clearAllMocks();
  const old = Promise.withResolvers<import('../../src/types/catalog.js').CatalogPage | { fotos: string[] }>();
  const fresh = Promise.withResolvers<import('../../src/types/catalog.js').CatalogPage | { fotos: string[] }>();
  apiMock.get.mockReturnValueOnce(old.promise).mockReturnValueOnce(fresh.promise);
  const first = fetchAndCachePhotos('race');
  clearPhotosCache();
  const second = fetchAndCachePhotos('race');
  old.resolve({ fotos: ['https://example.com/old.webp'] });
  await Promise.resolve();
  await Promise.resolve();
  const third = fetchAndCachePhotos('race');
  expect(apiMock.get).toHaveBeenCalledTimes(2);
  expect(getCachedPhotos('race')).toBeNull();
  fresh.resolve({ fotos: ['https://example.com/fresh.webp'] });
  const results = await Promise.all([first, second, third]);
  expect(results).toEqual(Array(3).fill(['https://example.com/fresh.webp']));
  expect(getCachedPhotos('race')).toEqual(['https://example.com/fresh.webp']);
});

it('persiste únicamente la revisión que vino junto a los datos, sin estampar la de config', async () => {
  vi.mocked(getStoredCatalogVersion).mockReturnValue('200');
  const stale = { data: [{ id: 'old' }], total: 1, version: '100' };
  apiMock.get.mockResolvedValueOnce(stale);
  expect(await fetchAutosRows()).toEqual(stale);
  expect(getCachedCatalogQuery()).toBeNull();
  expect(saveCatalogSnapshot).not.toHaveBeenCalled();
  const fresh = { data: [{ id: 'new' }], total: 1, version: '200' };
  apiMock.get.mockResolvedValueOnce(fresh);
  await fetchAutosRows();
  expect(saveCatalogSnapshot).toHaveBeenCalledExactlyOnceWith(fresh.data, 1, '200', null);
});

it('descarta consultas cacheadas al conocer una revisión posterior', async () => {
  apiMock.get.mockResolvedValueOnce({ data: [{ id: 'old' }], total: 1, version: '100' });
  await fetchAutosRows({ query: 'Ford' });
  vi.mocked(getStoredCatalogVersion).mockReturnValue('200');
  expect(getCachedCatalogQuery({ query: 'Ford' })).toBeNull();
});

it('una respuesta tardía no hace retroceder una consulta más nueva si config todavía está atrasada', async () => {
  vi.mocked(getStoredCatalogVersion).mockReturnValue('100');
  const old = Promise.withResolvers<import('../../src/types/catalog.js').CatalogPage | { fotos: string[] }>();
  const fresh = Promise.withResolvers<import('../../src/types/catalog.js').CatalogPage | { fotos: string[] }>();
  apiMock.get.mockReturnValueOnce(old.promise).mockReturnValueOnce(fresh.promise);
  const first = fetchAutosRows();
  const second = fetchAutosRows();
  const latest = { data: [{ id: 'new' }], total: 1, version: '300' };
  fresh.resolve(latest);
  expect(await second).toEqual(latest);
  old.resolve({ data: [{ id: 'old' }], total: 1, version: '200' });
  expect(await first).toEqual(latest);
  expect(getCachedCatalogQuery()).toEqual(latest);
  expect(saveCatalogSnapshot).toHaveBeenCalledExactlyOnceWith(latest.data, 1, '300', null);
});

it('la lista de fotos expira a los cinco minutos aunque los archivos sean inmutables', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(1_000_000);
  apiMock.get.mockResolvedValueOnce({ fotos: ['https://example.com/photo.webp'], revision: '100' });
  await fetchAndCachePhotos('ttl', '100');
  vi.advanceTimersByTime(299_999);
  expect(getCachedPhotos('ttl', '100')).toEqual(['https://example.com/photo.webp']);
  vi.advanceTimersByTime(1);
  expect(getCachedPhotos('ttl', '100')).toBeNull();
});

it('una revisión distinta invalida las fotos y una respuesta atrasada no se guarda', async () => {
  apiMock.get.mockResolvedValue({ fotos: ['https://example.com/photo.webp'], revision: '100' });
  await fetchAndCachePhotos('revision', '100');
  expect(getCachedPhotos('revision', '200')).toBeNull();
  await expect(fetchAndCachePhotos('revision', '200')).rejects.toMatchObject({ code: 'STALE_PHOTO_REVISION' });
  expect(getCachedPhotos('revision')).toBeNull();
});

it('keeps the gallery across metadata edits and rejects a different ordered photo list', async () => {
  const fotos = ['https://example.com/cover.webp', 'https://example.com/interior.webp'];
  apiMock.get.mockResolvedValueOnce({ fotos, revision: '200', photoRevision: 'same-photos' })
    .mockResolvedValueOnce({ fotos, revision: '300', photoRevision: 'same-photos' });
  expect(await fetchAndCachePhotos('gallery', '100', 'same-photos')).toEqual(fotos);
  expect(getCachedPhotos('gallery', '250', 'same-photos')).toEqual(fotos);
  await expect(fetchAndCachePhotos('gallery', '300', 'changed-photos'))
    .rejects.toMatchObject({ code: 'STALE_PHOTO_REVISION' });
});

it('conserva las fotos más recientes aunque otra tarjeta siga solicitando la revisión anterior', async () => {
  const current = ['https://example.com/current.webp'];
  apiMock.get.mockResolvedValueOnce({ fotos: current, revision: '200' });
  await fetchAndCachePhotos('current', '200');
  expect(getCachedPhotos('current', '100')).toBeNull();
  apiMock.get.mockResolvedValueOnce({ fotos: ['https://example.com/previous.webp'], revision: '100' });
  await fetchAndCachePhotos('current', '100');
  expect(getCachedPhotos('current', '200')).toEqual(current);
});

it('usa el stock completo adjunto a la primera página y encuentra autos fuera de las primeras doce filas', async () => {
  const cars = Array.from({ length: 40 }, (_, index) => ({ id: String(index), marca: index === 39 ? 'Honda' : 'Ford', tipo_vehiculo: index === 39 ? 'moto' : 'auto', precio: 10000 + index }));
  apiMock.get.mockResolvedValue({ data: cars.slice(0, 12), catalogData: cars, total: 40, version: '40', exchangeRate: 1200 });
  const first = await fetchAutosRows();
  expect(requireTestValue(first, "first").data).toHaveLength(12);
  const filtered = await fetchAutosRows({ query: 'Honda', tipo_vehiculo: 'moto' });
  expect(requireTestValue(filtered, "filtered").data.map(car => car.id)).toEqual(['39']);
  expect(apiMock.get).toHaveBeenCalledExactlyOnceWith('/api/autos', {});
  expect(saveCatalogSnapshot).toHaveBeenCalledExactlyOnceWith(cars, 40, '40', 1200);
});


it('discards a malformed full catalog and still accepts historical photo and numeric representations', async () => {
  const car = { id: 1, marca: 'Ford', kilometros: '25 km', fotos: '[{"url":"/cover.webp"}]' };
  apiMock.get.mockResolvedValue({ data: [car], catalogData: [{ ...car, fotos: [5] }], total: 1, version: '10' });
  await expect(fetchAutosRows()).resolves.toBeNull();
  expect(getCachedCatalogQuery({})).toBeNull();
  expect(saveCatalogSnapshot).not.toHaveBeenCalled();

  apiMock.get.mockResolvedValue({ data: [car], total: 1, version: '10' });
  await expect(fetchAutosRows()).resolves.toMatchObject({ data: [car] });
  expect(saveCatalogSnapshot).toHaveBeenCalledWith([car], 1, '10', null);
});

it('rejects an invalid photo list before populating the vehicle cache', async () => {
  apiMock.get.mockResolvedValueOnce({ fotos: [5], revision: '10' })
    .mockResolvedValueOnce({ fotos: ['/cover.webp'], revision: '10' });
  await expect(fetchAndCachePhotos('gallery', '10')).rejects.toThrow('Respuesta inválida de las fotos');
  expect(getCachedPhotos('gallery', '10')).toBeNull();
  await expect(fetchAndCachePhotos('gallery', '10')).resolves.toEqual(['/cover.webp']);
});
