import { getSql } from '../_lib/db.js';
import { DEFAULT_PAGE_SIZE } from '../../shared/constants.js';

const ORDER_BY = {
  published_desc: 'updated_at DESC, id DESC',
  published_asc: 'updated_at ASC, id ASC',
  price_asc: 'effective_price ASC NULLS LAST, id DESC',
  price_desc: 'effective_price DESC NULLS LAST, id DESC',
  year_asc: 'anio ASC NULLS LAST, id DESC',
  year_desc: 'anio DESC NULLS LAST, id DESC',
};

// Una única relación filtrada alimenta filas y total, también fuera de rango.
export async function getPaginatedCatalog({ query = '', estado = 'Todos', sortBy = 'price_desc', page = 1,
  pageSize = DEFAULT_PAGE_SIZE, minPrice = null, maxPrice = null, currency = 'USD' }, isAdmin = false, rate = null) {
  const sql = getSql();
  const pattern = query.trim() ? `%${query.trim()}%` : null;
  const state = estado === 'Todos' ? null : estado;
  const projection = isAdmin ? 'fotos' : `fotos[1:3] AS fotos`;
  const rows = await sql`
    WITH filtered AS (
      SELECT id, marca, modelo, anio, kilometros, precio, precio_ars, descripcion, estado,
        ${sql.unsafe(projection)}, COALESCE(cardinality(fotos), 0) AS fotos_total, updated_at,
        COALESCE(precio_ars, precio * ${rate}::numeric) AS effective_price
      FROM autos
      WHERE (${pattern}::text IS NULL
        OR (marca || ' ' || modelo || ' ' || COALESCE(anio::text, '')) ILIKE ${pattern}
        OR (${isAdmin}::boolean AND (descripcion ILIKE ${pattern} OR estado ILIKE ${pattern}
          OR kilometros::text ILIKE ${pattern} OR precio::text ILIKE ${pattern} OR precio_ars::text ILIKE ${pattern})))
        AND (${state}::text IS NULL OR estado = ${state})
        AND (${minPrice}::numeric IS NULL OR
          CASE WHEN ${currency} = 'ARS' THEN COALESCE(precio_ars, precio * ${rate}::numeric)
            ELSE COALESCE(precio, precio_ars / NULLIF(${rate}::numeric, 0)) END >= ${minPrice}::numeric)
        AND (${maxPrice}::numeric IS NULL OR
          CASE WHEN ${currency} = 'ARS' THEN COALESCE(precio_ars, precio * ${rate}::numeric)
            ELSE COALESCE(precio, precio_ars / NULLIF(${rate}::numeric, 0)) END <= ${maxPrice}::numeric)
    ), paged AS (
      SELECT * FROM filtered ORDER BY ${sql.unsafe(ORDER_BY[sortBy] || ORDER_BY.price_desc)}
      LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}
    )
    SELECT (SELECT COUNT(*)::int FROM filtered) AS total,
      COALESCE((SELECT jsonb_agg(to_jsonb(paged) - 'effective_price' - 'updated_at' ORDER BY ${sql.unsafe(ORDER_BY[sortBy] || ORDER_BY.price_desc)}) FROM paged), '[]'::jsonb) AS data
  `;
  return rows[0] || { data: [], total: 0 };
}

export async function getAutoById(id) {
  const rows = await getSql()`
    SELECT id, marca, modelo, anio, kilometros, precio, precio_ars, descripcion, estado, fotos
    FROM autos WHERE id = ${id} LIMIT 1
  `;
  return rows[0] || null;
}

export async function createAuto({ marca, modelo, anio, kilometros, precio, precio_ars, descripcion, estado, fotos }) {
  const rows = await getSql()`
    INSERT INTO autos (marca, modelo, anio, kilometros, precio, precio_ars, descripcion, estado, fotos, updated_at)
    VALUES (${marca}, ${modelo}, ${anio}, ${kilometros}, ${precio}, ${precio_ars}, ${descripcion}, ${estado}, ${fotos}, CURRENT_TIMESTAMP)
    RETURNING id
  `;
  return rows[0].id;
}

export async function updateAuto(id, { marca, modelo, anio, kilometros, precio, precio_ars, descripcion, estado, fotos }) {
  const rows = await getSql()`
    WITH previous AS (
      SELECT fotos FROM autos WHERE id = ${id} FOR UPDATE
    ), updated AS (
      UPDATE autos SET marca = ${marca}, modelo = ${modelo}, anio = ${anio}, kilometros = ${kilometros},
        precio = ${precio}, precio_ars = ${precio_ars}, descripcion = ${descripcion}, estado = ${estado},
        fotos = ${fotos}, updated_at = CURRENT_TIMESTAMP
      FROM previous WHERE autos.id = ${id} RETURNING autos.id
    ), removed AS (
      SELECT COALESCE(array_agg(url), ARRAY[]::text[]) AS urls
      FROM (SELECT unnest(previous.fotos) AS url FROM previous
            EXCEPT SELECT unnest(${fotos}::text[]) AS url) difference
    ), queued AS (
      INSERT INTO media_cleanup_jobs (urls)
      SELECT removed.urls FROM removed, updated WHERE cardinality(removed.urls) > 0
      RETURNING id
    )
    SELECT updated.id, removed.urls AS cleanup_urls,
      (SELECT id FROM queued LIMIT 1) AS cleanup_job_id
    FROM updated CROSS JOIN removed
  `;
  return rows[0] || null;
}

export async function deleteAuto(id) {
  const rows = await getSql()`
    WITH deleted AS (
      DELETE FROM autos WHERE id = ${id} RETURNING id, fotos
    ), queued AS (
      INSERT INTO media_cleanup_jobs (urls)
      SELECT fotos FROM deleted WHERE cardinality(fotos) > 0 RETURNING id
    )
    SELECT deleted.id, deleted.fotos AS cleanup_urls,
      (SELECT id FROM queued LIMIT 1) AS cleanup_job_id
    FROM deleted
  `;
  return rows[0] || null;
}

export async function getFotosByAutoId(id) {
  const rows = await getSql()`SELECT fotos FROM autos WHERE id = ${id} LIMIT 1`;
  return rows[0] ? rows[0].fotos || [] : null;
}

export async function getReferencedPhotos(urls) {
  const rows = await getSql()`SELECT DISTINCT unnest(fotos) AS url FROM autos WHERE fotos && ${urls}::text[]`;
  return rows.map(row => row.url);
}

export async function getAllAvailableCarsForAgent() {
  return getSql()`
    SELECT id, marca, modelo, anio, kilometros, precio, precio_ars, descripcion, estado, fotos[1] AS foto_principal
    FROM autos WHERE estado IS NULL OR estado != 'Vendido' ORDER BY updated_at DESC, id DESC LIMIT 200
  `;
}

export async function getSitemapCars() {
  return getSql()`SELECT id, updated_at FROM autos WHERE estado IS NULL OR estado != 'Vendido' ORDER BY id DESC LIMIT 500`;
}

export async function getCarSummariesByIds(ids) {
  if (!ids.length) return [];
  return getSql()`
    SELECT id, marca, modelo, anio, kilometros, precio, precio_ars, descripcion, estado,
      CASE WHEN cardinality(fotos) > 0 THEN ARRAY[fotos[1]] ELSE ARRAY[]::text[] END AS fotos,
      COALESCE(cardinality(fotos), 0) AS fotos_total
    FROM autos WHERE id = ANY(${ids}::uuid[]) AND (estado IS NULL OR estado != 'Vendido')
  `;
}
