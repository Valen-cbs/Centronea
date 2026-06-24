import { useCallback, useEffect, useMemo, useState } from 'react';
import { normalizeCarPhotos } from '../lib/carImages.js';
import { neonConfigError, sql } from '../lib/neonClient.js';
import { removeCarImages, uploadCarImages } from '../lib/storage.js';
import { USD_TO_ARS_RATE } from '../lib/priceUtils.js';

// Expresión SQL para obtener el precio comparable en ARS
// Si hay precio_ars, lo usa; si no, convierte precio (USD) a ARS
const COMPARABLE_PRICE_EXPR = `COALESCE(precio_ars, precio * ${USD_TO_ARS_RATE})`;

const ORDER_BY = {
  published_desc: 'id DESC',
  published_asc: 'id ASC',
  price_asc: `${COMPARABLE_PRICE_EXPR} ASC NULLS LAST, id DESC`,
  price_desc: `${COMPARABLE_PRICE_EXPR} DESC NULLS LAST, id DESC`,
  year_asc: 'anio ASC NULLS LAST, id DESC',
  year_desc: 'anio DESC NULLS LAST, id DESC',
};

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
    descripcion: auto.descripcion.trim(),
    estado: auto.estado,
  };
}

function normalizeAutoRow(row) {
  return {
    ...row,
    fotos: normalizeCarPhotos(row.fotos),
  };
}

function getOrderBy(sortBy) {
  if (!sql) {
    throw new Error(neonConfigError || 'No se pudo inicializar Neon.');
  }

  return sql.unsafe(ORDER_BY[sortBy] ?? ORDER_BY.price_desc);
}

async function fetchAutosRows(filters) {
  const queryPattern = filters.query ? `%${filters.query}%` : null;
  const estado = filters.estado === 'Todos' ? null : filters.estado;
  const offset = (filters.page - 1) * filters.pageSize;
  const orderBy = getOrderBy(filters.sortBy);

  const [data, totalRows] = await Promise.all([
    sql`
      SELECT
        id,
        marca,
        modelo,
        anio,
        kilometros,
        precio,
        precio_ars,
        descripcion,
        estado,
        CASE
          WHEN fotos IS NOT NULL
            AND jsonb_typeof(to_jsonb(fotos)) = 'array'
            AND jsonb_array_length(to_jsonb(fotos)) > 0
          THEN ARRAY[to_jsonb(fotos)->>0]
          ELSE ARRAY[]::text[]
        END AS fotos,
        CASE
          WHEN fotos IS NOT NULL
            AND jsonb_typeof(to_jsonb(fotos)) = 'array'
          THEN jsonb_array_length(to_jsonb(fotos))
          ELSE 0
        END AS fotos_total
      FROM autos
      WHERE (${queryPattern}::text IS NULL OR marca ILIKE ${queryPattern} OR modelo ILIKE ${queryPattern})
        AND (${estado}::text IS NULL OR estado = ${estado})
        AND (${filters.minPrice}::numeric IS NULL OR precio >= ${filters.minPrice})
        AND (${filters.maxPrice}::numeric IS NULL OR precio <= ${filters.maxPrice})
      ORDER BY ${orderBy}
      LIMIT ${filters.pageSize}
      OFFSET ${offset}
    `,
    sql`
      SELECT COUNT(*)::int AS total
      FROM autos
      WHERE (${queryPattern}::text IS NULL OR marca ILIKE ${queryPattern} OR modelo ILIKE ${queryPattern})
        AND (${estado}::text IS NULL OR estado = ${estado})
        AND (${filters.minPrice}::numeric IS NULL OR precio >= ${filters.minPrice})
        AND (${filters.maxPrice}::numeric IS NULL OR precio <= ${filters.maxPrice})
    `,
  ]);

  return {
    data,
    total: totalRows[0]?.total ?? 0,
  };
}

export async function fetchAutoPhotosById(id) {
  if (neonConfigError || !sql) {
    throw new Error(neonConfigError || 'No se pudo inicializar Neon.');
  }

  const normalizedId = Number.isNaN(Number(id)) ? id : Number(id);
  const rows = await sql`
    SELECT fotos
    FROM autos
    WHERE id = ${normalizedId}
    LIMIT 1
  `;

  return normalizeCarPhotos(rows[0]?.fotos);
}

async function fetchAdminAutosRows(filters) {
  const queryPattern = filters.query ? `%${filters.query}%` : null;
  const estado = filters.estado === 'Todos' ? null : filters.estado;
  const offset = (filters.page - 1) * filters.pageSize;
  const orderBy = getOrderBy(filters.sortBy);

  const [data, totalRows] = await Promise.all([
    sql`
      SELECT
        id,
        marca,
        modelo,
        anio,
        kilometros,
        precio,
        precio_ars,
        descripcion,
        estado,
        fotos
      FROM autos
      WHERE (
          ${queryPattern}::text IS NULL
          OR marca ILIKE ${queryPattern}
          OR modelo ILIKE ${queryPattern}
          OR descripcion ILIKE ${queryPattern}
          OR estado ILIKE ${queryPattern}
          OR anio::text ILIKE ${queryPattern}
          OR kilometros::text ILIKE ${queryPattern}
          OR precio::text ILIKE ${queryPattern}
          OR precio_ars::text ILIKE ${queryPattern}
        )
        AND (${estado}::text IS NULL OR estado = ${estado})
        AND (${filters.minPrice}::numeric IS NULL OR precio >= ${filters.minPrice})
        AND (${filters.maxPrice}::numeric IS NULL OR precio <= ${filters.maxPrice})
      ORDER BY ${orderBy}
      LIMIT ${filters.pageSize}
      OFFSET ${offset}
    `,
    sql`
      SELECT COUNT(*)::int AS total
      FROM autos
      WHERE (
          ${queryPattern}::text IS NULL
          OR marca ILIKE ${queryPattern}
          OR modelo ILIKE ${queryPattern}
          OR descripcion ILIKE ${queryPattern}
          OR estado ILIKE ${queryPattern}
          OR anio::text ILIKE ${queryPattern}
          OR kilometros::text ILIKE ${queryPattern}
          OR precio::text ILIKE ${queryPattern}
          OR precio_ars::text ILIKE ${queryPattern}
        )
        AND (${estado}::text IS NULL OR estado = ${estado})
        AND (${filters.minPrice}::numeric IS NULL OR precio >= ${filters.minPrice})
        AND (${filters.maxPrice}::numeric IS NULL OR precio <= ${filters.maxPrice})
    `,
  ]);

  return {
    data,
    total: totalRows[0]?.total ?? 0,
  };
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

    if (neonConfigError || !sql) {
      setError(neonConfigError || 'No se pudo inicializar Neon.');
      setAutos([]);
      setLoading(false);
      return;
    }

    try {
      const result =
        queryFilters.photos === 'all'
          ? await fetchAdminAutosRows(queryFilters)
          : await fetchAutosRows(queryFilters);

      const totalPages = Math.max(1, Math.ceil(result.total / queryFilters.pageSize));

      setAutos(result.data.map(normalizeAutoRow));
      setPagination({
        page: queryFilters.page,
        pageSize: queryFilters.pageSize,
        total: result.total,
        totalPages,
        hasMore: queryFilters.page < totalPages,
      });
    } catch (fetchError) {
      setError(fetchError.message || 'No se pudieron cargar los vehiculos.');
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
      if (neonConfigError || !sql) {
        throw new Error(neonConfigError || 'No se pudo inicializar Neon.');
      }

      setSaving(true);
      setError('');

      let uploadedUrls = [];

      try {
        uploadedUrls = await uploadCarImages(newFiles);

        const payload = {
          ...normalizePayload(values),
          fotos: uploadedUrls,
        };

        await sql`
          INSERT INTO autos (
            marca,
            modelo,
            anio,
            kilometros,
            precio,
            precio_ars,
            descripcion,
            estado,
            fotos
          ) VALUES (
            ${payload.marca},
            ${payload.modelo},
            ${payload.anio},
            ${payload.kilometros},
            ${payload.precio},
            ${payload.precio_ars},
            ${payload.descripcion},
            ${payload.estado},
            ${payload.fotos}
          )
        `;

        await fetchAutos();
      } catch (operationError) {
        if (uploadedUrls.length) {
          await removeCarImages(uploadedUrls).catch(() => undefined);
        }

        setError(operationError.message || 'No se pudo crear el vehiculo.');
        throw operationError;
      } finally {
        setSaving(false);
      }
    },
    [fetchAutos],
  );

  const updateAuto = useCallback(
    async ({ id, values, existingPhotos, removedPhotos, newFiles }) => {
      if (neonConfigError || !sql) {
        throw new Error(neonConfigError || 'No se pudo inicializar Neon.');
      }

      setSaving(true);
      setError('');

      let uploadedUrls = [];

      try {
        uploadedUrls = await uploadCarImages(newFiles);

        const payload = {
          ...normalizePayload(values),
          fotos: [...existingPhotos, ...uploadedUrls],
        };

        await sql`
          UPDATE autos
          SET
            marca = ${payload.marca},
            modelo = ${payload.modelo},
            anio = ${payload.anio},
            kilometros = ${payload.kilometros},
            precio = ${payload.precio},
            precio_ars = ${payload.precio_ars},
            descripcion = ${payload.descripcion},
            estado = ${payload.estado},
            fotos = ${payload.fotos}
          WHERE id = ${id}
        `;

        if (removedPhotos.length) {
          await removeCarImages(removedPhotos).catch(() => undefined);
        }

        await fetchAutos();
      } catch (operationError) {
        if (uploadedUrls.length) {
          await removeCarImages(uploadedUrls).catch(() => undefined);
        }

        setError(operationError.message || 'No se pudo actualizar el vehiculo.');
        throw operationError;
      } finally {
        setSaving(false);
      }
    },
    [fetchAutos],
  );

  const deleteAuto = useCallback(
    async (auto) => {
      if (neonConfigError || !sql) {
        throw new Error(neonConfigError || 'No se pudo inicializar Neon.');
      }

      setSaving(true);
      setError('');

      try {
        await sql`
          DELETE FROM autos
          WHERE id = ${auto.id}
        `;

        if (auto.fotos?.length) {
          await removeCarImages(auto.fotos).catch(() => undefined);
        }

        await fetchAutos();
      } catch (operationError) {
        setError(operationError.message || 'No se pudo eliminar el vehiculo.');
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
