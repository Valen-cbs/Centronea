import { useCallback, useEffect, useMemo, useState } from 'react';
import { normalizeAutoRow, normalizeCarPhotos } from '../lib/carImages.js';
import { api } from '../lib/apiClient.js';
import { parseOptionalNumber } from '../lib/priceUtils.js';

function parsePositiveInteger(value, fallback, max) {
  const parsedValue = Number.parseInt(value, 10);
  if (!Number.isFinite(parsedValue) || parsedValue < 1) {
    return fallback;
  }
  return Math.min(parsedValue, max);
}

export async function fetchAutosRows(filters) {
  return api.get('/api/autos', {
    query: filters.query,
    estado: filters.estado,
    sortBy: filters.sortBy,
    page: filters.page,
    pageSize: filters.pageSize,
    minPrice: filters.minPrice,
    maxPrice: filters.maxPrice,
  });
}

export async function fetchAutoPhotosById(id) {
  const result = await api.get(`/api/autos/${id}/fotos`);
  return normalizeCarPhotos(result.fotos);
}

/**
 * Hook para el catálogo público de vehículos.
 * Principio SRP / GRASP: Controlador especializado únicamente en lectura, filtrado y paginación.
 */
export function useAutosCatalog(filters = {}) {
  const [autos, setAutos] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    pageSize: 12,
    total: 0,
    totalPages: 1,
    hasMore: false,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const queryFilters = useMemo(
    () => ({
      query: filters.query?.trim() ?? '',
      estado: filters.estado ?? 'Todos',
      sortBy: filters.sortBy ?? 'price_desc',
      page: parsePositiveInteger(filters.page, 1, 100000),
      pageSize: parsePositiveInteger(filters.pageSize, 12, 100),
      minPrice: parseOptionalNumber(filters.minPrice),
      maxPrice: parseOptionalNumber(filters.maxPrice),
    }),
    [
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
    setLoading(true);
    setError('');

    try {
      const result = await fetchAutosRows(queryFilters);
      const totalPages = Math.max(1, Math.ceil(result.total / queryFilters.pageSize));

      setAutos((result.data || []).map(normalizeAutoRow));
      setPagination({
        page: queryFilters.page,
        pageSize: queryFilters.pageSize,
        total: result.total,
        totalPages,
        hasMore: queryFilters.page < totalPages,
      });
    } catch (fetchError) {
      setError(fetchError.message || 'No se pudieron cargar los vehículos.');
      setAutos([]);
    } finally {
      setLoading(false);
    }
  }, [queryFilters]);

  useEffect(() => {
    fetchAutos();
  }, [fetchAutos]);

  return {
    autos,
    loading,
    error,
    pagination,
    refetch: fetchAutos,
  };
}
