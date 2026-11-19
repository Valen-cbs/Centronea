import { getSql } from '../_lib/db.ts';

export interface FlyerReservation {
  id: string | number;
  auto_id: string;
  attempts: number;
  candidate_urls?: string[] | null;
  checked_urls?: string[] | null;
  fotos?: string[] | null;
  financiacion_detalle?: string | null;
  financiacion_foto_url?: string | null;
}

type ReservationKey = Pick<FlyerReservation, 'id' | 'attempts'>;

/** Reserva atómica; processed_at también identifica el inicio de una reserva. */
export async function claimFlyerJobs(limit = 1, { autoId = null, fotos = null }: {
  autoId?: string | null; fotos?: string[] | null;
} = {}): Promise<FlyerReservation[]> {
  const rows = await getSql()`
    WITH superseded AS (
      UPDATE flyer_analysis_jobs old_job
      SET status = 'completed', processed_at = now(), last_error = 'Trabajo reemplazado por una edición posterior.'
      WHERE status <> 'completed' AND EXISTS (SELECT 1 FROM flyer_analysis_jobs newer
        WHERE newer.auto_id = old_job.auto_id AND newer.id > old_job.id)
      RETURNING id
    ), expired AS (
      UPDATE flyer_analysis_jobs
      SET status = 'failed', processed_at = now(),
        last_error = 'Último intento interrumpido; reintentos agotados.'
      WHERE status = 'processing' AND attempts >= 3
        AND (processed_at IS NULL OR processed_at < now() - interval '10 minutes')
        AND NOT EXISTS (SELECT 1 FROM flyer_analysis_jobs newer
          WHERE newer.auto_id = flyer_analysis_jobs.auto_id AND newer.id > flyer_analysis_jobs.id)
      RETURNING id
    ), candidates AS (
      SELECT j.id
      FROM flyer_analysis_jobs j
      JOIN autos a ON a.id = j.auto_id
      WHERE j.attempts < 3 AND (
        j.status = 'pending'
        OR (j.status = 'failed' AND (j.processed_at IS NULL OR j.processed_at < now() - interval '5 minutes'))
        OR (j.status = 'processing' AND (j.processed_at IS NULL OR j.processed_at < now() - interval '10 minutes'))
      )
      AND NOT EXISTS (SELECT 1 FROM flyer_analysis_jobs newer
        WHERE newer.auto_id = j.auto_id AND newer.id > j.id)
      AND (${autoId}::uuid IS NULL OR j.auto_id = ${autoId}::uuid)
      AND (${fotos}::text[] IS NULL OR (COALESCE(a.fotos, ARRAY[]::text[]) @> ${fotos}::text[]
        AND COALESCE(a.fotos, ARRAY[]::text[]) <@ ${fotos}::text[]))
      ORDER BY j.created_at, j.id
      LIMIT ${limit}
      FOR UPDATE OF j SKIP LOCKED
    ), claimed AS (
      UPDATE flyer_analysis_jobs j
      SET status = 'processing', attempts = j.attempts + 1, processed_at = now(), last_error = NULL
      FROM candidates c WHERE j.id = c.id
      RETURNING j.id, j.auto_id, j.attempts, j.candidate_urls, j.checked_urls
    )
    SELECT c.*, COALESCE(a.fotos, ARRAY[]::text[]) AS fotos,
      a.financiacion_detalle, a.financiacion_foto_url
    FROM claimed c JOIN autos a ON a.id = c.auto_id
  `;
  return rows as FlyerReservation[];
}

/** Confirma únicamente la reserva propia y las fotos que efectivamente se analizaron. */
export async function completeFlyerAnalysis(
  autoId: string, fotos: string[], summary: string | null, job: ReservationKey, photoUrl: string | null = null,
) {
  const rows = await getSql()`
    WITH locked_job AS (
      SELECT id FROM flyer_analysis_jobs
      WHERE id = ${job.id}::bigint AND attempts = ${job.attempts}::int
        AND auto_id = ${autoId}::uuid AND status = 'processing'
      FOR UPDATE
    ), updated_car AS (
      UPDATE autos SET financiacion_detalle = ${summary}, financiacion_foto_url = ${photoUrl},
        updated_at = CASE WHEN financiacion_detalle IS DISTINCT FROM ${summary}::text
          OR financiacion_foto_url IS DISTINCT FROM ${photoUrl}::text THEN CURRENT_TIMESTAMP ELSE updated_at END
      WHERE id = ${autoId} AND COALESCE(fotos, ARRAY[]::text[]) @> ${fotos}::text[]
        AND COALESCE(fotos, ARRAY[]::text[]) <@ ${fotos}::text[]
        AND NOT EXISTS (SELECT 1 FROM flyer_analysis_jobs newer
          WHERE newer.auto_id = ${autoId}::uuid AND newer.id > ${job.id}::bigint)
        AND EXISTS (SELECT 1 FROM locked_job)
      RETURNING id
    ), completed_job AS (
      UPDATE flyer_analysis_jobs SET status = 'completed', processed_at = now(),
        last_error = CASE WHEN EXISTS (SELECT 1 FROM updated_car) THEN NULL
          ELSE 'Fotos reemplazadas; resultado descartado.' END
      WHERE id IN (SELECT id FROM locked_job)
      RETURNING id
    )
    SELECT EXISTS (SELECT 1 FROM updated_car) AS applied,
      EXISTS (SELECT 1 FROM completed_job) AS completed
  `;
  return rows[0]?.applied === true;
}

/** Las negativas se guardan en el trabajo, sin invalidar el catálogo público. */
export async function recordNonFinancingPhoto(job: ReservationKey, url: string) {
  const rows = await getSql()`
    UPDATE flyer_analysis_jobs SET checked_urls = array_append(checked_urls, ${url})
    WHERE id = ${job.id} AND attempts = ${job.attempts} AND status = 'processing'
      AND NOT ${url} = ANY(checked_urls)
      AND NOT EXISTS (SELECT 1 FROM flyer_analysis_jobs newer
        WHERE newer.auto_id = flyer_analysis_jobs.auto_id AND newer.id > flyer_analysis_jobs.id)
    RETURNING id
  `;
  return rows.length > 0;
}

export async function failFlyerJob(job: ReservationKey, error: string, { continueScan = false } = {}) {
  await getSql()`
    UPDATE flyer_analysis_jobs
    SET status = ${continueScan ? 'pending' : 'failed'},
      attempts = attempts - ${continueScan ? 1 : 0},
      last_error = ${String(error).slice(0, 1000)}, processed_at = now()
    WHERE id = ${job.id} AND attempts = ${job.attempts} AND status = 'processing'
  `;
}
