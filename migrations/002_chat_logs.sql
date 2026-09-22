CREATE TABLE IF NOT EXISTS chat_logs (
  id SERIAL PRIMARY KEY,
  ip_usuario TEXT,
  session_id TEXT,
  mensaje_usuario TEXT,
  respuesta_ia TEXT,
  modelo_usado TEXT,
  flag_riesgo BOOLEAN DEFAULT FALSE,
  metadata JSONB,
  creado_en TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_chat_logs_creado_en ON chat_logs (creado_en DESC);
