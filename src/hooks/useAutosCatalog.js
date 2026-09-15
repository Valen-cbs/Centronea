import { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { normalizeAutoRow, normalizeCarPhotos } from '../lib/carImages.js';
import { parsePositiveInteger, parseOptionalNumber } from '../lib/carNormalizer.js';
import { api } from '../lib/apiClient.js';

const STORAGE_CATALOG_CACHE_KEY = 'centronea_default_catalog_cache_v2';

function readStoredCatalog() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(STORAGE_CATALOG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed?.data) && Number.isFinite(parsed.total)) {
      return parsed;
    }
  } catch {}
  return null;
}

function saveStoredCatalog(data, total) {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(
      STORAGE_CATALOG_CACHE_KEY,
      JSON.stringify({ data, total, timestamp: Date.now() })
    );
  } catch {}
}

/**
 * Petición al catálogo con normalización estricta de la clave de caché:
 * Omitimos parámetros por defecto para que la URL sea limpia ("/api/autos")
 * y todos los clientes compartan exactamente la misma entrada en Vercel Edge CDN (RFC 9111).
 */
export async function fetchAutosRows(filters = {}) {
  const cleanParams = {};

  if (filters.query?.trim()) cleanParams.query = filters.query.trim();
  if (filters.estado && filters.estado !== 'Todos') cleanParams.estado = filters.estado;
  if (filters.sortBy && filters.sortBy !== 'price_desc') cleanParams.sortBy = filters.sortBy;
  if (filters.page && Number(filters.page) !== 1) cleanParams.page = filters.page;
  if (filters.pageSize && Number(filters.pageSize) !== 12) cleanParams.pageSize = filters.pageSize;
  if (filters.minPrice) cleanParams.minPrice = filters.minPrice;
  if (filters.maxPrice) cleanParams.maxPrice = filters.maxPrice;
  if (filters.currency) cleanParams.currency = filters.currency;
  if (filters.photos) cleanParams.photos = filters.photos;
  if (filters.rate) cleanParams.rate = filters.rate;

  return api.get('/api/autos', cleanParams);
}

export async function fetchAutoPhotosById(id) {
  const result = await api.get(`/api/autos/${id}/fotos`);
  return normalizeCarPhotos(result.fotos);
}

/**
 * Hook para el catálogo público de vehículos.
 * Implementa el patrón Stale-While-Revalidate en cliente (ISO/IEC 25010 Time Behaviour)
 * para renderizado instantáneo en 0ms y actualización suave en segundo plano.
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
  const [initialCache] = useState(() => (isDefaultView ? readStoredCatalog() : null));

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
      const totalPages = Math.max(1, Math.ceil(result.total / queryFilters.pageSize));

      const normalizedList = (result.data || []).map(normalizeAutoRow);
      setAutos(normalizedList);
      setPagination({
        page: queryFilters.page,
        pageSize: queryFilters.pageSize,
        total: result.total,
        totalPages,
        hasMore: queryFilters.page < totalPages,
      });

      // Guardar en caché local si es la vista principal por defecto
      if (isDefaultView && Array.isArray(result.data)) {
        saveStoredCatalog(result.data, result.total);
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
