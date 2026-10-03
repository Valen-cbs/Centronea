-- Migración 006: Columna de financiación detallada y tabla outbox para análisis de flyers

ALTER TABLE autos ADD COLUMN IF NOT EXISTS financiacion_detalle text DEFAULT NULL;

CREATE TABLE IF NOT EXISTS flyer_analysis_jobs (
  id bigserial PRIMARY KEY,
  auto_id uuid NOT NULL REFERENCES autos(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending',
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_flyer_jobs_pending ON flyer_analysis_jobs (status, created_at)
  WHERE status = 'pending';

CREATE OR REPLACE FUNCTION trg_autos_enqueue_flyer_analysis() RETURNS trigger AS $$
DECLARE
  has_new_photos boolean := false;
BEGIN
  -- Si se inserta un auto nuevo con fotos
  IF TG_OP = 'INSERT' THEN
    IF cardinality(NEW.fotos) > 0 THEN
      INSERT INTO flyer_analysis_jobs (auto_id, status)
      VALUES (NEW.id, 'pending');
    END IF;
    RETURN NEW;
  END IF;

  -- Si se actualiza un auto
  IF TG_OP = 'UPDATE' THEN
    -- Si se eliminaron todas las fotos, limpiar inmediatamente la financiación
    IF cardinality(NEW.fotos) = 0 AND cardinality(OLD.fotos) > 0 THEN
      NEW.financiacion_detalle := NULL;
      RETURN NEW;
    END IF;

    -- Si cambiaron las fotos (se añadieron fotos nuevas o se eliminaron fotos existentes)
    IF NEW.fotos IS DISTINCT FROM OLD.fotos THEN
      INSERT INTO flyer_analysis_jobs (auto_id, status)
      VALUES (NEW.id, 'pending');
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_autos_flyer_analysis ON autos;
CREATE TRIGGER trg_autos_flyer_analysis
BEFORE INSERT OR UPDATE OF fotos ON autos
FOR EACH ROW
EXECUTE FUNCTION trg_autos_enqueue_flyer_analysis();
