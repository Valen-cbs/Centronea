-- Referencia obtenida con SELECT de information_schema/pg_indexes el 18/09/2026.
-- No es una migración: no ejecutar sobre una base existente para reconciliarla.
CREATE TABLE autos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  marca text NOT NULL,
  modelo text NOT NULL,
  anio integer NOT NULL,
  precio numeric,
  descripcion text,
  estado text,
  fotos text[] DEFAULT '{}'::text[],
  fecha_agregacion timestamptz DEFAULT now(),
  precio_ars numeric,
  kilometros bigint,
  updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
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
-- Índices adicionales verificados: idx_autos_estado, idx_autos_precio,
-- idx_autos_precio_ars, idx_autos_anio, idx_autos_search_trgm,
-- idx_autos_estado_id, idx_autos_available_agent, idx_chat_logs_creado_en
-- y media_cleanup_jobs_pending_idx.
