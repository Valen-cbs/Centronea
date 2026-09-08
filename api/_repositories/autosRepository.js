import { getSql } from '../_lib/db.js';
import { getConfigValue } from './configRepository.js';

let defaultCatalogCache = null;
let defaultCatalogCacheTime = 0;
const CATALOG_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutos de retención en memoria RAM de la función Serverless

/**
 * Invalida la caché en memoria del catálogo.
 * Se ejecuta automáticamente al crear, modificar o eliminar vehículos.
 */
export function invalidateCatalogCache() {
  defaultCatalogCache = null;
  defaultCatalogCacheTime = 0;
}

function buildOrderBy(rate) {
  const rateMultiplier = rate && Number(rate) > 0 ? ` * ${Number(rate)}` : '';
  return {
    published_desc: 'id DESC',
    published_asc: 'id ASC',
    price_asc: `COALESCE(precio_ars, precio${rateMultiplier}) ASC NULLS LAST, id DESC`,
    price_desc: `COALESCE(precio_ars, precio${rateMultiplier}) DESC NULLS LAST, id DESC`,
    year_asc: 'anio ASC NULLS LAST, id DESC',
    year_desc: 'anio DESC NULLS LAST, id DESC',
  };
}

export async function getPaginatedCatalog({
  query = '',
  estado = 'Todos',
  sortBy = 'price_desc',
  page = 1,
  pageSize = 12,
  minPrice,
  maxPrice,
}, isAdmin = false, rate = null) {
  const isDefaultQuery =
    !isAdmin &&
    !query?.trim() &&
    (!estado || estado === 'Todos') &&
    (sortBy === 'price_desc' || !sortBy) &&
    Number(page) === 1 &&
    Number(pageSize) === 12 &&
    !minPrice &&
    !maxPrice;

  const now = Date.now();
  if (isDefaultQuery && defaultCatalogCache && (now - defaultCatalogCacheTime < CATALOG_CACHE_TTL_MS)) {
    return {
      data: defaultCatalogCache.data,
      total: defaultCatalogCache.total,
    };
  }

  // Resolución perezosa de la cotización: solo si se ordena o filtra por precio y hay cache miss
  const needsRate = (sortBy === 'price_desc' || sortBy === 'price_asc' || !sortBy || minPrice || maxPrice);
  let effectiveRate = null;
  if (needsRate) {
    const rawRate = Number.isFinite(Number(rate)) && Number(rate) > 0
      ? Number(rate)
      : await getConfigValue('usd_to_ars_rate', null);
    effectiveRate = Number.isFinite(Number(rawRate)) && Number(rawRate) > 0 ? Number(rawRate) : null;
  }

  const sql = getSql();
  
  const queryPattern = query?.trim() ? `%${query.trim()}%` : null;
  const estadoFilter = !estado || estado === 'Todos' ? null : estado;
  const offset = (page - 1) * pageSize;
  const minP = minPrice ? Number(minPrice) : null;
  const maxP = maxPrice ? Number(maxPrice) : null;
  
  const orderByMap = buildOrderBy(effectiveRate);
  const orderByClause = orderByMap[sortBy] ?? orderByMap.price_desc;

  // Filtro normalizado bimonetario (USD / ARS):
  // Si el valor ingresado es >= 100.000, se interpreta como filtro en pesos (ARS).
  // Si es menor, se interpreta como filtro en dólares (USD).
  // Evita que autos publicados en una sola moneda queden excluidos erróneamente con NULL.
  const isArsFilter = (minP !== null && minP >= 100000) || (maxP !== null && maxP >= 100000);

  const [data, countResult] = await Promise.all([
    isAdmin
      ? (isArsFilter
        ? sql`
          SELECT
            id, marca, modelo, anio, kilometros, precio, precio_ars,
            descripcion, estado, fotos
          FROM autos
          WHERE (${queryPattern}::text IS NULL
                 OR marca ILIKE ${queryPattern}
                 OR modelo ILIKE ${queryPattern}
                 OR descripcion ILIKE ${queryPattern}
                 OR estado ILIKE ${queryPattern}
                 OR anio::text ILIKE ${queryPattern}
                 OR kilometros::text ILIKE ${queryPattern}
                 OR precio::text ILIKE ${queryPattern}
                 OR precio_ars::text ILIKE ${queryPattern})
            AND (${estadoFilter}::text IS NULL OR estado = ${estadoFilter})
            AND (${minP}::numeric IS NULL OR COALESCE(precio_ars, precio * ${effectiveRate}) >= ${minP})
            AND (${maxP}::numeric IS NULL OR COALESCE(precio_ars, precio * ${effectiveRate}) <= ${maxP})
          ORDER BY ${sql.unsafe(orderByClause)}
          LIMIT ${pageSize} OFFSET ${offset}
        `
        : sql`
          SELECT
            id, marca, modelo, anio, kilometros, precio, precio_ars,
            descripcion, estado, fotos
          FROM autos
          WHERE (${queryPattern}::text IS NULL
                 OR marca ILIKE ${queryPattern}
                 OR modelo ILIKE ${queryPattern}
                 OR descripcion ILIKE ${queryPattern}
                 OR estado ILIKE ${queryPattern}
                 OR anio::text ILIKE ${queryPattern}
                 OR kilometros::text ILIKE ${queryPattern}
                 OR precio::text ILIKE ${queryPattern}
                 OR precio_ars::text ILIKE ${queryPattern})
            AND (${estadoFilter}::text IS NULL OR estado = ${estadoFilter})
            AND (${minP}::numeric IS NULL OR COALESCE(precio, precio_ars / NULLIF(${effectiveRate}, 0)) >= ${minP})
            AND (${maxP}::numeric IS NULL OR COALESCE(precio, precio_ars / NULLIF(${effectiveRate}, 0)) <= ${maxP})
          ORDER BY ${sql.unsafe(orderByClause)}
          LIMIT ${pageSize} OFFSET ${offset}
        `)
      : (isArsFilter
        ? sql`
          SELECT
            id, marca, modelo, anio, kilometros, precio, precio_ars,
            descripcion, estado,
            CASE
              WHEN fotos IS NOT NULL AND jsonb_typeof(to_jsonb(fotos)) = 'array' AND jsonb_array_length(to_jsonb(fotos)) > 0
              THEN ARRAY[to_jsonb(fotos)->>0]
              ELSE ARRAY[]::text[]
            END AS fotos,
            CASE
              WHEN fotos IS NOT NULL AND jsonb_typeof(to_jsonb(fotos)) = 'array'
              THEN jsonb_array_length(to_jsonb(fotos))
              ELSE 0
            END AS fotos_total
          FROM autos
          WHERE (${queryPattern}::text IS NULL OR marca ILIKE ${queryPattern} OR modelo ILIKE ${queryPattern} OR anio::text ILIKE ${queryPattern})
            AND (${estadoFilter}::text IS NULL OR estado = ${estadoFilter})
            AND (${minP}::numeric IS NULL OR COALESCE(precio_ars, precio * ${effectiveRate}) >= ${minP})
            AND (${maxP}::numeric IS NULL OR COALESCE(precio_ars, precio * ${effectiveRate}) <= ${maxP})
          ORDER BY ${sql.unsafe(orderByClause)}
          LIMIT ${pageSize} OFFSET ${offset}
        `
        : sql`
          SELECT
            id, marca, modelo, anio, kilometros, precio, precio_ars,
            descripcion, estado,
            CASE
              WHEN fotos IS NOT NULL AND jsonb_typeof(to_jsonb(fotos)) = 'array' AND jsonb_array_length(to_jsonb(fotos)) > 0
              THEN ARRAY[to_jsonb(fotos)->>0]
              ELSE ARRAY[]::text[]
            END AS fotos,
            CASE
              WHEN fotos IS NOT NULL AND jsonb_typeof(to_jsonb(fotos)) = 'array'
              THEN jsonb_array_length(to_jsonb(fotos))
              ELSE 0
            END AS fotos_total
          FROM autos
          WHERE (${queryPattern}::text IS NULL OR marca ILIKE ${queryPattern} OR modelo ILIKE ${queryPattern} OR anio::text ILIKE ${queryPattern})
            AND (${estadoFilter}::text IS NULL OR estado = ${estadoFilter})
            AND (${minP}::numeric IS NULL OR COALESCE(precio, precio_ars / NULLIF(${effectiveRate}, 0)) >= ${minP})
            AND (${maxP}::numeric IS NULL OR COALESCE(precio, precio_ars / NULLIF(${effectiveRate}, 0)) <= ${maxP})
          ORDER BY ${sql.unsafe(orderByClause)}
          LIMIT ${pageSize} OFFSET ${offset}
        `),
    isArsFilter
      ? sql`
        SELECT COUNT(*)::int AS total
        FROM autos
        WHERE (${queryPattern}::text IS NULL OR marca ILIKE ${queryPattern} OR modelo ILIKE ${queryPattern} OR anio::text ILIKE ${queryPattern})
          AND (${estadoFilter}::text IS NULL OR estado = ${estadoFilter})
          AND (${minP}::numeric IS NULL OR COALESCE(precio_ars, precio * ${effectiveRate}) >= ${minP})
          AND (${maxP}::numeric IS NULL OR COALESCE(precio_ars, precio * ${effectiveRate}) <= ${maxP})
      `
      : sql`
        SELECT COUNT(*)::int AS total
        FROM autos
        WHERE (${queryPattern}::text IS NULL OR marca ILIKE ${queryPattern} OR modelo ILIKE ${queryPattern} OR anio::text ILIKE ${queryPattern})
          AND (${estadoFilter}::text IS NULL OR estado = ${estadoFilter})
          AND (${minP}::numeric IS NULL OR COALESCE(precio, precio_ars / NULLIF(${effectiveRate}, 0)) >= ${minP})
          AND (${maxP}::numeric IS NULL OR COALESCE(precio, precio_ars / NULLIF(${effectiveRate}, 0)) <= ${maxP})
      `,
  ]);

  const total = countResult[0]?.total ?? 0;
  if (isDefaultQuery) {
    defaultCatalogCache = { data, total };
    defaultCatalogCacheTime = now;
  }

  return { data, total };
}

export async function getAutoById(id) {
  const sql = getSql();
  const rows = await sql`
    SELECT
      id, marca, modelo, anio, kilometros, precio, precio_ars,
      descripcion, estado, fotos
    FROM autos
    WHERE id = ${id}
    LIMIT 1
  `;
  return rows[0] || null;
}

export async function createAuto(autoData) {
  const sql = getSql();
  const { marca, modelo, anio, kilometros, precio, precio_ars, descripcion, estado, fotos } = autoData;
  const fotosArray = Array.isArray(fotos) ? fotos : [];
  
  const result = await sql`
    INSERT INTO autos (
      marca, modelo, anio, kilometros, precio, precio_ars, descripcion, estado, fotos
    ) VALUES (
      ${marca.trim()},
      ${modelo.trim()},
      ${Number(anio)},
      ${kilometros ? Number(kilometros) : null},
      ${precio ? Number(precio) : null},
      ${precio_ars ? Number(precio_ars) : null},
      ${(descripcion || '').trim()},
      ${estado || 'Usado'},
      ${fotosArray}
    )
    RETURNING id
  `;
  invalidateCatalogCache();
  return result[0]?.id;
}

export async function updateAuto(id, autoData) {
  const sql = getSql();
  const { marca, modelo, anio, kilometros, precio, precio_ars, descripcion, estado, fotos } = autoData;
  const fotosArray = Array.isArray(fotos) ? fotos : [];
  
  await sql`
    UPDATE autos
    SET
      marca = ${marca.trim()},
      modelo = ${modelo.trim()},
      anio = ${Number(anio)},
      kilometros = ${kilometros ? Number(kilometros) : null},
      precio = ${precio ? Number(precio) : null},
      precio_ars = ${precio_ars ? Number(precio_ars) : null},
      descripcion = ${(descripcion || '').trim()},
      estado = ${estado || 'Usado'},
      fotos = ${fotosArray}
    WHERE id = ${id}
  `;
  invalidateCatalogCache();
}

export async function deleteAuto(id) {
  const sql = getSql();
  await sql`DELETE FROM autos WHERE id = ${id}`;
  invalidateCatalogCache();
}

export async function getFotosByAutoId(id) {
  const sql = getSql();
  const rows = await sql`SELECT fotos FROM autos WHERE id = ${id} LIMIT 1`;
  const rawFotos = rows[0]?.fotos;

  let fotos = [];
  if (Array.isArray(rawFotos)) {
    fotos = rawFotos;
  } else if (typeof rawFotos === 'string') {
    try {
      const parsed = JSON.parse(rawFotos);
      fotos = Array.isArray(parsed) ? parsed : [rawFotos];
    } catch {
      fotos = [rawFotos];
    }
  }
  return fotos;
}

export async function getAllAvailableCarsForAgent(rate = null) {
  let effectiveRate = null;
  if (rate && Number.isFinite(Number(rate)) && Number(rate) > 0) {
    effectiveRate = Number(rate);
  } else {
    const rawRate = await getConfigValue('usd_to_ars_rate', null);
    effectiveRate = Number.isFinite(Number(rawRate)) && Number(rawRate) > 0 ? Number(rawRate) : null;
  }

  const sql = getSql();

  const rows = await sql`
    SELECT
      id, marca, modelo, anio, kilometros, precio, precio_ars,
      descripcion, estado,
      CASE
        WHEN fotos IS NOT NULL AND jsonb_typeof(to_jsonb(fotos)) = 'array' AND jsonb_array_length(to_jsonb(fotos)) > 0
        THEN to_jsonb(fotos)->>0
        ELSE NULL
      END AS foto_principal
    FROM autos
    WHERE estado IS NULL OR estado != 'Vendido'
    ORDER BY id DESC
    LIMIT 200
  `;

  return rows.map((car) => ({
    id: car.id,
    marca: car.marca,
    modelo: car.modelo,
    anio: car.anio,
    kilometros: car.kilometros,
    precio_usd: car.precio ? Number(car.precio) : null,
    precio_ars: car.precio_ars ? Number(car.precio_ars) : (car.precio ? Math.round(Number(car.precio) * effectiveRate) : null),
    estado: car.estado || 'Disponible',
    descripcion: car.descripcion,
    foto_url: car.foto_principal || null,
  }));
}

