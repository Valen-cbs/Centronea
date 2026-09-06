import { getSql } from '../_lib/db.js';
import { getConfigValue } from './configRepository.js';

function buildOrderBy(rate) {
  return {
    published_desc: 'id DESC',
    published_asc: 'id ASC',
    price_asc: `COALESCE(precio_ars, precio * ${rate}) ASC NULLS LAST, id DESC`,
    price_desc: `COALESCE(precio_ars, precio * ${rate}) DESC NULLS LAST, id DESC`,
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
}, isAdmin = false) {
  const sql = getSql();
  
  const queryPattern = query?.trim() ? `%${query.trim()}%` : null;
  const estadoFilter = !estado || estado === 'Todos' ? null : estado;
  const offset = (page - 1) * pageSize;
  const minP = minPrice ? Number(minPrice) : null;
  const maxP = maxPrice ? Number(maxPrice) : null;
  
  const rawRate = await getConfigValue('usd_to_ars_rate', 1450);
  const rate = Number.isFinite(Number(rawRate)) && Number(rawRate) > 0 ? Number(rawRate) : 1450;
  
  const orderByMap = buildOrderBy(rate);
  const orderByClause = orderByMap[sortBy] ?? orderByMap.price_desc;

  const [data, countResult] = await Promise.all([
    isAdmin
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
            AND (${minP}::numeric IS NULL OR precio >= ${minP})
            AND (${maxP}::numeric IS NULL OR precio <= ${maxP})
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
            AND (${minP}::numeric IS NULL OR precio >= ${minP})
            AND (${maxP}::numeric IS NULL OR precio <= ${maxP})
          ORDER BY ${sql.unsafe(orderByClause)}
          LIMIT ${pageSize} OFFSET ${offset}
        `,
    sql`
      SELECT COUNT(*)::int AS total
      FROM autos
      WHERE (${queryPattern}::text IS NULL OR marca ILIKE ${queryPattern} OR modelo ILIKE ${queryPattern} OR anio::text ILIKE ${queryPattern})
        AND (${estadoFilter}::text IS NULL OR estado = ${estadoFilter})
        AND (${minP}::numeric IS NULL OR precio >= ${minP})
        AND (${maxP}::numeric IS NULL OR precio <= ${maxP})
    `,
  ]);

  return { data, total: countResult[0]?.total ?? 0 };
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
}

export async function deleteAuto(id) {
  const sql = getSql();
  await sql`DELETE FROM autos WHERE id = ${id}`;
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

export async function getAllAvailableCarsForAgent() {
  const sql = getSql();
  const rawRate = await getConfigValue('usd_to_ars_rate', 1450);
  const rate = Number.isFinite(Number(rawRate)) && Number(rawRate) > 0 ? Number(rawRate) : 1450;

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
    precio_ars: car.precio_ars ? Number(car.precio_ars) : (car.precio ? Math.round(Number(car.precio) * rate) : null),
    estado: car.estado || 'Disponible',
    descripcion: car.descripcion,
    foto_url: car.foto_principal || null,
  }));
}

