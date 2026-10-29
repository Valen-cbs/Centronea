import { getSql } from '../_lib/db.js';

/** Persiste compensaciones de subidas que todavía no pertenecen a un vehículo. */
export async function enqueueMediaCleanup(urls, errorMessage) {
  const rows = await getSql()`
    INSERT INTO media_cleanup_jobs (urls, last_error)
    VALUES (${urls}::text[], ${String(errorMessage).slice(0, 1000)})
    RETURNING id
  `;
  return rows[0]?.id;
}

export async function getPendingMediaCleanupJobs(limit = 25) {
  const rows = await getSql()`
    SELECT id, urls, attempts
    FROM media_cleanup_jobs
    WHERE processed_at IS NULL AND next_attempt_at <= now()
    ORDER BY next_attempt_at, id
    LIMIT ${limit}
  `;
  return Array.isArray(rows) ? rows : [];
}

export async function markMediaCleanupComplete(id) {
  await getSql()`
    UPDATE media_cleanup_jobs
    SET processed_at = now(), last_error = NULL
    WHERE id = ${id} AND processed_at IS NULL
  `;
}

export async function markMediaCleanupFailed(id, errorMessage) {
  await getSql()`
    UPDATE media_cleanup_jobs
    SET attempts = attempts + 1,
        last_error = ${String(errorMessage).slice(0, 1000)},
        next_attempt_at = now() + make_interval(secs => LEAST(3600, 30 * power(2, LEAST(attempts, 7)))::int)
    WHERE id = ${id} AND processed_at IS NULL
  `;
}
