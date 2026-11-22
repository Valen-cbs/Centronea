import { requireTestValue } from './helpers/requireTestValue.js';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  readCatalogSnapshot,
  saveCatalogSnapshot,
  clearCatalogSnapshot,
  saveCatalogVersion,
  getStoredCatalogVersion,
  saveCachedDetail,
  getCachedDetail,
  clearAutoDetailCache,
} from '../src/lib/catalogCache.js';
import { api } from '../src/lib/apiClient.js';
import { fetchAutosRows, fetchAndCachePhotos, getCachedCatalogQuery, getCachedPhotos,
  clearCatalogQueryCache, clearPhotosCache } from '../src/services/catalogService.js';
import { invalidateCatalogCaches } from '../src/services/catalogInvalidation.js';

describe('catalogCache - Caché de Sesión del Catálogo de Portada (SWR Client)', () => {
  let mockStorage: Record<string, string> = {};

  beforeEach(() => {
    mockStorage = {};
    const fakeStorage: Record<string, unknown> = {
      getItem: vi.fn((key: string) => mockStorage[key] ?? null),
      setItem: vi.fn((key: string, value: string) => {
        mockStorage[key] = String(value);
        fakeStorage[key] = String(value);
      }),
      removeItem: vi.fn((key: string) => {
        delete mockStorage[key];
        delete fakeStorage[key];
      }),
    };

    vi.stubGlobal('window', {
      localStorage: fakeStorage,
      sessionStorage: fakeStorage,
    });
    vi.stubGlobal('sessionStorage', fakeStorage);
    clearAutoDetailCache();
    clearCatalogQueryCache();
    clearPhotosCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('conserva la versión más nueva ante una actualización tardía', () => {
    saveCatalogVersion('300');
    saveCatalogVersion('200');
    expect(getStoredCatalogVersion()).toBe('300');
    saveCatalogVersion('400');
    expect(getStoredCatalogVersion()).toBe('400');
  });

  it('compara revisiones numéricas sin perder precisión por encima del límite de Number', () => {
    saveCatalogVersion('10000000000000000002');
    saveCatalogVersion('10000000000000000001');
    expect(getStoredCatalogVersion()).toBe('10000000000000000002');
  });

  it('conserva un snapshot legado para SWR sin estamparle una revisión conocida posterior', () => {
    saveCatalogSnapshot([{ id: 'legacy' }], 1);
    saveCatalogVersion('200');
    expect(readCatalogSnapshot()).toMatchObject({ data: [{ id: 'legacy' }], version: null });
    saveCatalogSnapshot([{ id: 'late-unknown' }], 1);
    expect(readCatalogSnapshot()).toMatchObject({ data: [{ id: 'legacy' }], version: null });
  });

  it('no reemplaza el snapshot por una respuesta anterior a la revisión conocida', () => {
    saveCatalogVersion('200');
    saveCatalogSnapshot([{ id: 'new' }], 1, '200');
    saveCatalogSnapshot([{ id: 'old' }], 1, '100');
    expect(readCatalogSnapshot()).toMatchObject({ data: [{ id: 'new' }], version: '200' });
  });

  it('no retrocede la revisión del snapshot aunque config todavía vaya por detrás', () => {
    saveCatalogVersion('100');
    saveCatalogSnapshot([{ id: 'new' }], 1, '300');
    saveCatalogSnapshot([{ id: 'old' }], 1, '200');
    expect(readCatalogSnapshot()).toMatchObject({ data: [{ id: 'new' }], version: '300' });
  });

  it('retorna null si no hay snapshot almacenado', () => {
    expect(readCatalogSnapshot()).toBeNull();
  });

  it('guarda y recupera un snapshot válido dentro de la ventana de 24 horas', () => {
    const cars = [{ id: '1', marca: 'Toyota', modelo: 'Corolla' }];
    saveCatalogSnapshot(cars, 1);

    const snapshot = readCatalogSnapshot();
    expect(snapshot).not.toBeNull();
    expect(requireTestValue(snapshot, "snapshot").data).toEqual(cars);
    expect(requireTestValue(snapshot, "snapshot").total).toBe(1);
    expect(typeof requireTestValue(snapshot, "snapshot").timestamp).toBe('number');
  });

  it('recupera un snapshot válido guardado hace varias horas dentro de las 24 horas', () => {
    const cars = [{ id: '1', marca: 'Toyota', modelo: 'Corolla' }];
    const pastTime = Date.now() - 3600000; // 1 hora atrás (< 24h)
    mockStorage['centronea_default_catalog_cache_v3'] = JSON.stringify({
      data: cars,
      total: 1,
      timestamp: pastTime,
    });

    const snapshot = readCatalogSnapshot();
    expect(snapshot).not.toBeNull();
    expect(requireTestValue(snapshot, "snapshot").data).toEqual(cars);
  });

  it('expira y retorna null si el snapshot tiene más de 24 horas', () => {
    const cars = [{ id: '1', marca: 'Toyota', modelo: 'Corolla' }];
    const expiredTime = Date.now() - 90000000; // > 24 horas (90_000_000 ms)
    mockStorage['centronea_default_catalog_cache_v3'] = JSON.stringify({
      data: cars,
      total: 1,
      timestamp: expiredTime,
    });

    expect(readCatalogSnapshot()).toBeNull();
  });

  it('clearCatalogSnapshot elimina la clave de caché', () => {
    saveCatalogSnapshot([{ id: '1' }], 1);
    expect(readCatalogSnapshot()).not.toBeNull();

    clearCatalogSnapshot();
    expect(readCatalogSnapshot()).toBeNull();
    expect(mockStorage['centronea_default_catalog_cache_v3']).toBeUndefined();
  });

  it('maneja de forma defensiva errores al parsear JSON corrupto', () => {
    mockStorage['centronea_default_catalog_cache_v3'] = '{ json-corrupto ';
    expect(readCatalogSnapshot()).toBeNull();
  });

  it('maneja de forma defensiva snapshots con estructura inválida (no array)', () => {
    mockStorage['centronea_default_catalog_cache_v3'] = JSON.stringify({
      data: 'no-es-array',
      total: 10,
      timestamp: Date.now(),
    });
    expect(readCatalogSnapshot()).toBeNull();
  });

  it('guarda y recupera la versión de catálogo en almacenamiento', () => {
    expect(getStoredCatalogVersion()).toBeNull();
    saveCatalogVersion('1742948250000');
    expect(getStoredCatalogVersion()).toBe('1742948250000');
  });

  it('invalida el snapshot si la versión guardada difiere de la versión del snapshot', () => {
    saveCatalogVersion('v1');
    saveCatalogSnapshot([{ id: '1', marca: 'Fiat' }], 1, 'v1');
    expect(readCatalogSnapshot()).not.toBeNull();

    // Se bumpela versión del catálogo tras una mutación
    saveCatalogVersion('v2');
    expect(readCatalogSnapshot()).toBeNull();
  });

  it('expira el detalle a los cinco minutos y comprueba la revisión del vehículo', () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    const row = { id: 'car', revision: '100' };
    saveCachedDetail('car', row);
    vi.advanceTimersByTime(299_999);
    expect(getCachedDetail('car', '100')).toEqual(row);
    vi.advanceTimersByTime(1);
    expect(getCachedDetail('car')).toBeNull();
    saveCachedDetail('car', row);
    expect(getCachedDetail('car', '200')).toBeNull();
    expect(getCachedDetail('car')).toBeNull();
  });

  it('limpia memoria y almacenamiento de detalles en una invalidación administrativa', () => {
    saveCachedDetail('car', { id: 'car', revision: '100' });
    expect(mockStorage.centronea_auto_detail_car).toBeDefined();
    clearAutoDetailCache();
    expect(getCachedDetail('car')).toBeNull();
    expect(mockStorage.centronea_auto_detail_car).toBeUndefined();
  });

  it('notifica la revisión solo después de vaciar todas las cachés anteriores', async () => {
    saveCatalogVersion('100', { notify: false });
    saveCatalogSnapshot([{ id: 'car' }], 1, '100');
    saveCachedDetail('car', { id: 'car', revision: '100' });
    vi.spyOn(api, 'get').mockResolvedValueOnce({ data: [{ id: 'car' }], total: 1, version: '100' })
      .mockResolvedValueOnce({ fotos: ['https://example.com/car.webp'], revision: '100' });
    await fetchAutosRows({ query: 'Ford' });
    await fetchAndCachePhotos('car', '100');
    window.dispatchEvent = vi.fn((event: Event) => {
      if (!(event instanceof CustomEvent)) throw new Error('Expected a catalog change event');
      expect(event.detail).toEqual({ version: '200', invalidated: true });
      expect(getStoredCatalogVersion()).toBe('200');
      expect(readCatalogSnapshot()).toBeNull();
      expect(getCachedCatalogQuery({ query: 'Ford' })).toBeNull();
      expect(getCachedDetail('car')).toBeNull();
      expect(getCachedPhotos('car')).toBeNull();
      return true;
    });
    invalidateCatalogCaches('200');
    expect(window.dispatchEvent).toHaveBeenCalledOnce();
  });
});

it('mantiene la ficha completa cuando se piden fotos de una revisión anterior', () => {
  const detail = { id: 'current-detail', revision: '200', fotos: ['https://example.com/current.webp'] };
  saveCachedDetail(detail.id, detail);
  expect(getCachedPhotos(detail.id, '100')).toBeNull();
  expect(getCachedDetail(detail.id)).toEqual(detail);
  clearAutoDetailCache(detail.id);
});
