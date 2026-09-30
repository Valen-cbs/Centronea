import { useCallback, useEffect, useRef, useState } from 'react';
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
    const inMemory = getCachedCatalogQuery(filters.v ? { v: filters.v } : {});
    if (inMemory && Array.isArray(inMemory.data) && Number.isFinite(inMemory.total)) {
      return inMemory;
    }
    return readCatalogSnapshot();
  });

  // Las visitas públicas utilizan la URL limpia "/api/autos" para aprovechar al máximo
  // la caché Edge CDN de Vercel (SWR en ~20ms). No inyectamos parámetros de versión dinámicos
  // que obligarían a consultar Neon DB en frío (2-3s de espera innecesaria).
  const effectiveFilters = filters;

  const handleDataFetched = useCallback(
    (result) => {
      if (isDefaultView && Array.isArray(result?.data)) {
        saveCatalogSnapshot(result.data, result.total, activeVersion);
      }
    },
    [isDefaultView, activeVersion],
  );

  const queryResult = useVehiclesQuery({
    filters: effectiveFilters,
    fetcher: fetchAutosRows,
    defaultSortBy: 'price_desc',
    initialSnapshot,
    isDefaultView,
    onDataFetched: handleDataFetched,
  });

  const { refetch } = queryResult;
  const lastKnownVersionRef = useRef(activeVersion);

  useEffect(() => {
    if (activeVersion && lastKnownVersionRef.current && String(activeVersion) !== String(lastKnownVersionRef.current)) {
      lastKnownVersionRef.current = activeVersion;
      refetch();
    } else if (activeVersion && !lastKnownVersionRef.current) {
      lastKnownVersionRef.current = activeVersion;
    }
  }, [activeVersion, refetch]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleVersionEvent = (e) => {
      const newVersion = e.detail?.version;
      if (newVersion && String(newVersion) !== String(lastKnownVersionRef.current)) {
        lastKnownVersionRef.current = newVersion;
        refetch();
      }
    };
    window.addEventListener('centronea:catalog-version-changed', handleVersionEvent);
    return () => window.removeEventListener('centronea:catalog-version-changed', handleVersionEvent);
  }, [refetch]);

  return queryResult;
}
