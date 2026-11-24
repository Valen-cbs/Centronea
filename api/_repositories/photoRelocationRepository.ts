import { getSql } from '../_lib/db.ts';

interface PhotoReferences {
  fotos: string[] | null;
  fotos_historial: Record<string, { url: string; savedAt: string }[]>;
  financiacion_foto_url: string | null;
}

export interface VehiclePhotoReferences extends PhotoReferences {
  id: string;
  revision: string;
  financiacion_detalle: string | null;
}

export async function listLegacyVehiclePhotos(): Promise<VehiclePhotoReferences[]> {
  return await getSql()`
    SELECT id, COALESCE(updated_at, fecha_agregacion)::text AS revision,
      fotos, fotos_historial, financiacion_detalle, financiacion_foto_url
    FROM autos
    WHERE EXISTS (
      SELECT 1 FROM unnest(auto_photo_urls(fotos, fotos_historial)) AS legacy(url)
      WHERE legacy.url LIKE '%/autos/uploads/foto-%-full.%'
    )
    ORDER BY id
  ` as VehiclePhotoReferences[];
}

/** Confirma la reubicación sólo si la ficha sigue siendo la que se copió. */
export async function relocateVehiclePhotoReferences(
  before: VehiclePhotoReferences, after: PhotoReferences, replacements: ReadonlyMap<string, string>,
  signal: AbortSignal,
) {
  const sql = getSql();
  const { id, revision, financiacion_detalle: financing } = before;
  const urlMap = JSON.stringify(Object.fromEntries(replacements));
  const [result] = await sql.transaction([
    sql`
      WITH migrated AS (
        UPDATE autos SET fotos = ${after.fotos}::text[], fotos_historial = ${JSON.stringify(after.fotos_historial)}::jsonb,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ${id} AND COALESCE(updated_at, fecha_agregacion)::text = ${revision}
          AND fotos IS NOT DISTINCT FROM ${before.fotos}::text[]
          AND fotos_historial = ${JSON.stringify(before.fotos_historial)}::jsonb
          AND financiacion_detalle IS NOT DISTINCT FROM ${financing}::text
          AND financiacion_foto_url IS NOT DISTINCT FROM ${before.financiacion_foto_url}::text
        RETURNING id
      )
      SELECT EXISTS(SELECT 1 FROM migrated) AS moved,
        set_config('centronea.relocated_vehicle', COALESCE((SELECT id::text FROM migrated), ''), true) AS vehicle,
        set_config('centronea.previous_flyer', COALESCE(
          (SELECT max(id)::text FROM flyer_analysis_jobs WHERE auto_id = ${id}), ''), true) AS flyer
    `,
    // El trigger de edición de fotos borra la financiación cuando cambia su URL.
    // Restaurarla en la misma transacción porque los bytes se verificaron en R2.
    sql`
      UPDATE autos SET financiacion_detalle = ${financing}, financiacion_foto_url = ${after.financiacion_foto_url}
      WHERE id = ${id} AND current_setting('centronea.relocated_vehicle', true) = ${id}::text AND (
        financiacion_detalle IS DISTINCT FROM ${financing}::text
        OR financiacion_foto_url IS DISTINCT FROM ${after.financiacion_foto_url}::text
      )
    `,
    sql`
      UPDATE flyer_analysis_jobs pending
      SET checked_urls = ARRAY(SELECT COALESCE(${urlMap}::jsonb ->> url, url) FROM unnest(previous.checked_urls) AS url),
        candidate_urls = CASE WHEN previous.candidate_urls IS NULL THEN pending.candidate_urls ELSE ARRAY(
          SELECT COALESCE(${urlMap}::jsonb ->> url, url) FROM unnest(previous.candidate_urls) AS url
        ) END,
        status = CASE WHEN previous.status = 'completed' THEN 'completed' ELSE 'pending' END,
        processed_at = CASE WHEN previous.status = 'completed' THEN previous.processed_at ELSE NULL END
      FROM flyer_analysis_jobs previous
      WHERE previous.id = NULLIF(current_setting('centronea.previous_flyer', true), '')::bigint
        AND pending.auto_id = ${id} AND current_setting('centronea.relocated_vehicle', true) = ${id}::text
        AND pending.id > previous.id AND pending.created_at = now() AND pending.status = 'pending'
    `,
    sql`
      INSERT INTO media_cleanup_jobs (urls, next_attempt_at)
      SELECT ${[...replacements.keys()]}::text[], now() + interval '49 hours'
      WHERE current_setting('centronea.relocated_vehicle', true) = ${id}::text
    `,
  ], { fetchOptions: { signal } });
  return result[0]?.moved === true;
}
