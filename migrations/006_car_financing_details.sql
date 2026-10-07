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

-- Trigger AFTER: encola análisis de flyers tras insertar o actualizar fotos.
-- Debe ser AFTER (no BEFORE) porque flyer_analysis_jobs tiene FK a autos(id);
-- en un trigger BEFORE INSERT la fila aún no existe y la FK falla (error 23503).
-- La limpieza de financiacion_detalle al borrar todas las fotos ya se maneja
-- en autosRepository.updateAuto (CASE WHEN cardinality(fotos) = 0 THEN NULL).
CREATE OR REPLACE FUNCTION trg_autos_enqueue_flyer_analysis() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF cardinality(NEW.fotos) > 0 THEN
      INSERT INTO flyer_analysis_jobs (auto_id, status)
      VALUES (NEW.id, 'pending');
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.fotos IS DISTINCT FROM OLD.fotos AND cardinality(NEW.fotos) > 0 THEN
      INSERT INTO flyer_analysis_jobs (auto_id, status)
      VALUES (NEW.id, 'pending');
    END IF;
  END IF;
  RETURN NULL;  -- AFTER triggers ignoran el valor de retorno
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_autos_flyer_analysis ON autos;
CREATE TRIGGER trg_autos_flyer_analysis
AFTER INSERT OR UPDATE OF fotos ON autos
FOR EACH ROW
EXECUTE FUNCTION trg_autos_enqueue_flyer_analysis();
