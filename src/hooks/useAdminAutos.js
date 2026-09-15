import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { normalizeAutoRow } from '../lib/carImages.js';
import { parsePositiveInteger } from '../lib/carNormalizer.js';
import { api } from '../lib/apiClient.js';
import { useAutosMutations } from './useAutosMutations.js';


async function fetchAdminAutosRows(filters) {
  return api.get('/api/autos', {
    query: filters.query,
    estado: filters.estado,
    sortBy: filters.sortBy,
    page: filters.page,
    pageSize: filters.pageSize,
    minPrice: filters.minPrice,
    maxPrice: filters.maxPrice,
    photos: 'all',
  });
}

/**
 * Hook especializado para la administración de vehículos.
 * Principio GRASP: Controlador de vista protegida que combina la consulta completa
 * de fotos con las capacidades de mutación.
 */
export function useAdminAutos(filters = {}) {
  const requestVersionRef = useRef(0);
  const [autos, setAutos] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    pageSize: 12,
    total: 0,
    totalPages: 1,
    hasMore: false,
  });
  const [loading, setLoading] = useState(true);
  const [queryError, setQueryError] = useState('');

  const queryFilters = useMemo(
    () => ({
      query: filters.query?.trim() ?? '',
      estado: filters.estado ?? 'Todos',
      sortBy: filters.sortBy ?? 'published_desc',
      page: parsePositiveInteger(filters.page, 1, 100000),
      pageSize: parsePositiveInteger(filters.pageSize, 12, 100),
      minPrice: filters.minPrice,
      maxPrice: filters.maxPrice,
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
    const requestVersion = ++requestVersionRef.current;
    setLoading(true);
    setQueryError('');

    try {
      const result = await fetchAdminAutosRows(queryFilters);
      if (requestVersion !== requestVersionRef.current) return;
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
      if (requestVersion !== requestVersionRef.current) return;
      setQueryError(fetchError.message || 'No se pudieron cargar los vehículos.');
      setAutos([]);
    } finally {
      if (requestVersion === requestVersionRef.current) setLoading(false);
    }
  }, [queryFilters]);

  useEffect(() => {
    fetchAutos();
    return () => { requestVersionRef.current += 1; };
  }, [fetchAutos]);

  const {
    saving,
    mutationError,
    createAuto,
    updateAuto,
    deleteAuto,
  } = useAutosMutations(fetchAutos);

  const error = queryError || mutationError;

  return {
    autos,
    loading,
    saving,
    error,
    pagination,
    refetch: fetchAutos,
    createAuto,
    updateAuto,
    deleteAuto,
  };
}
