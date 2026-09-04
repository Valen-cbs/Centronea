import { useCallback, useEffect, useMemo, useState } from 'react';
import { normalizeCarPhotos } from '../lib/carImages.js';
import { removeCarImages, uploadCarImages } from '../lib/storage.js';
import { api } from '../lib/apiClient.js';

function parseOptionalNumber(value) {
  if (
    value === '' ||
    value === null ||
    value === undefined ||
    (typeof value === 'string' && value.trim() === '')
  ) {
    return null;
  }

  const parsedValue = Number(value);
  return Number.isFinite(parsedValue) ? parsedValue : null;
}

function parsePositiveInteger(value, fallback, max) {
  const parsedValue = Number.parseInt(value, 10);

  if (!Number.isFinite(parsedValue) || parsedValue < 1) {
    return fallback;
  }

  return Math.min(parsedValue, max);
}

function normalizePayload(auto) {
  const precioUSD = parseOptionalNumber(auto.precio);
  const precioARS = parseOptionalNumber(auto.precio_ars);
  const kilometros = parseOptionalNumber(auto.kilometros);

  if (precioUSD === null && precioARS === null) {
    throw new Error('Debes completar al menos un precio en USD o ARS.');
  }

  if (kilometros !== null && kilometros < 0) {
    throw new Error('El kilometraje no puede ser negativo.');
  }

  return {
    marca: auto.marca.trim(),
    modelo: auto.modelo.trim(),
    anio: Number(auto.anio),
    kilometros,
    precio: precioUSD,
    precio_ars: precioARS,
    descripcion: (auto.descripcion || '').trim(),
    estado: auto.estado,
  };
}

function normalizeAutoRow(row) {
  return {
    ...row,
    fotos: normalizeCarPhotos(row.fotos),
  };
}

async function fetchAutosRows(filters) {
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

export function useAutos(filters = {}) {
  const [autos, setAutos] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    pageSize: 12,
    total: 0,
    totalPages: 1,
    hasMore: false,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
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
      photos: filters.photos ?? '',
    }),
    [
      filters.estado,
      filters.maxPrice,
      filters.minPrice,
      filters.page,
      filters.pageSize,
      filters.photos,
      filters.query,
      filters.sortBy,
    ],
  );

  const fetchAutos = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const result =
        queryFilters.photos === 'all'
          ? await fetchAdminAutosRows(queryFilters)
          : await fetchAutosRows(queryFilters);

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

  const createAuto = useCallback(
    async ({ values, newFiles }) => {
      setSaving(true);
      setError('');

      let uploadedUrls = [];

      try {
        uploadedUrls = await uploadCarImages(newFiles);

        const payload = {
          ...normalizePayload(values),
          fotos: uploadedUrls,
        };

        await api.post('/api/autos', payload);
        await fetchAutos();
      } catch (operationError) {
        if (uploadedUrls.length) {
          await removeCarImages(uploadedUrls).catch(() => undefined);
        }

        setError(operationError.message || 'No se pudo crear el vehículo.');
        throw operationError;
      } finally {
        setSaving(false);
      }
    },
    [fetchAutos],
  );

  const updateAuto = useCallback(
    async ({ id, values, existingPhotos, removedPhotos, newFiles }) => {
      setSaving(true);
      setError('');

      let uploadedUrls = [];

      try {
        uploadedUrls = await uploadCarImages(newFiles, id);

        const payload = {
          ...normalizePayload(values),
          fotos: [...existingPhotos, ...uploadedUrls],
        };

        await api.put(`/api/autos/${id}`, payload);

        if (removedPhotos.length) {
          await removeCarImages(removedPhotos).catch(() => undefined);
        }

        await fetchAutos();
      } catch (operationError) {
        if (uploadedUrls.length) {
          await removeCarImages(uploadedUrls).catch(() => undefined);
        }

        setError(operationError.message || 'No se pudo actualizar el vehículo.');
        throw operationError;
      } finally {
        setSaving(false);
      }
    },
    [fetchAutos],
  );

  const deleteAuto = useCallback(
    async (auto) => {
      setSaving(true);
      setError('');

      try {
        await api.delete(`/api/autos/${auto.id}`);

        if (auto.fotos?.length) {
          await removeCarImages(auto.fotos).catch(() => undefined);
        }

        await fetchAutos();
      } catch (operationError) {
        setError(operationError.message || 'No se pudo eliminar el vehículo.');
        throw operationError;
      } finally {
        setSaving(false);
      }
    },
    [fetchAutos],
  );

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
