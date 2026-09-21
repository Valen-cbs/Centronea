import { useCallback, useState } from 'react';
import { parseOptionalNumber } from '../lib/carNormalizer.js';
import { fetchAutosRows, getCachedCatalogQuery } from '../services/catalogService.js';
import { readCatalogSnapshot, saveCatalogSnapshot } from '../lib/catalogCache.js';
import { useVehiclesQuery } from './useVehiclesQuery.js';

/**
 * Hook para el catálogo público de vehículos.
 * Muestra el último snapshot disponible mientras revalida los datos de la API.
 */
export function useAutosCatalog(filters = {}) {
  const isDefaultView =
    !filters.query?.trim() &&
    (!filters.estado || filters.estado === 'Todos') &&
    (!filters.sortBy || filters.sortBy === 'price_desc') &&
    (!filters.page || Number(filters.page) === 1) &&
    (!filters.pageSize || Number(filters.pageSize) === 12) &&
    parseOptionalNumber(filters.minPrice) === null &&
    parseOptionalNumber(filters.maxPrice) === null &&
    !filters.currency;

  const [initialSnapshot] = useState(() => {
    if (!isDefaultView) return null;
    const inMemory = getCachedCatalogQuery({});
    if (inMemory && Array.isArray(inMemory.data) && Number.isFinite(inMemory.total)) {
      return inMemory;
    }
    return readCatalogSnapshot();
  });

  const handleDataFetched = useCallback(
    (result) => {
      if (isDefaultView && Array.isArray(result?.data)) {
        saveCatalogSnapshot(result.data, result.total);
      }
    },
    [isDefaultView],
  );

  return useVehiclesQuery({
    filters,
    fetcher: fetchAutosRows,
    defaultSortBy: 'price_desc',
    initialSnapshot,
    isDefaultView,
    onDataFetched: handleDataFetched,
  });
}
