CREATE TABLE IF NOT EXISTS autos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  marca text NOT NULL,
  modelo text NOT NULL,
  anio integer NOT NULL,
  precio numeric,
  precio_ars numeric,
  descripcion text,
  estado text,
  kilometros bigint,
  fotos text[] DEFAULT '{}'::text[],
  fecha_agregacion timestamptz DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS configuracion (
  clave text PRIMARY KEY,
  valor text NOT NULL,
  actualizado_en timestamptz DEFAULT now()
);
