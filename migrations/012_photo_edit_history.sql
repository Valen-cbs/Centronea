-- El historial es privado del administrador. Las versiones siguen referenciadas
-- hasta quitar la foto o eliminar definitivamente el vehículo.
ALTER TABLE autos ADD COLUMN IF NOT EXISTS fotos_historial jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE OR REPLACE FUNCTION auto_photo_urls(photos text[], history jsonb)
RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
  SELECT ARRAY(
    SELECT unnest(COALESCE(photos, ARRAY[]::text[]))
    UNION
    SELECT revision->>'url'
    FROM jsonb_each(COALESCE(history, '{}'::jsonb)) entry,
      jsonb_array_elements(entry.value) revision
    WHERE revision->>'url' IS NOT NULL
  );
$$;

CREATE OR REPLACE FUNCTION trg_autos_hard_delete_media_cleanup() RETURNS trigger AS $$
DECLARE urls text[];
BEGIN
  urls := auto_photo_urls(OLD.fotos, OLD.fotos_historial);
  IF cardinality(urls) > 0 THEN
    INSERT INTO media_cleanup_jobs (urls) VALUES (urls);
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;
