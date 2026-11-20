CREATE TABLE IF NOT EXISTS ai_model_policy (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  revision integer NOT NULL CHECK (revision > 0),
  policy jsonb NOT NULL,
  previous_policy jsonb
);

CREATE TABLE IF NOT EXISTS ai_usage_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  workflow text NOT NULL,
  provider text NOT NULL,
  model text NOT NULL,
  attempt smallint NOT NULL CHECK (attempt > 0),
  outcome text NOT NULL CHECK (outcome IN ('ok', 'error', 'timeout', 'aborted', 'invalid')),
  status_code integer,
  duration_ms integer NOT NULL,
  first_ms integer,
  input_tokens integer,
  output_tokens integer,
  cached_tokens integer,
  reasoning_tokens integer,
  audio_seconds numeric
);

CREATE INDEX IF NOT EXISTS ai_usage_events_date_idx ON ai_usage_events (created_at);

CREATE OR REPLACE VIEW ai_usage_daily AS
  SELECT (created_at AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS day, workflow, provider, model,
    count(*)::int AS attempts, count(*) FILTER (WHERE outcome <> 'ok')::int AS failures,
    count(*) FILTER (WHERE attempt > 1)::int AS fallbacks,
    count(*) FILTER (WHERE input_tokens IS NOT NULL OR output_tokens IS NOT NULL OR audio_seconds IS NOT NULL)::int AS measured,
    sum(input_tokens) AS input_tokens, sum(output_tokens) AS output_tokens, sum(audio_seconds) AS audio_seconds,
    round(avg(duration_ms))::int AS avg_ms, round(avg(first_ms))::int AS avg_first_ms, status_code, outcome
  FROM ai_usage_events GROUP BY 1, 2, 3, 4, status_code, outcome;

CREATE TABLE IF NOT EXISTS ai_catalog_reports (
  day date PRIMARY KEY,
  started_at timestamptz NOT NULL DEFAULT now(),
  payload jsonb
);
