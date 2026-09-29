import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { normalizeAutoRow, parsePositiveInteger, parseOptionalNumber } from '../lib/carNormalizer.js';
import { catalogPagination } from '../lib/catalogPagination.js';

/**
 * useVehiclesQuery - Hook base de alta cohesión para consulta paginada y filtrada de vehículos.
 * Aísla el ciclo de vida de peticiones de red, protección anti race-conditions y normalización de entidades.
 *
 * @param {Object} params
 * @param {Object} params.filters - Filtros actuales (query, estado, sortBy, page, pageSize, minPrice, maxPrice, currency).
 * @param {(filters: Object) => Promise<{ data: any[], total: number }>} params.fetcher - Función de consulta de red.
 * @param {string} [params.defaultSortBy='price_desc'] - Criterio de orden por defecto.
 * @param {Object|null} [params.initialSnapshot=null] - Snapshot inicial para renderizado instantáneo (caché).
 * @param {boolean} [params.isDefaultView=false] - Indica si es la vista pública principal por defecto.
 * @param {(result: { data: any[], total: number }) => void} [params.onDataFetched=null] - Callback ejecutado tras carga exitosa.
 */
export function useVehiclesQuery({
  filters = {},
  fetcher,
  defaultSortBy = 'price_desc',
  initialSnapshot = null,
  isDefaultView = false,
  onDataFetched = null,
}) {
  const requestVersionRef = useRef(0);
  const autosLengthRef = useRef(0);
  const isInitialMountRef = useRef(true);

  const [autos, setAutos] = useState(() =>
    initialSnapshot?.data ? initialSnapshot.data.map(normalizeAutoRow) : []
  );
  autosLengthRef.current = autos.length;

  const [pagination, setPagination] = useState(() => ({
    page: 1,
    pageSize: 12,
    total: initialSnapshot?.total ?? 0,
    totalPages: initialSnapshot?.total ? Math.max(1, Math.ceil(initialSnapshot.total / 12)) : 1,
    hasMore: false,
  }));
  const [loading, setLoading] = useState(() => !initialSnapshot);
  const [isNavigating, setIsNavigating] = useState(false);
  const [error, setError] = useState('');

  const prevTrashRef = useRef(filters.trash);
  useEffect(() => {
    if (prevTrashRef.current !== filters.trash) {
      prevTrashRef.current = filters.trash;
      setAutos([]);
      setPagination({
        page: 1,
        pageSize: 12,
        total: 0,
        totalPages: 1,
        hasMore: false,
      });
      setLoading(true);
    }
  }, [filters.trash]);

  const queryFilters = useMemo(
    () => ({
      query: filters.query?.trim() ?? '',
      estado: filters.estado ?? 'Todos',
      ...(filters.tipo_vehiculo ? { tipo_vehiculo: filters.tipo_vehiculo } : {}),
      sortBy: filters.sortBy ?? defaultSortBy,
      page: parsePositiveInteger(filters.page, 1, 100000),
      pageSize: parsePositiveInteger(filters.pageSize, 12, 100),
      minPrice: parseOptionalNumber(filters.minPrice),
      maxPrice: parseOptionalNumber(filters.maxPrice),
      currency: filters.currency,
      ...(filters.photos ? { photos: filters.photos } : {}),
      ...(filters.trash ? { trash: filters.trash } : {}),
      ...(filters.v ? { v: filters.v } : {}),
    }),
    [
      filters.currency,
      filters.estado,
      filters.tipo_vehiculo,
      filters.maxPrice,
      filters.minPrice,
      filters.page,
      filters.pageSize,
      filters.photos,
      filters.trash,
      filters.v,
      filters.query,
      filters.sortBy,
      defaultSortBy,
    ],
  );

  const fetchAutos = useCallback(async () => {
    const requestVersion = ++requestVersionRef.current;
    const isFirstFetch = isInitialMountRef.current;
    isInitialMountRef.current = false;

    if (autosLengthRef.current === 0) {
      setLoading(true);
    } else if (!isFirstFetch) {
      // Solo indicar navegación activa en cambios posteriores de filtro o paginación,
      // nunca durante la revalidación silenciosa en segundo plano (SWR) inicial.
      setIsNavigating(true);
    }
    setError('');

    try {
      const result = await fetcher(queryFilters);
      if (requestVersion !== requestVersionRef.current) return;

      const normalizedList = (result?.data || []).map(normalizeAutoRow);
      setAutos(normalizedList);
      setPagination(catalogPagination(result?.total ?? 0, queryFilters));

      if (onDataFetched) {
        onDataFetched(result);
      }
    } catch (fetchError) {
      if (requestVersion !== requestVersionRef.current) return;
      setError(fetchError.message || 'No se pudieron cargar los vehículos.');
      if (!isDefaultView && autosLengthRef.current === 0) setAutos([]);
    } finally {
      if (requestVersion === requestVersionRef.current) {
        setLoading(false);
        setIsNavigating(false);
      }
    }
  }, [fetcher, queryFilters, isDefaultView, onDataFetched]);

  useEffect(() => {
    fetchAutos();
    return () => { requestVersionRef.current += 1; };
  }, [fetchAutos]);

  return {
    autos,
    loading,
    isNavigating,
    error,
    pagination,
    refetch: fetchAutos,
  };
}
