-- Dato interno opcional: los vehículos existentes permanecen en NULL.
DO $$
BEGIN
  ALTER TABLE autos ADD COLUMN IF NOT EXISTS propietario text
    CONSTRAINT autos_propietario_check CHECK (propietario IN ('Miguel', 'Caruso', 'Ambos', 'Otra entidad'));
  ALTER TABLE autos ADD COLUMN IF NOT EXISTS propietario_entidad text;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'autos'::regclass AND conname = 'autos_propietario_entidad_check') THEN
    ALTER TABLE autos ADD CONSTRAINT autos_propietario_entidad_check CHECK (
      (propietario = 'Otra entidad' AND propietario_entidad IS NOT NULL AND length(btrim(propietario_entidad)) BETWEEN 1 AND 100)
      OR (propietario IS DISTINCT FROM 'Otra entidad' AND propietario_entidad IS NULL)
    );
  END IF;
END;
$$;
