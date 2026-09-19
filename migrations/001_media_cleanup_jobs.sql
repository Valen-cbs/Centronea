CREATE TABLE IF NOT EXISTS media_cleanup_jobs (
  id bigserial PRIMARY KEY,
  urls text[] NOT NULL CHECK (cardinality(urls) > 0),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);

CREATE INDEX IF NOT EXISTS media_cleanup_jobs_pending_idx
  ON media_cleanup_jobs (next_attempt_at, id)
  WHERE processed_at IS NULL;
