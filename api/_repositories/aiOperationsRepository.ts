import { getSql } from '../_lib/db.ts';
import { aiPolicySchema, defaultAiPolicy } from '../../shared/aiPolicy.ts';
import type { AiPolicy, AiUsageDay, AiWorkflow, CatalogReport, ModelRef, PolicyRevision } from '../../shared/aiPolicy.ts';

function readRevision(row?: Record<string, unknown>): PolicyRevision {
  return row ? { revision: Number(row.revision), policy: aiPolicySchema.parse(row.policy), canRestore: row.can_restore === true }
    : { revision: 0, policy: defaultAiPolicy, canRestore: false };
}

export async function getPolicyRevision() {
  const [row] = await getSql()`SELECT revision, policy, previous_policy IS NOT NULL AS can_restore FROM ai_model_policy`;
  return readRevision(row);
}

export async function publishPolicy(revision: number, policy: AiPolicy): Promise<PolicyRevision | null> {
  const sql = getSql();
  const rows = revision === 0
    ? await sql`INSERT INTO ai_model_policy (revision, policy, previous_policy)
        VALUES (1, ${JSON.stringify(policy)}::jsonb, ${JSON.stringify(defaultAiPolicy)}::jsonb)
        ON CONFLICT DO NOTHING RETURNING revision, policy, true AS can_restore`
    : await sql`UPDATE ai_model_policy SET previous_policy = policy, policy = ${JSON.stringify(policy)}::jsonb, revision = revision + 1
        WHERE revision = ${revision} RETURNING revision, policy, true AS can_restore`;
  return rows[0] ? readRevision(rows[0]) : null;
}

export async function restorePolicy(revision: number) {
  const [row] = await getSql()`UPDATE ai_model_policy SET policy = previous_policy, previous_policy = policy, revision = revision + 1
    WHERE revision = ${revision} AND previous_policy IS NOT NULL RETURNING revision, policy, true AS can_restore`;
  return row ? readRevision(row) : null;
}

export interface AiAttemptRecord extends ModelRef {
  workflow: AiWorkflow;
  attempt: number;
  outcome: 'ok' | 'error' | 'timeout' | 'aborted' | 'invalid';
  status?: number | null;
  ms: number;
  firstMs?: number;
  input?: number;
  output?: number;
  cached?: number;
  reasoning?: number;
  audioSeconds?: number;
}

export async function insertAiAttempt(event: AiAttemptRecord) {
  await getSql()`INSERT INTO ai_usage_events (workflow, provider, model, attempt, outcome, status_code, duration_ms,
    first_ms, input_tokens, output_tokens, cached_tokens, reasoning_tokens, audio_seconds)
    VALUES (${event.workflow}, ${event.provider}, ${event.id}, ${event.attempt}, ${event.outcome}, ${event.status ?? null}, ${event.ms},
      ${event.firstMs ?? null}, ${event.input ?? null}, ${event.output ?? null}, ${event.cached ?? null}, ${event.reasoning ?? null}, ${event.audioSeconds ?? null})`;
}

export async function listAiUsage() {
  return await getSql()`SELECT day::text, workflow, provider, model, outcome, status_code, attempts, failures, fallbacks, measured,
    input_tokens::float8, output_tokens::float8, audio_seconds::float8, avg_ms, avg_first_ms
    FROM ai_usage_daily WHERE day >= (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date - 29
    ORDER BY day DESC, attempts DESC LIMIT 500` as (AiUsageDay & { outcome: string; status_code: number | null })[];
}

export async function getCatalogReport(): Promise<CatalogReport | null> {
  const [row] = await getSql()`SELECT payload FROM ai_catalog_reports WHERE payload IS NOT NULL ORDER BY day DESC LIMIT 1`;
  return row?.payload ?? null;
}

export async function claimCatalogReport() {
  const [row] = await getSql()`INSERT INTO ai_catalog_reports (day) VALUES ((now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date)
    ON CONFLICT (day) DO UPDATE SET started_at = now()
    WHERE ai_catalog_reports.payload IS NULL AND ai_catalog_reports.started_at < now() - interval '2 minutes'
    RETURNING day::text, started_at::text`;
  return row as { day: string; started_at: string } | undefined;
}

export async function storeCatalogReport(claim: NonNullable<Awaited<ReturnType<typeof claimCatalogReport>>>, report: CatalogReport) {
  await getSql()`UPDATE ai_catalog_reports SET payload = ${JSON.stringify(report)}::jsonb
    WHERE day = ${claim.day}::date AND started_at = ${claim.started_at}::timestamptz`;
}

export async function pruneAiUsage() {
  await getSql()`DELETE FROM ai_usage_events WHERE id IN (
    SELECT id FROM ai_usage_events WHERE created_at < now() - interval '90 days' ORDER BY created_at LIMIT 3000)`;
}
