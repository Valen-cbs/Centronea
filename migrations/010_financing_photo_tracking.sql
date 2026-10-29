-- Identificar la placa y recordar fotos ya descartadas evita repetir visión.
-- Sólo los cambios de contenido de la galería encolan trabajo; el orden no.
DO $$
BEGIN
  ALTER TABLE autos ADD COLUMN IF NOT EXISTS financiacion_foto_url text;
  ALTER TABLE flyer_analysis_jobs ADD COLUMN IF NOT EXISTS candidate_urls text[];
  ALTER TABLE flyer_analysis_jobs ADD COLUMN IF NOT EXISTS checked_urls text[] NOT NULL DEFAULT '{}';

  EXECUTE $function$
    CREATE OR REPLACE FUNCTION trg_autos_financing_photo() RETURNS trigger AS $body$
    BEGIN
      IF cardinality(COALESCE(NEW.fotos, '{}')) = 0 THEN
        NEW.financiacion_detalle := NULL;
        NEW.financiacion_foto_url := NULL;
      ELSIF TG_OP = 'UPDATE' THEN
        IF (OLD.financiacion_foto_url IS NOT NULL
            AND NOT OLD.financiacion_foto_url = ANY(NEW.fotos))
          OR (OLD.financiacion_foto_url IS NULL AND OLD.financiacion_detalle IS NOT NULL
            AND NOT COALESCE(NEW.fotos, '{}') @> COALESCE(OLD.fotos, '{}')) THEN
          -- Para datos anteriores sin origen identificado, retirar una foto
          -- obliga a verificar antes de volver a publicar esas condiciones.
          NEW.financiacion_detalle := NULL;
          NEW.financiacion_foto_url := NULL;
        END IF;
      END IF;
      RETURN NEW;
    END;
    $body$ LANGUAGE plpgsql
  $function$;

  EXECUTE $function$
    CREATE OR REPLACE FUNCTION trg_autos_enqueue_flyer_analysis() RETURNS trigger AS $body$
    DECLARE
      previous_job flyer_analysis_jobs%ROWTYPE;
      candidates text[];
      checked text[] := '{}';
      source_kept boolean;
    BEGIN
      IF TG_OP = 'UPDATE' THEN
        IF COALESCE(NEW.fotos, '{}') @> COALESCE(OLD.fotos, '{}')
          AND COALESCE(OLD.fotos, '{}') @> COALESCE(NEW.fotos, '{}') THEN
          RETURN NULL;
        END IF;
      END IF;
      IF cardinality(COALESCE(NEW.fotos, '{}')) = 0 THEN RETURN NULL; END IF;

      SELECT * INTO previous_job FROM flyer_analysis_jobs
        WHERE auto_id = NEW.id ORDER BY id DESC LIMIT 1;
      checked := ARRAY(SELECT url FROM unnest(COALESCE(previous_job.checked_urls, '{}')) url
        WHERE url = ANY(NEW.fotos));
      source_kept := NEW.financiacion_foto_url IS NOT NULL
        AND NEW.financiacion_detalle IS NOT NULL
        AND NEW.financiacion_foto_url = ANY(NEW.fotos);

      IF TG_OP = 'UPDATE' AND source_kept THEN
        candidates := ARRAY(SELECT url FROM unnest(NEW.fotos) url
          WHERE NOT url = ANY(COALESCE(OLD.fotos, '{}')));
        -- Una edición durante un análisis conserva su trabajo aún pendiente.
        IF previous_job.status IN ('pending', 'processing', 'failed') THEN
          candidates := candidates || COALESCE(previous_job.candidate_urls, OLD.fotos, '{}');
        END IF;
      ELSE
        candidates := NEW.fotos;
      END IF;

      candidates := ARRAY(SELECT DISTINCT url FROM unnest(candidates) url
        WHERE url = ANY(NEW.fotos) AND NOT url = ANY(checked)
          AND url IS DISTINCT FROM NEW.financiacion_foto_url);
      IF cardinality(candidates) > 0 THEN
        INSERT INTO flyer_analysis_jobs (auto_id, candidate_urls, checked_urls)
          VALUES (NEW.id, candidates, checked);
      END IF;
      RETURN NULL;
    END;
    $body$ LANGUAGE plpgsql
  $function$;

  DROP TRIGGER IF EXISTS trg_autos_financing_photo ON autos;
  CREATE TRIGGER trg_autos_financing_photo
    BEFORE INSERT OR UPDATE OF fotos ON autos
    FOR EACH ROW EXECUTE FUNCTION trg_autos_financing_photo();
END;
$$;
