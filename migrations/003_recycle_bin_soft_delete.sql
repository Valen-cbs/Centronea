-- Migración 003: Sistema de Papelera de Reciclaje (Soft-Delete de 30 días con Triggers)
-- Agrega columna deleted_at a la tabla autos (NULL por defecto para autos activos existentes).
ALTER TABLE autos ADD COLUMN IF NOT EXISTS deleted_at timestamptz DEFAULT NULL;

-- Índices para optimizar consultas de papelera y catálogo activo
CREATE INDEX IF NOT EXISTS idx_autos_deleted_at ON autos (deleted_at);
CREATE INDEX IF NOT EXISTS idx_autos_active_catalog ON autos (updated_at DESC, id DESC) WHERE deleted_at IS NULL;

-- Trigger BEFORE DELETE:
-- Si el auto está activo (deleted_at IS NULL), lo envía a la papelera asignando deleted_at = NOW()
-- y retorna NULL para suprimir la eliminación física en PostgreSQL.
-- Si el auto ya estaba en la papelera (deleted_at IS NOT NULL), retorna OLD para permitir la eliminación física definitiva (hard delete).
CREATE OR REPLACE FUNCTION trg_autos_soft_delete() RETURNS trigger AS $$
BEGIN
  IF OLD.deleted_at IS NULL THEN
    UPDATE autos
    SET deleted_at = NOW(),
        updated_at = NOW()
    WHERE id = OLD.id;
    RETURN NULL;
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_autos_before_delete ON autos;
CREATE TRIGGER trg_autos_before_delete
BEFORE DELETE ON autos
FOR EACH ROW
EXECUTE FUNCTION trg_autos_soft_delete();

-- Trigger AFTER DELETE:
-- Cuando se realiza una eliminación física definitiva (vaciar papelera o purga de > 30 días),
-- encola automáticamente las URLs de las fotos del auto en media_cleanup_jobs para eliminarlas de Cloudflare R2.
CREATE OR REPLACE FUNCTION trg_autos_hard_delete_media_cleanup() RETURNS trigger AS $$
BEGIN
  IF OLD.fotos IS NOT NULL AND cardinality(OLD.fotos) > 0 THEN
    INSERT INTO media_cleanup_jobs (urls)
    VALUES (OLD.fotos);
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_autos_after_delete_cleanup ON autos;
CREATE TRIGGER trg_autos_after_delete_cleanup
AFTER DELETE ON autos
FOR EACH ROW
EXECUTE FUNCTION trg_autos_hard_delete_media_cleanup();

-- Función para purgar vehículos cuya permanencia en la papelera supere los días especificados (30 días por defecto)
CREATE OR REPLACE FUNCTION purge_expired_trash_autos(retention_days integer DEFAULT 30)
RETURNS integer AS $$
DECLARE
  deleted_count integer;
BEGIN
  DELETE FROM autos
  WHERE deleted_at IS NOT NULL
    AND deleted_at < NOW() - (retention_days || ' days')::interval;
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- Función utilitaria para vaciar completamente la papelera
CREATE OR REPLACE FUNCTION empty_trash_autos()
RETURNS integer AS $$
DECLARE
  deleted_count integer;
BEGIN
  DELETE FROM autos
  WHERE deleted_at IS NOT NULL;
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;
