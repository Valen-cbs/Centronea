import { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { normalizeAutoRow } from '../lib/carImages.js';
import { parsePositiveInteger, parseOptionalNumber } from '../lib/carNormalizer.js';
import { fetchAutosRows } from '../services/catalogService.js';
import { catalogPagination } from '../lib/catalogPagination.js';

// Compatibilidad con consumidores anteriores del módulo.
export { fetchAutosRows, fetchAutoPhotosById, getCachedPhotos, fetchAndCachePhotos } from '../services/catalogService.js';

import { readCatalogSnapshot, saveCatalogSnapshot } from '../lib/catalogCache.js';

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

  // Inicialización instantánea con caché local (0ms en visitas recurrentes o retroceso)
  // Se evalúa de manera perezosa una sola vez en el montaje inicial.
  const [initialCache] = useState(() => (isDefaultView ? readCatalogSnapshot() : null));

  const [autos, setAutos] = useState(() =>
    initialCache?.data ? initialCache.data.map(normalizeAutoRow) : []
  );
  const [pagination, setPagination] = useState(() => ({
    page: 1,
    pageSize: 12,
    total: initialCache?.total ?? 0,
    totalPages: initialCache?.total ? Math.max(1, Math.ceil(initialCache.total / 12)) : 1,
    hasMore: false,
  }));
  const [loading, setLoading] = useState(() => !initialCache);
  const [error, setError] = useState('');

  const requestVersionRef = useRef(0);

  const autosLengthRef = useRef(autos.length);
  autosLengthRef.current = autos.length;

  const queryFilters = useMemo(
    () => ({
      query: filters.query?.trim() ?? '',
      estado: filters.estado ?? 'Todos',
      sortBy: filters.sortBy ?? 'price_desc',
      page: parsePositiveInteger(filters.page, 1, 100000),
      pageSize: parsePositiveInteger(filters.pageSize, 12, 100),
      minPrice: parseOptionalNumber(filters.minPrice),
      maxPrice: parseOptionalNumber(filters.maxPrice),
      currency: filters.currency,
    }),
    [
      filters.currency,
      filters.estado,
      filters.maxPrice,
      filters.minPrice,
      filters.page,
      filters.pageSize,
      filters.query,
      filters.sortBy,
    ],
  );

  const fetchAutos = useCallback(async () => {
    const requestVersion = ++requestVersionRef.current;
    // Si ya tenemos vehículos en memoria (por caché inicial o render previo), no mostramos el skeleton
    if (autosLengthRef.current === 0 || !isDefaultView) {
      setLoading(true);
    }
    setError('');

    try {
      const result = await fetchAutosRows(queryFilters);
      if (requestVersion !== requestVersionRef.current) return;

      const normalizedList = (result.data || []).map(normalizeAutoRow);
      setAutos(normalizedList);
      setPagination(catalogPagination(result.total, queryFilters));

      // Guardar en caché local si es la vista principal por defecto
      if (isDefaultView && Array.isArray(result.data)) {
        saveCatalogSnapshot(result.data, result.total);
      }
    } catch (fetchError) {
      if (requestVersion !== requestVersionRef.current) return;
      setError(fetchError.message || 'No se pudieron cargar los vehículos.');
      if (!isDefaultView) setAutos([]);
    } finally {
      if (requestVersion === requestVersionRef.current) setLoading(false);
    }
  }, [queryFilters, isDefaultView]);

  useEffect(() => {
    fetchAutos();
    return () => { requestVersionRef.current += 1; };
  }, [fetchAutos]);

  return {
    autos,
    loading,
    error,
    pagination,
    refetch: fetchAutos,
  };
}
