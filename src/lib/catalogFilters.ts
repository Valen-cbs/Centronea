import type { CatalogFilters } from '../types/catalog.js';

/**
 * Determina si hay filtros o parámetros de ordenamiento activos en la vista de catálogo
 * que difieran del estado inicial por defecto (sin búsqueda de texto, estado 'Todos',
 * y ordenamiento por mayor precio 'price_desc').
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
    (filters.estado && filters.estado !== 'Todos') ||
    filters.tipo_vehiculo ||
    (filters.sortBy && filters.sortBy !== 'price_desc')
  );
}
