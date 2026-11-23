import { describe, it, expect } from 'vitest';
import { autoQuerySchema } from '../api/_schemas/autoSchemas.js';
import { hasActiveCatalogFilters } from '../src/lib/catalogFilters.js';

describe('catalogFilters - Lógica y Contratos de Filtrado y Ordenamiento del Catálogo', () => {
  const VALID_SORT_OPTIONS = [
    'price_desc',
    'price_asc',
    'year_desc',
    'year_asc',
    'published_desc',
    'created_desc',
    'created_asc',
    'published_asc',
  ];

  const VALID_ESTADOS = ['Todos', 'Nuevo', 'Usado'];

  it('valida que todas las opciones de ordenamiento de la UI estén soportadas en el esquema de API', () => {
    for (const sortBy of VALID_SORT_OPTIONS) {
      const parsed = autoQuerySchema.safeParse({ sortBy });
      expect(parsed.success).toBe(true);
      expect(parsed.data?.sortBy).toBe(sortBy);
    }
  });

  it('valida que los estados permitidos cumplan el esquema de API', () => {
    for (const estado of VALID_ESTADOS) {
      const parsed = autoQuerySchema.safeParse({ estado });
      expect(parsed.success).toBe(true);
      expect(parsed.data?.estado).toBe(estado);
    }
  });

  it('rechaza ordenamientos o estados no reconocidos', () => {
    expect(autoQuerySchema.safeParse({ sortBy: 'invalido' }).success).toBe(false);
    expect(autoQuerySchema.safeParse({ estado: 'Cualquiera' }).success).toBe(false);
  });

  it('detecta correctamente si hay filtros activos en la UI con hasActiveCatalogFilters', () => {
    expect(hasActiveCatalogFilters({ query: '', estado: 'Todos', sortBy: 'mixed' })).toBe(false);
    expect(hasActiveCatalogFilters({ query: '   ', estado: 'Todos', sortBy: 'mixed' })).toBe(false);
    expect(hasActiveCatalogFilters({ estado: 'Todos', sortBy: 'price_desc' })).toBe(true);
    expect(hasActiveCatalogFilters({ query: 'Toyota', estado: 'Todos', sortBy: 'price_desc' })).toBe(true);
    expect(hasActiveCatalogFilters({ query: '', estado: 'Nuevo', sortBy: 'price_desc' })).toBe(true);
    expect(hasActiveCatalogFilters({ query: '', estado: 'Todos', sortBy: 'year_desc' })).toBe(true);
    expect(hasActiveCatalogFilters({ tipo_vehiculo: 'moto' })).toBe(true);
    expect(hasActiveCatalogFilters({})).toBe(false);
  });

  it('aplica valores por defecto del esquema cuando los filtros no se envían', () => {
    const parsed = autoQuerySchema.parse({});
    expect(parsed.estado).toBe('Todos');
    expect(parsed.sortBy).toBe('price_desc');
    expect(parsed.page).toBe(1);
    expect(parsed.pageSize).toBe(12);
  });
});
