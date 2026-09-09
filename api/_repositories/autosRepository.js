import { getSql } from '../_lib/db.js';
import { getConfigValue } from './configRepository.js';

let defaultCatalogCache = null;
let defaultCatalogCacheTime = 0;
const CATALOG_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutos de retención en memoria RAM de la función Serverless

let agentCarsCache = null;
let agentCarsCacheTime = 0;
const AGENT_CARS_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutos de retención para el inventario del agente IA

/**
 * Invalida la caché en memoria del catálogo y del agente IA.
 * Se ejecuta automáticamente al crear, modificar o eliminar vehículos.
 */
export function invalidateCatalogCache() {
  defaultCatalogCache = null;
  defaultCatalogCacheTime = 0;
  agentCarsCache = null;
  agentCarsCacheTime = 0;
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

  const rawRows = await (isAdmin
    ? (isArsFilter
      ? sql`
        SELECT
          id, marca, modelo, anio, kilometros, precio, precio_ars,
          descripcion, estado, fotos,
          COUNT(*) OVER()::int AS full_count
        FROM autos
        WHERE (${queryPattern}::text IS NULL
               OR (marca || ' ' || modelo || ' ' || COALESCE(anio::text, '')) ILIKE ${queryPattern}
               OR descripcion ILIKE ${queryPattern}
               OR estado ILIKE ${queryPattern}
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
          descripcion, estado, fotos,
          COUNT(*) OVER()::int AS full_count
        FROM autos
        WHERE (${queryPattern}::text IS NULL
               OR (marca || ' ' || modelo || ' ' || COALESCE(anio::text, '')) ILIKE ${queryPattern}
               OR descripcion ILIKE ${queryPattern}
               OR estado ILIKE ${queryPattern}
               OR kilometros::text ILIKE ${queryPattern}
               OR precio::text ILIKE ${queryPattern}
               OR precio_ars::text ILIKE ${queryPattern})
          AND (${estadoFilter}::text IS NULL OR estado = ${estadoFilter})
          AND (${minP}::numeric IS NULL OR (
            (precio IS NOT NULL AND precio >= ${minP})
            OR (precio IS NULL AND precio_ars >= (${minP} * ${effectiveRate}))
          ))
          AND (${maxP}::numeric IS NULL OR (
            (precio IS NOT NULL AND precio <= ${maxP})
            OR (precio IS NULL AND precio_ars <= (${maxP} * ${effectiveRate}))
          ))
        ORDER BY ${sql.unsafe(orderByClause)}
        LIMIT ${pageSize} OFFSET ${offset}
      `)
    : (isArsFilter
      ? sql`
        SELECT
          id, marca, modelo, anio, kilometros, precio, precio_ars,
          descripcion, estado,
          CASE
            WHEN fotos IS NOT NULL AND cardinality(fotos) > 0
            THEN ARRAY[fotos[1]]
            ELSE ARRAY[]::text[]
          END AS fotos,
          COALESCE(cardinality(fotos), 0) AS fotos_total,
          COUNT(*) OVER()::int AS full_count
        FROM autos
        WHERE (${queryPattern}::text IS NULL OR (marca || ' ' || modelo || ' ' || COALESCE(anio::text, '')) ILIKE ${queryPattern})
          AND (${estadoFilter}::text IS NULL OR estado = ${estadoFilter})
          AND (${minP}::numeric IS NULL OR (
            (precio_ars IS NOT NULL AND precio_ars >= ${minP})
            OR (precio_ars IS NULL AND precio >= (${minP} / NULLIF(${effectiveRate}, 0)))
          ))
          AND (${maxP}::numeric IS NULL OR (
            (precio_ars IS NOT NULL AND precio_ars <= ${maxP})
            OR (precio_ars IS NULL AND precio <= (${maxP} / NULLIF(${effectiveRate}, 0)))
          ))
        ORDER BY ${sql.unsafe(orderByClause)}
        LIMIT ${pageSize} OFFSET ${offset}
      `
      : sql`
        SELECT
          id, marca, modelo, anio, kilometros, precio, precio_ars,
          descripcion, estado,
          CASE
            WHEN fotos IS NOT NULL AND cardinality(fotos) > 0
            THEN ARRAY[fotos[1]]
            ELSE ARRAY[]::text[]
          END AS fotos,
          COALESCE(cardinality(fotos), 0) AS fotos_total,
          COUNT(*) OVER()::int AS full_count
        FROM autos
        WHERE (${queryPattern}::text IS NULL OR (marca || ' ' || modelo || ' ' || COALESCE(anio::text, '')) ILIKE ${queryPattern})
          AND (${estadoFilter}::text IS NULL OR estado = ${estadoFilter})
          AND (${minP}::numeric IS NULL OR (
            (precio IS NOT NULL AND precio >= ${minP})
            OR (precio IS NULL AND precio_ars >= (${minP} * ${effectiveRate}))
          ))
          AND (${maxP}::numeric IS NULL OR (
            (precio IS NOT NULL AND precio <= ${maxP})
            OR (precio IS NULL AND precio_ars <= (${maxP} * ${effectiveRate}))
          ))
        ORDER BY ${sql.unsafe(orderByClause)}
        LIMIT ${pageSize} OFFSET ${offset}
      `));

  let total = 0;
  let data = [];

  if (rawRows.length > 0) {
    total = rawRows[0].full_count ?? 0;
    data = rawRows.map(({ full_count, ...car }) => car);
  } else if (offset > 0) {
    // Si la página solicitada está fuera de rango pero la tabla tiene registros
    const countResult = await (isArsFilter
      ? sql`
        SELECT COUNT(*)::int AS total
        FROM autos
        WHERE (${queryPattern}::text IS NULL OR (marca || ' ' || modelo || ' ' || COALESCE(anio::text, '')) ILIKE ${queryPattern})
          AND (${estadoFilter}::text IS NULL OR estado = ${estadoFilter})
          AND (${minP}::numeric IS NULL OR (
            (precio_ars IS NOT NULL AND precio_ars >= ${minP})
            OR (precio_ars IS NULL AND precio >= (${minP} / NULLIF(${effectiveRate}, 0)))
          ))
          AND (${maxP}::numeric IS NULL OR (
            (precio_ars IS NOT NULL AND precio_ars <= ${maxP})
            OR (precio_ars IS NULL AND precio <= (${maxP} / NULLIF(${effectiveRate}, 0)))
          ))
      `
      : sql`
        SELECT COUNT(*)::int AS total
        FROM autos
        WHERE (${queryPattern}::text IS NULL OR (marca || ' ' || modelo || ' ' || COALESCE(anio::text, '')) ILIKE ${queryPattern})
          AND (${estadoFilter}::text IS NULL OR estado = ${estadoFilter})
          AND (${minP}::numeric IS NULL OR (
            (precio IS NOT NULL AND precio >= ${minP})
            OR (precio IS NULL AND precio_ars >= (${minP} * ${effectiveRate}))
          ))
          AND (${maxP}::numeric IS NULL OR (
            (precio IS NOT NULL AND precio <= ${maxP})
            OR (precio IS NULL AND precio_ars <= (${maxP} * ${effectiveRate}))
          ))
      `);
    total = countResult[0]?.total ?? 0;
  }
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
  
  const parsedKm = kilometros !== null && kilometros !== undefined && kilometros !== '' && Number.isFinite(Number(kilometros))
    ? Number(kilometros)
    : (estado === 'Nuevo' ? 0 : null);

  const result = await sql`
    INSERT INTO autos (
      marca, modelo, anio, kilometros, precio, precio_ars, descripcion, estado, fotos
    ) VALUES (
      ${marca.trim()},
      ${modelo.trim()},
      ${Number(anio)},
      ${parsedKm},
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
  
  const parsedKm = kilometros !== null && kilometros !== undefined && kilometros !== '' && Number.isFinite(Number(kilometros))
    ? Number(kilometros)
    : (estado === 'Nuevo' ? 0 : null);

  await sql`
    UPDATE autos
    SET
      marca = ${marca.trim()},
      modelo = ${modelo.trim()},
      anio = ${Number(anio)},
      kilometros = ${parsedKm},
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
  const now = Date.now();
  if (agentCarsCache && (now - agentCarsCacheTime < AGENT_CARS_CACHE_TTL_MS)) {
    return agentCarsCache;
  }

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
        WHEN fotos IS NOT NULL AND cardinality(fotos) > 0
        THEN fotos[1]
        ELSE NULL
      END AS foto_principal
    FROM autos
    WHERE estado IS NULL OR estado != 'Vendido'
    ORDER BY id DESC
    LIMIT 200
  `;

  const result = rows.map((car) => ({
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

  agentCarsCache = result;
  agentCarsCacheTime = now;
  return result;
}

