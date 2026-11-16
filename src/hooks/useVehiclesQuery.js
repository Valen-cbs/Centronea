import { DEFAULT_PAGE_SIZE } from '../../shared/constants.js';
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
 * @param {boolean} [params.enabled=true] - Permite suspender consultas de vistas administrativas ocultas.
 * @param {((filters: Object) => any)|null} [params.readCachedSnapshot=null] - Lectura síncrona de caché vigente al navegar.
 */
export function useVehiclesQuery({
  filters = {},
  fetcher,
  defaultSortBy = 'price_desc',
  initialSnapshot = null,
  isDefaultView = false,
  onDataFetched = null,
  enabled = true,
  readCachedSnapshot = null,
}) {
  const requestVersionRef = useRef(0);
  const autosRef = useRef([]);
  const autosLengthRef = useRef(0);
  const isInitialMountRef = useRef(true);

  const [startingSnapshot] = useState(() => initialSnapshot || (enabled
    ? readCachedSnapshot?.({ ...filters, sortBy: filters.sortBy ?? defaultSortBy }) : null));
  const [autos, setAutos] = useState(() =>
    startingSnapshot?.data ? startingSnapshot.data.map(normalizeAutoRow) : []
  );
  autosLengthRef.current = autos.length;
  autosRef.current = autos;

  const [pagination, setPagination] = useState(() => catalogPagination(startingSnapshot?.total ?? 0, {
    page: parsePositiveInteger(filters.page, 1, 100000),
    pageSize: parsePositiveInteger(filters.pageSize, DEFAULT_PAGE_SIZE, 100),
  }));
  const [loading, setLoading] = useState(() => enabled && !startingSnapshot);
  const [isNavigating, setIsNavigating] = useState(false);
  const [error, setError] = useState('');

  const queryFilters = useMemo(
    () => ({
      query: filters.query?.trim() ?? '',
      estado: filters.estado ?? 'Todos',
      ...(filters.tipo_vehiculo ? { tipo_vehiculo: filters.tipo_vehiculo } : {}),
      sortBy: filters.sortBy ?? defaultSortBy,
      page: parsePositiveInteger(filters.page, 1, 100000),
      pageSize: parsePositiveInteger(filters.pageSize, DEFAULT_PAGE_SIZE, 100),
      minPrice: parseOptionalNumber(filters.minPrice),
      maxPrice: parseOptionalNumber(filters.maxPrice),
      currency: filters.currency,
      ...(filters.photos ? { photos: filters.photos } : {}),
      ...(filters.trash ? { trash: filters.trash } : {}),
      ...(filters.sold ? { sold: filters.sold } : {}),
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
      filters.sold,
      filters.query,
      filters.sortBy,
      defaultSortBy,
    ],
  );

  // Ajustar antes del commit: una sección cacheada nunca pasa por un skeleton
  // ni muestra por un frame las filas o los totales de la sección anterior.
  const [previousQuery, setPreviousQuery] = useState({ filters: queryFilters, enabled });
  if (previousQuery.filters !== queryFilters || previousQuery.enabled !== enabled) {
    setPreviousQuery({ filters: queryFilters, enabled });
    const cached = enabled ? readCachedSnapshot?.(queryFilters) : null;
    const previous = previousQuery.filters;
    const sectionChanged = previous.trash !== queryFilters.trash || previous.sold !== queryFilters.sold;
    if (cached) {
      setAutos(cached.data.map(normalizeAutoRow));
      setPagination(catalogPagination(cached.total, queryFilters));
      setLoading(false);
      setIsNavigating(false);
      setError('');
    } else if (sectionChanged) {
      setAutos([]);
      setPagination(catalogPagination(0, queryFilters));
      setLoading(enabled);
      setIsNavigating(false);
      setError('');
    } else if (!previousQuery.enabled && enabled) {
      setLoading(autos.length === 0);
    }
  }

  const fetchAutos = useCallback(async () => {
    if (!enabled) return;
    const requestVersion = ++requestVersionRef.current;
    const isFirstFetch = isInitialMountRef.current;
    isInitialMountRef.current = false;

    const cached = readCachedSnapshot?.(queryFilters);
    if (cached) {
      setAutos(cached.data.map(normalizeAutoRow));
      setPagination(catalogPagination(cached.total, queryFilters));
      setLoading(false);
      setIsNavigating(false);
      setError('');
      onDataFetched?.(cached);
      return;
    }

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
  }, [fetcher, queryFilters, isDefaultView, onDataFetched, enabled, readCachedSnapshot]);

  // Retirar únicamente filas cuya salida ya fue confirmada por el servidor.
  // La reconsulta posterior completa la página y verifica filtros y totales.
  const removeAutos = useCallback((ids) => {
    const removed = ids == null ? autosRef.current : autosRef.current.filter(auto => ids.has(String(auto.id)));
    if (!removed.length && ids != null) return;
    const removedIds = new Set(removed.map(auto => String(auto.id)));
    const remaining = autosRef.current.filter(auto => !removedIds.has(String(auto.id)));
    autosRef.current = remaining;
    setAutos(remaining);
    setPagination(previous => catalogPagination(ids == null ? 0 : Math.max(0, previous.total - removed.length), previous));
  }, []);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      setIsNavigating(false);
      return;
    }
    fetchAutos();
    return () => { requestVersionRef.current += 1; };
  }, [fetchAutos, enabled]);

  return {
    autos,
    loading,
    isNavigating,
    error,
    pagination,
    refetch: fetchAutos,
    removeAutos,
  };
}
