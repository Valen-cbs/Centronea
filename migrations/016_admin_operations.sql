CREATE TABLE IF NOT EXISTS admin_operation_receipts (
  id uuid PRIMARY KEY,
  fingerprint text NOT NULL,
  result jsonb NOT NULL,
  catalog_version text,
  committed_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE autos ADD COLUMN IF NOT EXISTS edit_revision bigint NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION trg_autos_edit_revision() RETURNS trigger AS $$
BEGIN
  IF (to_jsonb(NEW) - ARRAY['updated_at', 'edit_revision', 'financiacion_detalle', 'financiacion_foto_url'])
       IS DISTINCT FROM
     (to_jsonb(OLD) - ARRAY['updated_at', 'edit_revision', 'financiacion_detalle', 'financiacion_foto_url']) THEN
    NEW.edit_revision := OLD.edit_revision + 1;
  ELSE
    NEW.edit_revision := OLD.edit_revision;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_autos_edit_revision ON autos;
CREATE TRIGGER trg_autos_edit_revision
  BEFORE UPDATE ON autos FOR EACH ROW EXECUTE FUNCTION trg_autos_edit_revision();

ALTER TABLE configuracion ADD COLUMN IF NOT EXISTS revision bigint NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION trg_config_edit_revision() RETURNS trigger AS $$
BEGIN
  NEW.revision := OLD.revision + (NEW.valor IS DISTINCT FROM OLD.valor)::int;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_config_edit_revision ON configuracion;
CREATE TRIGGER trg_config_edit_revision BEFORE UPDATE ON configuracion
  FOR EACH ROW EXECUTE FUNCTION trg_config_edit_revision();

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'centronea_runtime') THEN
    GRANT SELECT, INSERT, UPDATE ON TABLE admin_operation_receipts TO centronea_runtime;
  END IF;
END;
$$;
