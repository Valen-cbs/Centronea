import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  readCatalogSnapshot,
  saveCatalogSnapshot,
  clearCatalogSnapshot,
} from '../src/lib/catalogCache.js';

describe('catalogCache - Caché de Sesión del Catálogo de Portada (SWR Client)', () => {
  let mockStorage = {};

  beforeEach(() => {
    mockStorage = {};
    const fakeSessionStorage = {
      getItem: vi.fn((key) => mockStorage[key] ?? null),
      setItem: vi.fn((key, value) => {
        mockStorage[key] = String(value);
      }),
      removeItem: vi.fn((key) => {
        delete mockStorage[key];
      }),
    };

    vi.stubGlobal('window', {
      sessionStorage: fakeSessionStorage,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('retorna null si no hay snapshot almacenado', () => {
    expect(readCatalogSnapshot()).toBeNull();
  });

  it('guarda y recupera un snapshot válido dentro de la ventana de 60 segundos', () => {
    const cars = [{ id: '1', marca: 'Toyota', modelo: 'Corolla' }];
    saveCatalogSnapshot(cars, 1);

    const snapshot = readCatalogSnapshot();
    expect(snapshot).not.toBeNull();
    expect(snapshot.data).toEqual(cars);
    expect(snapshot.total).toBe(1);
    expect(typeof snapshot.timestamp).toBe('number');
  });

  it('expira y retorna null si el snapshot tiene más de 60 segundos', () => {
    const cars = [{ id: '1', marca: 'Toyota', modelo: 'Corolla' }];
    const expiredTime = Date.now() - 65000; // 65 segundos atrás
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
});

