-- Conserva los kilometrajes existentes y normaliza solo los valores ausentes.
-- El bloque es atómico e idempotente para el runner de migraciones.
DO $$
BEGIN
  UPDATE autos SET kilometros = 0 WHERE kilometros IS NULL;
  ALTER TABLE autos ALTER COLUMN kilometros SET DEFAULT 0;
  ALTER TABLE autos ALTER COLUMN kilometros SET NOT NULL;
END;
$$;
