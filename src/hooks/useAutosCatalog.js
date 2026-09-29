import { useCallback, useMemo, useState } from 'react';
import { parseOptionalNumber } from '../lib/carNormalizer.js';
import { fetchAutosRows, getCachedCatalogQuery } from '../services/catalogService.js';
import { readCatalogSnapshot, saveCatalogSnapshot, getStoredCatalogVersion } from '../lib/catalogCache.js';
import { useVehiclesQuery } from './useVehiclesQuery.js';
import { useConfig } from '../contexts/ConfigContext.jsx';

/**
 * Hook para el catálogo público de vehículos.
 * Muestra el último snapshot disponible mientras revalida los datos de la API.
 */
export function useAutosCatalog(filters = {}) {
  const { catalogVersion } = useConfig() || {};
  const activeVersion = catalogVersion || getStoredCatalogVersion();

  const isDefaultView =
    !filters.query?.trim() &&
    (!filters.estado || filters.estado === 'Todos') &&
    !filters.tipo_vehiculo &&
    (!filters.sortBy || filters.sortBy === 'price_desc') &&
    (!filters.page || Number(filters.page) === 1) &&
    (!filters.pageSize || Number(filters.pageSize) === 12) &&
    parseOptionalNumber(filters.minPrice) === null &&
    parseOptionalNumber(filters.maxPrice) === null &&
    !filters.currency;

  const [initialSnapshot] = useState(() => {
    if (!isDefaultView) return null;
    const inMemory = getCachedCatalogQuery(activeVersion ? { v: activeVersion } : {});
    if (inMemory && Array.isArray(inMemory.data) && Number.isFinite(inMemory.total)) {
      return inMemory;
    }
    return readCatalogSnapshot();
  });

  const effectiveFilters = useMemo(() => {
    if (activeVersion && !filters.v) {
      return { ...filters, v: activeVersion };
    }
    return filters;
  }, [filters, activeVersion]);

  const handleDataFetched = useCallback(
    (result) => {
      if (isDefaultView && Array.isArray(result?.data)) {
        saveCatalogSnapshot(result.data, result.total, activeVersion);
      }
    },
    [isDefaultView, activeVersion],
  );

  return useVehiclesQuery({
    filters: effectiveFilters,
    fetcher: fetchAutosRows,
    defaultSortBy: 'price_desc',
    initialSnapshot,
    isDefaultView,
    onDataFetched: handleDataFetched,
  });
}
