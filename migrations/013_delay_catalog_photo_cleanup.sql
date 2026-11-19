-- Conserva los objetos mientras una respuesta pública o un snapshot aún pueda
-- referenciarlos. Los uploads compensados siguen usando la política inmediata.
CREATE OR REPLACE FUNCTION trg_autos_hard_delete_media_cleanup() RETURNS trigger AS $$
DECLARE urls text[];
BEGIN
  urls := auto_photo_urls(OLD.fotos, OLD.fotos_historial);
  IF cardinality(urls) > 0 THEN
    INSERT INTO media_cleanup_jobs (urls, next_attempt_at)
    VALUES (urls, now() + interval '49 hours');
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;
