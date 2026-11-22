import { describe, it, expect } from 'vitest';
import { catalogPagination } from '../src/lib/catalogPagination.js';

describe('catalogPagination - Cálculo y Límites de Paginación', () => {
  it('garantiza al menos 1 página para inventario vacío (total = 0)', () => {
    const result = catalogPagination(0, { page: 1, pageSize: 12 });
    expect(result).toEqual({
      page: 1,
      pageSize: 12,
      total: 0,
      totalPages: 1,
      hasMore: false,
    });
  });

  it('calcula correctamente cuando total es menor al pageSize', () => {
    const result = catalogPagination(5, { page: 1, pageSize: 12 });
    expect(result).toEqual({
      page: 1,
      pageSize: 12,
      total: 5,
      totalPages: 1,
      hasMore: false,
    });
  });

  it('calcula páginas exactas cuando el total es múltiplo del pageSize', () => {
    const page1 = catalogPagination(24, { page: 1, pageSize: 12 });
    expect(page1.totalPages).toBe(2);
    expect(page1.hasMore).toBe(true);

    const page2 = catalogPagination(24, { page: 2, pageSize: 12 });
    expect(page2.totalPages).toBe(2);
    expect(page2.hasMore).toBe(false);
  });

  it('calcula páginas redondeando hacia arriba cuando no es múltiplo', () => {
    const page1 = catalogPagination(25, { page: 1, pageSize: 12 });
    expect(page1.totalPages).toBe(3);
    expect(page1.hasMore).toBe(true);

    const page2 = catalogPagination(25, { page: 2, pageSize: 12 });
    expect(page2.hasMore).toBe(true);

    const page3 = catalogPagination(25, { page: 3, pageSize: 12 });
    expect(page3.hasMore).toBe(false);
  });

  it('maneja peticiones donde page supera el totalPages', () => {
    const outOfBounds = catalogPagination(10, { page: 5, pageSize: 12 });
    expect(outOfBounds.totalPages).toBe(1);
    expect(outOfBounds.hasMore).toBe(false);
  });
});

