import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  readCatalogSnapshot,
  saveCatalogSnapshot,
  clearCatalogSnapshot,
  saveCatalogVersion,
  getStoredCatalogVersion,
} from '../src/lib/catalogCache.js';

describe('catalogCache - Caché de Sesión del Catálogo de Portada (SWR Client)', () => {
  let mockStorage = {};

  beforeEach(() => {
    mockStorage = {};
    const fakeStorage = {
      getItem: vi.fn((key) => mockStorage[key] ?? null),
      setItem: vi.fn((key, value) => {
        mockStorage[key] = String(value);
      }),
      removeItem: vi.fn((key) => {
        delete mockStorage[key];
      }),
    };

    vi.stubGlobal('window', {
      localStorage: fakeStorage,
      sessionStorage: fakeStorage,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('conserva la versión más nueva ante una actualización tardía', () => {
    saveCatalogVersion('300');
    saveCatalogVersion('200');
    expect(getStoredCatalogVersion()).toBe('300');
    saveCatalogVersion('400');
    expect(getStoredCatalogVersion()).toBe('400');
  });

  it('retorna null si no hay snapshot almacenado', () => {
    expect(readCatalogSnapshot()).toBeNull();
  });

  it('guarda y recupera un snapshot válido dentro de la ventana de 24 horas', () => {
    const cars = [{ id: '1', marca: 'Toyota', modelo: 'Corolla' }];
    saveCatalogSnapshot(cars, 1);

    const snapshot = readCatalogSnapshot();
    expect(snapshot).not.toBeNull();
    expect(snapshot.data).toEqual(cars);
    expect(snapshot.total).toBe(1);
    expect(typeof snapshot.timestamp).toBe('number');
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
    expect(snapshot.data).toEqual(cars);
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
});

