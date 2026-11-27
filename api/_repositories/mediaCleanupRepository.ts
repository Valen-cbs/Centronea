import { getSql } from '../_lib/db.ts';

export type CleanupJobId = string | number;
export interface MediaCleanupJob {
  id: CleanupJobId;
  urls: string[];
  lease: string;
}

/** Persiste compensaciones de subidas que todavía no pertenecen a un vehículo. */
export async function enqueueMediaCleanup(urls: string[], errorMessage: string, notBefore?: string): Promise<CleanupJobId | undefined> {
  const rows = await getSql()`
    INSERT INTO media_cleanup_jobs (urls, last_error, next_attempt_at)
    VALUES (${urls}::text[], ${String(errorMessage).slice(0, 1000)}, COALESCE(${notBefore ?? null}::timestamptz, now()))
    RETURNING id
  `;
  return rows[0]?.id;
}

export async function claimMediaCleanupJobs(limit: number): Promise<MediaCleanupJob[]> {
  // La reserva dura más que el máximo de ejecución de las rutas que procesan la cola.
  const rows = await getSql()`
    WITH eligible AS (
      SELECT id FROM media_cleanup_jobs
      WHERE processed_at IS NULL AND next_attempt_at <= now()
        AND (lease_until IS NULL OR lease_until <= now())
      ORDER BY next_attempt_at, id
      LIMIT ${limit}
      FOR UPDATE SKIP LOCKED
    )
    UPDATE media_cleanup_jobs jobs
    SET lease_until = now() + interval '10 minutes'
    FROM eligible
    WHERE jobs.id = eligible.id
    RETURNING jobs.id, jobs.urls, jobs.lease_until::text AS lease
  `;
  return Array.isArray(rows) ? rows as MediaCleanupJob[] : [];
}

export async function markMediaCleanupComplete({ id, lease }: MediaCleanupJob) {
  const rows = await getSql()`
    UPDATE media_cleanup_jobs
    SET processed_at = now(), last_error = NULL, lease_until = NULL
    WHERE id = ${id} AND processed_at IS NULL AND lease_until = ${lease}::timestamptz
    RETURNING id
  `;
  return rows.length > 0;
}

export async function markMediaCleanupFailed({ id, lease }: MediaCleanupJob, errorMessage: string) {
  await getSql()`
    UPDATE media_cleanup_jobs
    SET attempts = attempts + 1,
        last_error = ${String(errorMessage).slice(0, 1000)},
        next_attempt_at = now() + make_interval(secs => LEAST(3600, 30 * power(2, LEAST(attempts, 7)))::int),
        lease_until = NULL
    WHERE id = ${id} AND processed_at IS NULL AND lease_until = ${lease}::timestamptz
  `;
}
