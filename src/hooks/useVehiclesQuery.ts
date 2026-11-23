import { DEFAULT_PAGE_SIZE } from '../../shared/constants.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { normalizeAutoRow, parsePositiveInteger, parseOptionalNumber } from '../lib/carNormalizer.js';
import { catalogPagination } from '../lib/catalogPagination.js';
import type { CatalogPage, InventoryFilters } from '../types/catalog.js';
import type { AutoCatalogItem } from '../types/domain.js';

/**
 * El hook coordina la vista y descarta respuestas de consultas anteriores.
 */
interface VehiclesQuery {
  filters?: InventoryFilters;
  fetcher: (filters: InventoryFilters, options?: { force?: boolean }) => Promise<CatalogPage | null>;
  defaultSortBy?: string;
  initialSnapshot?: CatalogPage | null;
  isDefaultView?: boolean;
  /** El consumidor puede rechazar la respuesta antes de publicar sus filas y totales. */
  onDataFetched?: ((result: CatalogPage | null) => boolean | void) | null;
  enabled?: boolean;
  readCachedSnapshot?: ((filters: InventoryFilters) => CatalogPage | null) | null;
  readRetainedSnapshot?: ((filters: InventoryFilters) => CatalogPage | null) | null;
}

export function useVehiclesQuery({
  filters = {},
  fetcher,
  defaultSortBy = 'price_desc',
  initialSnapshot = null,
  isDefaultView = false,
  onDataFetched = null,
  enabled = true,
  readCachedSnapshot = null,
  readRetainedSnapshot = null,
}: VehiclesQuery) {
  const requestVersionRef = useRef(0);
  const autosRef = useRef<AutoCatalogItem[]>([]);
  const autosLengthRef = useRef(0);
  const isInitialMountRef = useRef(true);

  const [startingSnapshot] = useState(() => {
    if (initialSnapshot || !enabled) return initialSnapshot;
    const initialFilters = { ...filters, sortBy: filters.sortBy ?? defaultSortBy };
    return readCachedSnapshot?.(initialFilters) ?? readRetainedSnapshot?.(initialFilters);
  });
  const [autos, setAutos] = useState<AutoCatalogItem[]>(() =>
    startingSnapshot?.data ? startingSnapshot.data.map(row => normalizeAutoRow(row)) : []
  );
  const [dataVersion, setDataVersion] = useState(startingSnapshot?.version);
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
      ...(filters.rotation ? { rotation: filters.rotation } : {}),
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
      filters.rotation,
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
    const cached = enabled ? (readCachedSnapshot?.(queryFilters) ?? readRetainedSnapshot?.(queryFilters)) : null;
    const previous = previousQuery.filters;
    const sectionChanged = previous.trash !== queryFilters.trash || previous.sold !== queryFilters.sold;
    if (cached) {
      setAutos(cached.data.map(row => normalizeAutoRow(row)));
      setDataVersion(cached.version);
      setPagination(catalogPagination(cached.total, queryFilters));
      setLoading(false);
      setIsNavigating(false);
      setError('');
    } else if (sectionChanged) {
      setAutos([]);
      setDataVersion(undefined);
      setPagination(catalogPagination(0, queryFilters));
      setLoading(enabled);
      setIsNavigating(false);
      setError('');
    } else if (!previousQuery.enabled && enabled) {
      setLoading(autos.length === 0);
    } else if (enabled) {
      setLoading(autos.length === 0);
      setIsNavigating(autos.length !== 0);
      setError('');
    }
  }

  const fetchAutos = useCallback(async ({ force = false } = {}) => {
    if (!enabled) return;
    const requestVersion = ++requestVersionRef.current;
    const isFirstFetch = isInitialMountRef.current;
    isInitialMountRef.current = false;

    const cached = readCachedSnapshot?.(queryFilters);
    if (cached && !force) {
      setAutos(cached.data.map(row => normalizeAutoRow(row)));
      setDataVersion(cached.version);
      setPagination(catalogPagination(cached.total, queryFilters));
      setLoading(false);
      setIsNavigating(false);
      setError('');
      onDataFetched?.(cached);
      return;
    }

    const retained = cached ?? readRetainedSnapshot?.(queryFilters);
    if (retained) {
      setAutos(retained.data.map(row => normalizeAutoRow(row)));
      setDataVersion(retained.version);
      setPagination(catalogPagination(retained.total, queryFilters));
      setLoading(false);
    } else if (autosLengthRef.current === 0) {
      setLoading(true);
    } else if (!isFirstFetch) {
      // Solo indicar navegación activa en cambios posteriores de filtro o paginación,
      // nunca durante la revalidación silenciosa en segundo plano (SWR) inicial.
      setIsNavigating(true);
    }
    setError('');

    try {
      const result = force ? await fetcher(queryFilters, { force: true }) : await fetcher(queryFilters);
      if (requestVersion !== requestVersionRef.current) return;
      if (onDataFetched?.(result) === false) {
        if (!retained && autosLengthRef.current === 0) setError('El catálogo se está actualizando. Probá de nuevo en unos instantes.');
        return;
      }

      const normalizedList = (result?.data || []).map(row => normalizeAutoRow(row));
      setAutos(normalizedList);
      setDataVersion(result?.version);
      setPagination(catalogPagination(result?.total ?? 0, queryFilters));
    } catch (fetchError) {
      if (requestVersion !== requestVersionRef.current) return;
      const message = fetchError instanceof Error ? fetchError.message : '';
      setError(message || 'No se pudieron cargar los vehículos.');
      if (!isDefaultView && autosLengthRef.current === 0) setAutos([]);
    } finally {
      if (requestVersion === requestVersionRef.current) {
        setLoading(false);
        setIsNavigating(false);
      }
    }
  }, [fetcher, queryFilters, isDefaultView, onDataFetched, enabled, readCachedSnapshot, readRetainedSnapshot]);

  // Retirar únicamente filas cuya salida ya fue confirmada por el servidor.
  // La reconsulta posterior completa la página y verifica filtros y totales.
  const removeAutos = useCallback((ids: ReadonlySet<string> | null) => {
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
    dataVersion,
    loading,
    isNavigating,
    error,
    pagination,
    refetch: fetchAutos,
    removeAutos,
  };
}
