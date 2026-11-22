ALTER TABLE media_cleanup_jobs ADD COLUMN IF NOT EXISTS lease_until timestamptz;
