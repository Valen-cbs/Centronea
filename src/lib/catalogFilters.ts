import type { CatalogFilters } from '../types/catalog.js';

export const CATALOG_ROTATION_SORT = 'mixed';
export const DEFAULT_CATALOG_FILTERS = {
  query: '',
  estado: 'Todos',
  tipo_vehiculo: '',
  sortBy: CATALOG_ROTATION_SORT,
} satisfies CatalogFilters;

/**
 * Determina si hay filtros o parámetros de ordenamiento activos en la vista de catálogo
 * que difieran del estado inicial por defecto (sin búsqueda de texto, estado 'Todos',
 * y ordenamiento automático 'mixed').
 *
 * @param {Object} [filters={}]
 * @param {string} [filters.query]
 * @param {string} [filters.estado]
 * @param {string} [filters.tipo_vehiculo]
 * @param {string} [filters.sortBy]
 * @returns {boolean}
 */
export function hasActiveCatalogFilters(filters: CatalogFilters = {}) {
  return Boolean(
    filters.query?.trim() ||
    (filters.estado && filters.estado !== DEFAULT_CATALOG_FILTERS.estado) ||
    filters.tipo_vehiculo ||
    (filters.sortBy && filters.sortBy !== DEFAULT_CATALOG_FILTERS.sortBy)
  );
}
