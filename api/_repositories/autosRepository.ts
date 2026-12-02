import type { TrashTarget } from '../../shared/vehicleCommands.ts';
import { writeAdminOperation, type AdminOperation } from './adminOperationRepository.ts';
import { getSql } from '../_lib/db.ts';
import { EXCHANGE_RATE_KEY } from '../../shared/exchangeRate.ts';
import { DEFAULT_PAGE_SIZE } from '../../shared/constants.ts';
import { extractSearchCriteria } from '../../shared/catalogSearch.ts';
import type { CarState } from '../../shared/vehiclePublication.ts';
import type { z } from 'zod';
import type { AutoQuery, autoCreateSchema, autoUpdateSchema } from '../_schemas/autoSchemas.ts';
import type { AssignOwnerCommand, OwnerAssignmentRow, PhotoReplacementRow, ReplacePhotoCommand, VehicleCatalogEntry } from '../../shared/vehicleCommands.ts';
import type { CleanupJobId } from './mediaCleanupRepository.ts';
export { parseSearchTokens } from '../../shared/catalogSearch.ts';

const ORDER_BY: Record<AutoQuery['sortBy'], string> & Partial<Record<string, string>> = {
  // Los registros históricos pueden no tener updated_at. En ese caso, su
  // fecha de carga representa la última actividad conocida y los mantiene
  // correctamente ordenados en ambas direcciones.
  published_desc: 'COALESCE(updated_at, fecha_agregacion) DESC NULLS LAST, id DESC',
  published_asc: 'COALESCE(updated_at, fecha_agregacion) ASC NULLS LAST, id ASC',
  created_desc: 'fecha_agregacion DESC NULLS LAST, id DESC',
  created_asc: 'fecha_agregacion ASC NULLS LAST, id ASC',
  price_asc: 'effective_price ASC NULLS LAST, id DESC',
  price_desc: 'effective_price DESC NULLS LAST, id DESC',
  year_asc: 'anio ASC NULLS LAST, id DESC',
  year_desc: 'anio DESC NULLS LAST, id DESC',
};

// Las expresiones son internas. NFD y el rango de marcas coinciden con catalogSearch.
const normalizeSearchSql = (expression: string) =>
  `lower(regexp_replace(normalize(${expression}, NFD), U&'[\\0300-\\036F]', '', 'g'))`;

export type CreateVehicle = z.output<typeof autoCreateSchema>;
export type UpdateVehicle = z.output<typeof autoUpdateSchema>;
export type CatalogQuery = Partial<Omit<AutoQuery, 'sortBy' | 'tipo_vehiculo' | 'minPrice' | 'maxPrice'>> & {
  completePublicCatalog?: boolean;
  sortBy?: string;
  tipo_vehiculo?: string | null;
  minPrice?: number | null;
  maxPrice?: number | null;
};

interface CatalogRows {
  data: Record<string, unknown>[];
  total: number;
  version?: string;
  exchangeRate?: number | string | null;
}

interface VehicleIdentity {
  id: string;
  marca: string;
  modelo: string;
  anio: number;
}

interface VehicleStatus {
  id: string;
  sold_at: Date | string | null;
}

interface VehicleDetail extends VehicleIdentity, VehicleStatus {
  photoRevision: string;
  edit_revision?: string;
  fotos: string[] | null;
  kilometros: number | string | null;
  precio: number | string | null;
  precio_ars: number | string | null;
  estado: string | null;
  deleted_at: Date | string | null;
  revision: string;
  version: string;
}

interface InventoryUpdateRow {
  edit_revision?: string;
  id: string;
  catalog_entry: VehicleCatalogEntry | null;
  cleanup_job_id: CleanupJobId | null;
  cleanup_urls: string[];
  added_urls: string[];
  photos_changed: boolean;
  needs_flyer_scan: boolean;
}

// Resumen administrativo de todos los registros conservados, sin paginación ni fotos.
export async function getAdminInventorySummary() {
  const rows = await getSql()`
    SELECT COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE deleted_at IS NULL AND sold_at IS NULL AND (estado IS NULL OR estado <> 'Vendido'))::int AS published,
      COUNT(*) FILTER (WHERE deleted_at IS NULL AND (sold_at IS NOT NULL OR estado = 'Vendido'))::int AS sold,
      COUNT(*) FILTER (WHERE deleted_at IS NOT NULL)::int AS trash,
      jsonb_build_object(
        'Miguel', COUNT(*) FILTER (WHERE propietario = 'Miguel'),
        'Caruso', COUNT(*) FILTER (WHERE propietario = 'Caruso'),
        'Ambos', COUNT(*) FILTER (WHERE propietario = 'Ambos'),
        'Otra entidad', COUNT(*) FILTER (WHERE propietario = 'Otra entidad'),
        'Sin asignar', COUNT(*) FILTER (WHERE propietario IS NULL)
      ) AS owners
    FROM autos
  `;
  return rows[0];
}

type UnassignedVehicle = Pick<VehicleDetail, 'id' | 'marca' | 'modelo' | 'anio' | 'kilometros' |
  'estado' | 'deleted_at' | 'sold_at' | 'fotos'> & { color: string | null };

// La cola y su revisión se leen en el mismo snapshot, incluso si está vacía.
export async function getUnassignedAutos(): Promise<{ data: UnassignedVehicle[]; version: string }> {
  const [result] = await getSql()`
    WITH pending AS (
      SELECT id, marca, modelo, anio, color, kilometros, estado, deleted_at, sold_at, fotos[1:1] AS fotos,
        CASE WHEN deleted_at IS NOT NULL THEN 2 WHEN sold_at IS NOT NULL OR estado = 'Vendido' THEN 1 ELSE 0 END AS section,
        COALESCE(precio_ars, precio * (SELECT CASE
          WHEN valor ~ '^[+]?([0-9]+([.][0-9]*)?|[.][0-9]+)([eE][+-]?[0-9]+)?$' THEN NULLIF(valor::numeric, 0)
          ELSE NULL END FROM configuracion WHERE clave = 'usd_to_ars_rate')) AS effective_price
      FROM autos WHERE propietario IS NULL
    )
    SELECT COALESCE(jsonb_agg(to_jsonb(pending) - ARRAY['section', 'effective_price']
      ORDER BY section ASC, effective_price DESC NULLS LAST, id ASC), '[]'::jsonb) AS data,
      COALESCE((SELECT valor FROM configuracion WHERE clave = 'catalog_version'), '0') AS version
    FROM pending
  `;
  return { data: result.data, version: result.version };
}

export async function updateAutoPhoto(
  id: string, { index, originalUrl, url }: ReplacePhotoCommand, operation?: AdminOperation,
): Promise<PhotoReplacementRow | null> {
  const rows = await writeAdminOperation(operation, (sql, guard) => sql`
    UPDATE autos SET fotos[${index + 1}] = ${url},
      fotos_historial = (CASE WHEN cardinality(array_positions(fotos, ${originalUrl})) > 1
        THEN fotos_historial ELSE fotos_historial - ${originalUrl} END) ||
        jsonb_build_object(${url}::text, COALESCE(fotos_historial -> ${originalUrl}, '[]'::jsonb) ||
          jsonb_build_array(jsonb_build_object('url', ${originalUrl}::text, 'savedAt', ${new Date().toISOString()}::text))),
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ${id} AND fotos[${index + 1}] = ${originalUrl} AND ${guard}
    RETURNING id, fotos, edit_revision::text AS edit_revision, fotos_historial -> ${url}::text AS photo_history
  `);
  return (rows[0] as PhotoReplacementRow | undefined) ?? null;
}

export async function restoreAutoPhoto(
  id: string, { index, originalUrl, url }: ReplacePhotoCommand, operation?: AdminOperation,
): Promise<PhotoReplacementRow | null> {
  const rows = await writeAdminOperation(operation, (sql, guard) => sql`
    WITH previous AS (
      SELECT fotos, fotos_historial FROM autos
      WHERE id = ${id} AND fotos[${index + 1}] = ${originalUrl} AND ${guard}
        AND fotos_historial -> ${originalUrl}::text -> 0 ->> 'url' = ${url}
        AND ${originalUrl}::text <> ${url}::text
      FOR UPDATE
    ), restored AS (
      UPDATE autos SET fotos[${index + 1}] = ${url},
        fotos_historial = CASE WHEN cardinality(array_positions(previous.fotos, ${originalUrl})) > 1
          THEN previous.fotos_historial ELSE previous.fotos_historial - ${originalUrl} END,
        updated_at = CURRENT_TIMESTAMP
      FROM previous WHERE autos.id = ${id}
      RETURNING autos.id, autos.fotos, autos.fotos_historial, autos.edit_revision::text AS edit_revision
    ), removed AS (
      SELECT unnest(auto_photo_urls(previous.fotos, previous.fotos_historial)) AS url FROM previous
      EXCEPT SELECT unnest(auto_photo_urls(restored.fotos, restored.fotos_historial)) AS url FROM restored
    ), queued AS (
      INSERT INTO media_cleanup_jobs (urls, next_attempt_at)
      SELECT array_agg(url), now() + interval '49 hours' FROM removed HAVING count(*) > 0
    ), result AS (
      SELECT id, fotos, edit_revision, COALESCE(fotos_historial -> ${url}::text, '[]'::jsonb) AS photo_history FROM restored
    )
    ${sql.unsafe(operation ? '' : 'SELECT * FROM result')}
  `, true);
  return (rows[0] as PhotoReplacementRow | undefined) ?? null;
}

export async function assignAutoOwner(
  id: string, { propietario, propietario_entidad }: AssignOwnerCommand, operation?: AdminOperation,
): Promise<OwnerAssignmentRow | null> {
  const rows = await writeAdminOperation(operation, (sql, guard) => sql`
    UPDATE autos SET propietario = ${propietario}, propietario_entidad = ${propietario_entidad}, updated_at = CURRENT_TIMESTAMP
    WHERE id = ${id} AND propietario IS NULL AND ${guard}
    RETURNING id, propietario, propietario_entidad
  `);
  return (rows[0] as OwnerAssignmentRow | undefined) ?? null;
}

// Only identity fields: include sold and trashed records for historical analytics.
interface CatalogReviewCandidate {
  id: string;
  marca: string;
  modelo: string;
  no_description: boolean;
  few_photos: boolean;
  older_listing: boolean;
}

export async function listCatalogReviewCandidates(): Promise<CatalogReviewCandidate[]> {
  return await getSql()`SELECT id, marca, modelo, (btrim(COALESCE(descripcion, '')) = '') AS no_description,
      (COALESCE(cardinality(fotos), 0) < 3) AS few_photos,
      (fecha_agregacion < now() - interval '60 days') AS older_listing
    FROM autos WHERE deleted_at IS NULL AND sold_at IS NULL AND estado IS DISTINCT FROM 'Vendido'
      AND (btrim(COALESCE(descripcion, '')) = '' OR COALESCE(cardinality(fotos), 0) < 3 OR fecha_agregacion < now() - interval '60 days')
    ORDER BY fecha_agregacion ASC NULLS LAST, id LIMIT 8` as CatalogReviewCandidate[];
}

export async function getAnalyticsVehicleNames(ids?: string[]): Promise<VehicleIdentity[]> {
  if (ids === undefined) return (await getSql()`SELECT id, marca, modelo, anio FROM autos`) as VehicleIdentity[];
  if (!ids.length) return [];
  return (await getSql()`SELECT id, marca, modelo, anio FROM autos WHERE id = ANY(${ids}::uuid[])`) as VehicleIdentity[];
}

// Una única relación filtrada alimenta filas y total, también fuera de rango.
export async function getPaginatedCatalog({ query = '', estado = 'Todos', tipo_vehiculo = null, sortBy = 'price_desc', page = 1,
  pageSize = DEFAULT_PAGE_SIZE, completePublicCatalog = false, minPrice = null, maxPrice = null, currency = 'USD', trash = 'exclude', sold = 'exclude', inventory = undefined }: CatalogQuery, isAdmin = false): Promise<CatalogRows> {
  const sql = getSql();
  const { textTokens, isAuto, isManual } = extractSearchCriteria(query);
  const state = estado === 'Todos' ? null : estado;
  const projection = isAdmin ? 'fotos, fotos_historial, propietario, propietario_entidad, edit_revision::text AS edit_revision'
    : 'fotos';
  const needCorpus = textTokens.length > 0 || isAuto || isManual;
  const availabilityCondition = isAdmin && inventory === 'all' ? 'TRUE'
    : isAdmin && trash === 'only'
    ? 'deleted_at IS NOT NULL'
    : isAdmin && sold === 'only'
      ? "deleted_at IS NULL AND (sold_at IS NOT NULL OR estado = 'Vendido')"
      : "deleted_at IS NULL AND sold_at IS NULL AND (estado IS NULL OR estado <> 'Vendido')";
  // Los archivos admiten el orden por fechas elegido en el admin; sin él conservan el orden del evento.
  const orderBy = isAdmin && trash === 'only' && !['published_desc', 'published_asc', 'created_desc', 'created_asc'].includes(sortBy)
    ? 'deleted_at DESC, id DESC'
    : isAdmin && sold === 'only' && !['published_desc', 'published_asc', 'created_desc', 'created_asc'].includes(sortBy)
      ? 'sold_at DESC NULLS LAST, id DESC'
      : ORDER_BY[sortBy] || ORDER_BY.price_desc;
  const corpus = `COALESCE(marca, '') || ' ' || COALESCE(modelo, '') || ' ' || COALESCE(color, '') || ' ' ||
    COALESCE(combustible, '') || ' ' || COALESCE(transmision, '') || ' ' ||
    COALESCE(anio::text, '') || ' ' || COALESCE(descripcion, '')`;
  const adminCorpus = ` || ' ' || COALESCE(estado, '') || ' ' || COALESCE(kilometros::text, '') ||
    ' ' || COALESCE(precio::text, '') || ' ' || COALESCE(precio_ars::text, '')`;
  const corpusSql = needCorpus ? normalizeSearchSql(corpus + (isAdmin ? adminCorpus : '')) : "''::text";
  const transmissionSql = isAuto || isManual ? normalizeSearchSql('transmision') : 'NULL::text';
  const modelSql = isAuto || isManual ? normalizeSearchSql('modelo') : 'NULL::text';

  const rows = await sql`
    WITH catalog_config AS (
      SELECT COALESCE(MAX(valor) FILTER (WHERE clave = 'catalog_version'), '0') AS version,
        MAX(valor) FILTER (WHERE clave = 'usd_to_ars_rate') AS raw_rate
      FROM configuracion WHERE clave IN ('catalog_version', 'usd_to_ars_rate')
    ), catalog_state AS (
      SELECT version, CASE
        WHEN raw_rate ~ '^[+]?([0-9]+([.][0-9]*)?|[.][0-9]+)([eE][+-]?[0-9]+)?$' THEN raw_rate::numeric
        ELSE NULL END AS exchange_rate
      FROM catalog_config
    ), with_corpus AS (
      SELECT id, marca, modelo, color, combustible, transmision, ubicacion, anio, kilometros, precio, precio_ars, descripcion, estado, tipo_vehiculo,
        ${sql.unsafe(projection)}, md5(COALESCE(fotos, ARRAY[]::text[])::text) AS "photoRevision", COALESCE(cardinality(fotos), 0) AS fotos_total, fecha_agregacion, updated_at, deleted_at, sold_at,
        COALESCE(updated_at, fecha_agregacion)::text AS revision,
        catalog_state.exchange_rate AS catalog_exchange_rate,
        COALESCE(precio_ars, precio * catalog_state.exchange_rate) AS effective_price,
        ${sql.unsafe(corpusSql)} AS clean_corpus, ${sql.unsafe(transmissionSql)} AS clean_transmission,
        ${sql.unsafe(modelSql)} AS clean_model
      FROM autos CROSS JOIN catalog_state
      WHERE ${sql.unsafe(availabilityCondition)}
    ), filtered AS (
      SELECT * FROM with_corpus
      WHERE NOT EXISTS (
        SELECT 1 FROM unnest(${textTokens}::text[]) AS term(value) WHERE strpos(clean_corpus, term.value) = 0
      )
        AND (${!isAuto}::boolean OR (
          clean_transmission LIKE '%automat%' OR
          clean_transmission LIKE '%cvt%' OR
          clean_corpus ILIKE '%caja automatica%' OR
          clean_corpus ILIKE '%transmision automatica%' OR
          clean_corpus ILIKE '%transmision: automatica%' OR
          clean_corpus ILIKE '%transmision cvt%' OR
          clean_corpus ILIKE '%transmision: cvt%' OR
          clean_corpus ILIKE '%caja cvt%' OR
          clean_corpus ILIKE '%continuamente variable%' OR
          clean_corpus ILIKE '%tiptronic%' OR
          clean_corpus ILIKE '%dsg%' OR
          clean_corpus ILIKE '%powershift%' OR
          clean_corpus ILIKE '%cvt%' OR
          clean_model ~ '\\y(at|6at|aut|tiptronic|cvt|dsg)\\y'
        ))
        AND (${!isManual}::boolean OR (
          clean_transmission LIKE '%manual%' OR
          clean_transmission LIKE '%mecanic%' OR
          clean_corpus ILIKE '%caja manual%' OR
          clean_corpus ILIKE '%transmision manual%' OR
          clean_corpus ILIKE '%transmision: manual%' OR
          clean_corpus ILIKE '%caja mecanica%' OR
          clean_corpus ILIKE '%manual de%' OR
          clean_model ~ '\\y(mt|manual)\\y'
        ))
        AND (${state}::text IS NULL OR estado = ${state})
        AND (${tipo_vehiculo}::text IS NULL OR tipo_vehiculo = ${tipo_vehiculo})
        AND (${minPrice}::numeric IS NULL OR
          CASE WHEN ${currency} = 'ARS' THEN COALESCE(precio_ars, precio * catalog_exchange_rate)
            ELSE COALESCE(precio, precio_ars / NULLIF(catalog_exchange_rate, 0)) END >= ${minPrice}::numeric)
        AND (${maxPrice}::numeric IS NULL OR
          CASE WHEN ${currency} = 'ARS' THEN COALESCE(precio_ars, precio * catalog_exchange_rate)
            ELSE COALESCE(precio, precio_ars / NULLIF(catalog_exchange_rate, 0)) END <= ${maxPrice}::numeric)
    ), paged AS (
      SELECT * FROM filtered ORDER BY ${sql.unsafe(orderBy)}
      LIMIT ${completePublicCatalog && !isAdmin ? null : pageSize} OFFSET ${(page - 1) * pageSize}
    )
    SELECT (SELECT COUNT(*)::int FROM filtered) AS total,
      COALESCE((SELECT jsonb_agg(to_jsonb(paged) - CASE WHEN ${isAdmin} THEN ARRAY[]::text[] ELSE ARRAY['fecha_agregacion', 'updated_at'] END
        - ARRAY['effective_price', 'clean_corpus', 'clean_transmission', 'clean_model', 'catalog_exchange_rate']
        ORDER BY ${sql.unsafe(orderBy)}) FROM paged), '[]'::jsonb) AS data,
      (SELECT version FROM catalog_state) AS version,
      (SELECT exchange_rate FROM catalog_state) AS "exchangeRate"
  `;
  return (rows[0] as CatalogRows | undefined) ?? { data: [], total: 0 };
}

export async function getAutoById(id: string, includeArchived = false): Promise<VehicleDetail | null> {
  const sql = getSql();
  const availabilityCondition = includeArchived ? '' : "AND deleted_at IS NULL AND sold_at IS NULL AND (estado IS NULL OR estado <> 'Vendido')";
  const rows = await sql`
    SELECT id, marca, modelo, color, combustible, transmision, ubicacion, anio, kilometros, precio, precio_ars, descripcion, estado, tipo_vehiculo, fotos, financiacion_detalle, deleted_at, sold_at,
      md5(COALESCE(fotos, ARRAY[]::text[])::text) AS "photoRevision",
      ${sql.unsafe(includeArchived ? 'fotos_historial, propietario, propietario_entidad, edit_revision::text AS edit_revision,' : '')}
      COALESCE(updated_at, fecha_agregacion)::text AS revision,
      COALESCE((SELECT valor FROM configuracion WHERE clave = 'catalog_version'), '0') AS version
    FROM autos WHERE id = ${id} ${sql.unsafe(availabilityCondition)} LIMIT 1
  `;
  return (rows[0] as VehicleDetail | undefined) ?? null;
}

async function insertAuto({ marca, modelo, color, combustible, transmision, ubicacion = 'Resistencia, Chaco', anio, kilometros, precio, precio_ars, descripcion, estado, tipo_vehiculo = 'auto', fotos, fotos_historial = {}, financiacion_detalle = null, propietario = null, propietario_entidad = null }: CreateVehicle, requestId: string | null, operation?: AdminOperation): Promise<string | null> {
  const rows = await writeAdminOperation(operation, (sql, guard) => sql`
    INSERT INTO autos (id, marca, modelo, color, combustible, transmision, ubicacion, anio, kilometros, precio, precio_ars, descripcion, estado, tipo_vehiculo, fotos, fotos_historial, financiacion_detalle, propietario, propietario_entidad, updated_at)
    SELECT COALESCE(${requestId}::uuid, gen_random_uuid()), ${marca}, ${modelo}, ${color || null}, ${combustible || null}, ${transmision || null}, ${ubicacion || 'Resistencia, Chaco'}, ${anio}, ${kilometros}, ${precio}, ${precio_ars}, ${descripcion}, ${estado}, ${tipo_vehiculo}, ${fotos}, ${JSON.stringify(fotos_historial)}::jsonb, ${financiacion_detalle || null}, ${propietario}, ${propietario === 'Otra entidad' ? propietario_entidad : null}, CURRENT_TIMESTAMP WHERE ${guard}
    ON CONFLICT (id) DO NOTHING
    RETURNING id
  `);
  return rows[0]?.id ?? null;
}

export async function createAuto(data: CreateVehicle): Promise<string> {
  const id = await insertAuto(data, null);
  if (!id) throw new Error('No se pudo generar un identificador de vehículo.');
  return id;
}

export const createAutoOnce = (data: CreateVehicle, requestId: string, operation?: AdminOperation) => insertAuto(data, requestId, operation);

export async function updateAuto(id: string, { marca, modelo, color, combustible, transmision, ubicacion = 'Resistencia, Chaco', anio, kilometros, precio, precio_ars, descripcion, estado, tipo_vehiculo, fotos, fotos_historial, financiacion_detalle, propietario, propietario_entidad }: UpdateVehicle, expectedRevision: string | null = null, operation?: AdminOperation): Promise<InventoryUpdateRow | null> {
  const rows = await writeAdminOperation(operation, (sql, guard) => sql`
    WITH previous AS (
      SELECT fotos, fotos_historial, financiacion_foto_url,
        COALESCE((SELECT status <> 'completed' FROM flyer_analysis_jobs
          WHERE auto_id = ${id} ORDER BY id DESC LIMIT 1), false) AS analysis_pending
      FROM autos WHERE id = ${id} AND ${guard} AND (${expectedRevision}::text IS NULL OR
        CASE WHEN left(${expectedRevision}::text, 5) = 'edit:' THEN 'edit:' || edit_revision::text
          ELSE COALESCE(updated_at, fecha_agregacion)::text END = ${expectedRevision}::text) FOR UPDATE
    ), updated AS (
      UPDATE autos SET marca = ${marca}, modelo = ${modelo}, color = ${color || null}, combustible = ${combustible || null},
        transmision = ${transmision || null}, ubicacion = ${ubicacion || 'Resistencia, Chaco'}, anio = ${anio}, kilometros = ${kilometros},
        precio = ${precio}, precio_ars = ${precio_ars}, descripcion = ${descripcion}, estado = ${estado}, tipo_vehiculo = COALESCE(${tipo_vehiculo ?? null}, autos.tipo_vehiculo),
        fotos = ${fotos},
        fotos_historial = COALESCE((SELECT jsonb_object_agg(key, value)
          FROM jsonb_each(COALESCE(${fotos_historial === undefined ? null : JSON.stringify(fotos_historial)}::jsonb, autos.fotos_historial))
          WHERE key = ANY(${fotos}::text[])), '{}'::jsonb),
        propietario = CASE WHEN ${propietario !== undefined} THEN ${propietario ?? null} ELSE autos.propietario END,
        propietario_entidad = CASE WHEN ${propietario !== undefined} THEN ${propietario === 'Otra entidad' ? propietario_entidad : null} ELSE autos.propietario_entidad END,
        financiacion_detalle = CASE
          WHEN cardinality(${fotos}::text[]) = 0 THEN NULL
          WHEN ${financiacion_detalle !== undefined} THEN ${financiacion_detalle}
          ELSE autos.financiacion_detalle
        END,
        updated_at = CURRENT_TIMESTAMP
      FROM previous WHERE autos.id = ${id}
      RETURNING autos.id, autos.fotos, autos.fotos_historial, autos.edit_revision::text AS edit_revision,
        CASE WHEN autos.deleted_at IS NULL AND autos.sold_at IS NULL AND autos.estado IS DISTINCT FROM 'Vendido'
          THEN jsonb_build_object(
            'id', autos.id, 'marca', autos.marca, 'modelo', autos.modelo, 'color', autos.color,
            'combustible', autos.combustible, 'transmision', autos.transmision, 'ubicacion', autos.ubicacion,
            'anio', autos.anio, 'kilometros', autos.kilometros, 'precio', autos.precio, 'precio_ars', autos.precio_ars,
            'descripcion', autos.descripcion, 'estado', autos.estado, 'tipo_vehiculo', autos.tipo_vehiculo,
            'fotos', autos.fotos, 'photoRevision', md5(COALESCE(autos.fotos, ARRAY[]::text[])::text), 'fotos_total', COALESCE(cardinality(autos.fotos), 0),
            'revision', COALESCE(autos.updated_at, autos.fecha_agregacion)::text)
        END AS catalog_entry
    ), removed AS (
      SELECT COALESCE(array_agg(url), ARRAY[]::text[]) AS urls
      FROM (SELECT unnest(auto_photo_urls(previous.fotos, previous.fotos_historial)) AS url FROM previous
            EXCEPT SELECT unnest(auto_photo_urls(updated.fotos, updated.fotos_historial)) AS url FROM updated) difference
    ), removed_photos AS (
      SELECT COALESCE(array_agg(url), ARRAY[]::text[]) AS urls
      FROM (SELECT unnest(previous.fotos) AS url FROM previous
            EXCEPT SELECT unnest(${fotos}::text[]) AS url) difference
    ), added AS (
      SELECT COALESCE(array_agg(url), ARRAY[]::text[]) AS urls
      FROM (SELECT unnest(${fotos}::text[]) AS url
            EXCEPT SELECT unnest(previous.fotos) AS url FROM previous) difference
    ), queued AS (
      INSERT INTO media_cleanup_jobs (urls, next_attempt_at)
      SELECT removed.urls, now() + interval '49 hours' FROM removed, updated WHERE cardinality(removed.urls) > 0
      RETURNING id
    ), result AS (
    SELECT updated.id, updated.edit_revision, updated.catalog_entry, removed.urls AS cleanup_urls,
      added.urls AS added_urls,
      (cardinality(added.urls) > 0 OR cardinality(removed_photos.urls) > 0) AS photos_changed,
      (cardinality(added.urls) > 0 OR (cardinality(removed_photos.urls) > 0 AND
        (SELECT financiacion_foto_url IS NULL OR NOT financiacion_foto_url = ANY(${fotos}::text[])
          OR analysis_pending FROM previous))) AS needs_flyer_scan,
      (SELECT id FROM queued LIMIT 1) AS cleanup_job_id
    FROM updated CROSS JOIN removed CROSS JOIN removed_photos CROSS JOIN added
    )
    ${sql.unsafe(operation ? '' : 'SELECT * FROM result')}
  `, true);
  return (rows[0] as InventoryUpdateRow | undefined) ?? null;
}

export async function deleteAuto(id: string, operation?: AdminOperation): Promise<{ id: string; soft_deleted: boolean; deleted_at?: string } | null> {
  // La eliminación física ocurre únicamente en emptyTrash/purgeExpiredTrash.
  const rows = await writeAdminOperation(operation, (sql, guard) => sql`
    UPDATE autos SET deleted_at = NOW(), updated_at = NOW()
    WHERE id = ${id} AND deleted_at IS NULL AND ${guard}
    RETURNING id, deleted_at
  `);
  if (rows[0]) return { id: rows[0].id, soft_deleted: true, deleted_at: rows[0].deleted_at };

  if (operation) return null;

  // Un segundo DELETE conserva el auto en la papelera de forma idempotente.
  const soft = await getSql()`
    SELECT id FROM autos WHERE id = ${id} AND deleted_at IS NOT NULL LIMIT 1
  `;
  return soft[0] ? { id: soft[0].id, soft_deleted: true } : null;
}

export async function restoreAuto(id: string, operation?: AdminOperation): Promise<(VehicleStatus & { estado: string | null }) | null> {
  const rows = await writeAdminOperation(operation, (sql, guard) => sql`
    UPDATE autos
    SET deleted_at = NULL, updated_at = CURRENT_TIMESTAMP
    WHERE id = ${id} AND deleted_at IS NOT NULL AND ${guard}
      AND (${operation?.trashDate ?? null}::timestamptz IS NULL OR deleted_at = ${operation?.trashDate ?? null}::timestamptz)
    RETURNING id, sold_at, estado
  `);
  return (rows[0] as (VehicleStatus & { estado: string | null }) | undefined) ?? null;
}

export async function markAutoSold(id: string, operation?: AdminOperation): Promise<VehicleStatus | null> {
  const rows = await writeAdminOperation(operation, (sql, guard) => sql`
    UPDATE autos
    SET updated_at = CASE WHEN sold_at IS NULL AND estado IS DISTINCT FROM 'Vendido' THEN NOW() ELSE updated_at END,
        sold_at = CASE WHEN estado = 'Vendido' THEN sold_at ELSE COALESCE(sold_at, NOW()) END
    WHERE id = ${id} AND deleted_at IS NULL AND ${guard}
    RETURNING id, sold_at
  `);
  return (rows[0] as VehicleStatus | undefined) ?? null;
}

export async function unmarkAutoSold(id: string, condition?: CarState, operation?: AdminOperation): Promise<VehicleStatus | null> {
  const rows = await writeAdminOperation(operation, (sql, guard) => sql`
    UPDATE autos
    SET updated_at = CASE WHEN sold_at IS NOT NULL OR estado = 'Vendido' THEN NOW() ELSE updated_at END,
        sold_at = NULL,
        estado = CASE WHEN estado = 'Vendido' THEN ${condition ?? null} ELSE estado END
    WHERE id = ${id} AND deleted_at IS NULL AND ${guard}
      AND (estado IS DISTINCT FROM 'Vendido' OR ${condition ?? null}::text IS NOT NULL)
    RETURNING id, sold_at
  `);
  return (rows[0] as VehicleStatus | undefined) ?? null;
}

export async function permanentlyDeleteAuto(id: string, operation?: AdminOperation): Promise<{ id: string } | null> {
  const rows = await writeAdminOperation(operation, (sql, guard) => sql`
    DELETE FROM autos WHERE id = ${id} AND deleted_at IS NOT NULL AND ${guard}
      AND (${operation?.trashDate ?? null}::timestamptz IS NULL OR deleted_at = ${operation?.trashDate ?? null}::timestamptz) RETURNING id
  `);
  return (rows[0] as { id: string } | undefined) ?? null;
}

export async function emptyTrash(targets?: readonly TrashTarget[], operation?: AdminOperation): Promise<{ count: number }> {
  const requested = targets ? JSON.stringify(targets) : null;
  const rows = await writeAdminOperation(operation, (sql, guard) => sql`
    WITH deleted AS (
      DELETE FROM autos WHERE deleted_at IS NOT NULL AND ${guard}
        AND (${requested}::text IS NULL OR EXISTS (
          SELECT 1 FROM jsonb_to_recordset(${requested}::jsonb) AS target(id uuid, deleted_at timestamptz)
          WHERE target.id = autos.id AND target.deleted_at = autos.deleted_at
        )) RETURNING id, fotos
    ), result AS (
      SELECT count(*)::int AS count FROM deleted HAVING ${guard}
    )
    ${sql.unsafe(operation ? '' : 'SELECT * FROM result')}
  `, true);
  return (rows[0] as { count: number } | undefined) ?? { count: 0 };
}

export async function purgeExpiredTrash(retentionDays = 30): Promise<number> {
  const sql = getSql();
  const rows = await sql`
    WITH deleted AS (
      DELETE FROM autos
      WHERE deleted_at IS NOT NULL
        AND deleted_at < NOW() - (${retentionDays} || ' days')::interval
      RETURNING id, fotos
    )
    SELECT count(*)::int AS count
    FROM deleted
  `;
  return rows[0]?.count || 0;
}

// Fotos y revisión viajan juntas: una respuesta antigua de CDN nunca debe
// etiquetarse con la revisión que otro endpoint acaba de publicar.
export async function getAutoPhotoSnapshot(id: string, includeArchived = false): Promise<{
  fotos: string[]; revision: string; version: string; photoRevision: string;
} | null> {
  const sql = getSql();
  const availabilityCondition = includeArchived ? '' : "AND deleted_at IS NULL AND sold_at IS NULL AND (estado IS NULL OR estado <> 'Vendido')";
  const rows = await sql`
    SELECT COALESCE(fotos, ARRAY[]::text[]) AS fotos, md5(COALESCE(fotos, ARRAY[]::text[])::text) AS "photoRevision",
      COALESCE(updated_at, fecha_agregacion)::text AS revision,
      COALESCE((SELECT valor FROM configuracion WHERE clave = 'catalog_version'), '0') AS version
    FROM autos WHERE id = ${id} ${sql.unsafe(availabilityCondition)} LIMIT 1
  `;
  return (rows[0] as { fotos: string[]; revision: string; version: string; photoRevision: string } | undefined) ?? null;
}

export async function getReferencedPhotos(urls: string[]): Promise<string[]> {
  const rows = await getSql()`SELECT DISTINCT url FROM autos,
    unnest(auto_photo_urls(fotos, fotos_historial)) url WHERE url = ANY(${urls}::text[])`;
  return rows.map(row => row.url);
}

interface AgentStockRow {
  id: string;
  marca: string | null;
  modelo: string | null;
  anio: number | null;
  kilometros: number | null;
  estado: string | null;
  precio: number | string | null;
  precio_ars: number | string | null;
  foto_principal: string | null;
}

export async function getAgentInventorySnapshot() {
  const [snapshot] = await getSql()`
    WITH stock AS (
      SELECT id, marca, modelo, color, combustible, transmision, ubicacion, anio, kilometros, precio,
        precio_ars, descripcion, estado, financiacion_detalle, fotos[1] AS foto_principal, updated_at
      FROM autos WHERE deleted_at IS NULL AND sold_at IS NULL AND (estado IS NULL OR estado != 'Vendido')
      ORDER BY updated_at DESC, id DESC LIMIT 200
    )
    SELECT COALESCE(jsonb_agg(to_jsonb(stock) - 'updated_at' ORDER BY updated_at DESC, id DESC), '[]'::jsonb) AS cars,
      (SELECT valor FROM configuracion WHERE clave = ${EXCHANGE_RATE_KEY}) AS rate
    FROM stock
  `;
  return { cars: (snapshot?.cars ?? []) as AgentStockRow[], rate: snapshot?.rate };
}

export async function getSitemapCars(): Promise<{ id: string; updated_at: Date | string | null }[]> {
  const rows = await getSql()`SELECT id, updated_at FROM autos WHERE deleted_at IS NULL AND sold_at IS NULL AND (estado IS NULL OR estado != 'Vendido') ORDER BY id DESC LIMIT 500`;
  return rows as { id: string; updated_at: Date | string | null }[];
}

export async function getCarSummariesByIds(ids: string[]) {
  const rows = await getSql()`
    SELECT (SELECT valor FROM configuracion WHERE clave = 'catalog_version') AS version,
      COALESCE(jsonb_agg(car), '[]'::jsonb) AS cars
    FROM (
      SELECT id, marca, modelo, color, combustible, transmision, ubicacion, anio, kilometros, precio, precio_ars, descripcion, estado,
        CASE WHEN cardinality(fotos) > 0 THEN ARRAY[fotos[1]] ELSE ARRAY[]::text[] END AS fotos,
        md5(COALESCE(fotos, ARRAY[]::text[])::text) AS "photoRevision",
        COALESCE(cardinality(fotos), 0) AS fotos_total,
        COALESCE(updated_at, fecha_agregacion)::text AS revision
      FROM autos WHERE id = ANY(${ids}::uuid[]) AND deleted_at IS NULL AND sold_at IS NULL AND (estado IS NULL OR estado != 'Vendido')
    ) car
  `;
  return { version: rows[0]?.version as string | null | undefined, cars: (rows[0]?.cars ?? []) as Record<string, unknown>[] };
}
