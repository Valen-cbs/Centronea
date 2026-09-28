-- Referencia obtenida con SELECT de information_schema/pg_indexes actualizada el 23/09/2026.
-- No es una migración: no ejecutar sobre una base existente para reconciliarla.
CREATE TABLE autos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  marca text NOT NULL,
  modelo text NOT NULL,
  color text,
  combustible text,
  transmision text,
  ubicacion text DEFAULT 'Resistencia, Chaco',
  anio integer NOT NULL,
  precio numeric,
  descripcion text,
  estado text,
  fotos text[] DEFAULT '{}'::text[],
  fecha_agregacion timestamptz DEFAULT now(),
  precio_ars numeric,
  kilometros bigint,
  updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at timestamptz DEFAULT NULL
);

CREATE TABLE configuracion (
  clave text PRIMARY KEY,
  valor text NOT NULL,
  actualizado_en timestamptz DEFAULT now()
);

CREATE TABLE chat_logs (
  id serial PRIMARY KEY,
  ip_usuario text,
  session_id text,
  mensaje_usuario text,
  respuesta_ia text,
  modelo_usado text,
  flag_riesgo boolean DEFAULT false,
  metadata jsonb,
  creado_en timestamptz DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE media_cleanup_jobs (
  id bigserial PRIMARY KEY,
  urls text[] NOT NULL CHECK (cardinality(urls) > 0),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);

-- ============================================================================
-- Triggers y Funciones de Papelera de Reciclaje (Soft-Delete a 30 días)
-- ============================================================================

-- 1. Trigger BEFORE DELETE (Soft-Delete en Papelera):
-- Si el auto está activo (deleted_at IS NULL), asigna deleted_at = NOW() y cancela el DELETE físico (RETURN NULL).
-- Si el auto ya estaba en la papelera (deleted_at IS NOT NULL), permite el DELETE definitivo (RETURN OLD).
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

CREATE TRIGGER trg_autos_before_delete
BEFORE DELETE ON autos
FOR EACH ROW
EXECUTE FUNCTION trg_autos_soft_delete();

-- 2. Trigger AFTER DELETE (Limpieza automática de R2 al borrado físico definitivo):
-- Al ejecutarse un DELETE definitivo (vaciar papelera o purga de > 30 días),
-- encola automáticamente las URLs de fotos en media_cleanup_jobs para Cloudflare R2.
CREATE OR REPLACE FUNCTION trg_autos_hard_delete_media_cleanup() RETURNS trigger AS $$
BEGIN
  IF OLD.fotos IS NOT NULL AND cardinality(OLD.fotos) > 0 THEN
    INSERT INTO media_cleanup_jobs (urls)
    VALUES (OLD.fotos);
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_autos_after_delete_cleanup
AFTER DELETE ON autos
FOR EACH ROW
EXECUTE FUNCTION trg_autos_hard_delete_media_cleanup();

-- 3. Funciones utilitarias para purga de vencidos y vaciado:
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

-- Índices verificados en PostgreSQL/Neon:
-- idx_autos_estado, idx_autos_precio, idx_autos_precio_ars, idx_autos_anio,
-- idx_autos_search_trgm, idx_autos_estado_id, idx_autos_available_agent,
-- idx_autos_deleted_at, idx_autos_active_catalog, idx_chat_logs_creado_en
-- y media_cleanup_jobs_pending_idx.
