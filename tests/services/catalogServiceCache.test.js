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

vi.mock('../../src/lib/catalogCache.js', () => ({
  saveCatalogSnapshot: vi.fn(),
}));

import { saveCatalogSnapshot } from '../../src/lib/catalogCache.js';

import {
  fetchAutosRows,
  getCachedCatalogQuery,
  clearCatalogQueryCache,
  fetchAndCachePhotos,
  getCachedPhotos,
  clearPhotosCache,
} from '../../src/services/catalogService.js';

describe('catalogServiceCache - Memoria, TTL, Desalojo y Concurrencia', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearCatalogQueryCache();
    clearPhotosCache();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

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
      expect(res1.total).toBe(1);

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
      expect(res3.total).toBe(1);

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

    it('desaloja la consulta más antigua cuando supera el límite de 60 entradas', async () => {
      apiMock.get.mockResolvedValue({
        data: [],
        total: 0,
      });

      // Llenar la caché con 60 consultas diferentes
      for (let i = 1; i <= 60; i++) {
        await fetchAutosRows({ query: `query-${i}` });
      }

      // La query-1 debe estar presente en caché
      expect(getCachedCatalogQuery({ query: 'query-1' })).not.toBeNull();

      // Insertar la consulta 61: debe forzar el desalojo de la entrada más antigua (query-1)
      await fetchAutosRows({ query: 'query-61' });

      expect(getCachedCatalogQuery({ query: 'query-1' })).toBeNull();
      expect(getCachedCatalogQuery({ query: 'query-61' })).not.toBeNull();
    });
  });

  describe('inFlightPhotos - Deduplicación Concurrente de Fotos', () => {
    it('deduplica peticiones simultáneas de fotos para el mismo auto compartiendo la promesa', async () => {
      let resolvePromise;
      const deferredPromise = new Promise((resolve) => {
        resolvePromise = resolve;
      });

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

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

it('revalida una respuesta de catálogo invalidada antes de guardar el snapshot', async () => {
  clearCatalogQueryCache();
  vi.clearAllMocks();
  const old = deferred();
  const fresh = { data: [{ id: 'fresh' }], total: 1 };
  apiMock.get.mockReturnValueOnce(old.promise).mockResolvedValueOnce(fresh);
  const pending = fetchAutosRows();
  clearCatalogQueryCache();
  old.resolve({ data: [{ id: 'old' }], total: 1 });
  expect(await pending).toEqual(fresh);
  expect(getCachedCatalogQuery()).toEqual(fresh);
  expect(saveCatalogSnapshot).toHaveBeenCalledTimes(1);
  expect(saveCatalogSnapshot).toHaveBeenCalledWith(fresh.data, 1);
});

it('una respuesta antigua de fotos no reemplaza ni elimina la petición nueva', async () => {
  clearPhotosCache();
  vi.clearAllMocks();
  const old = deferred();
  const fresh = deferred();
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
