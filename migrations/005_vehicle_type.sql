-- El tipo se usa solamente para filtrar el catálogo. Esta migración se puede
-- ejecutar de nuevo sin reemplazar clasificaciones editadas desde el admin.
ALTER TABLE autos ADD COLUMN IF NOT EXISTS tipo_vehiculo text
  CHECK (tipo_vehiculo IN ('auto', 'moto', 'camioneta', 'utilitario'));

-- Clasificación inicial, auditada sobre el inventario existente de Centronea.
UPDATE autos SET tipo_vehiculo = 'moto'
WHERE tipo_vehiculo IS NULL AND id IN (
  '60adf2aa-e9f3-4207-8fd5-483cd9aa2050',
  '545a409b-4c8c-4c56-bc3c-e5d37881e4ab',
  '0fbe94fa-cf33-435d-8481-5dde9e43d581',
  'e35c53f4-9ad4-4e1b-af03-782339fd3266',
  '6643ef94-555b-4eba-892e-7320c03d5862',
  '87651c0e-4628-471b-b6dd-a6e08be90cd4',
  'e2b610a2-28d4-4b96-af50-e65451729693',
  '15750fd6-7453-44fa-9c27-a6f18cef34f3'
);

UPDATE autos SET tipo_vehiculo = 'utilitario'
WHERE tipo_vehiculo IS NULL AND id IN (
  '5d06d8aa-260a-4034-b4ba-8002d877738b',
  '9607f7d5-edad-43cb-8c33-67951d0a31a4',
  '75c1fbb0-64d5-4c0a-a6cc-4fd8fbf3d580',
  'f42be305-27a1-4f38-a62e-7fa916753661',
  '8921504e-f2e8-481a-b037-8e13287aba39',
  '8fe3e0dc-da92-42e9-85b6-df386bab5a58'
);

UPDATE autos SET tipo_vehiculo = 'camioneta'
WHERE tipo_vehiculo IS NULL AND id IN (
  'bf43f64e-dd55-4660-a8b1-9c0b934ef361',
  '44ecb3ef-521e-4107-99f3-1fc825bf4c77',
  '819218e2-c9f7-4a9c-a88c-af6a4354a1a8',
  '95c4fc60-46bb-40a7-889a-e9322a9dcf46',
  '1ed810b1-8834-449a-bbf2-40f8717e604f',
  '1745f163-4030-478c-8465-01054222ddca',
  'b900c5b3-5359-4864-ad72-3be0f2661745',
  'b82e62f5-7846-4b39-b33c-2004d38e26fd',
  'ca74b589-2287-4fa4-8410-4562cf317875',
  '0760aac6-6950-441c-ab82-7d046b7dbfd1',
  'e1717bfe-09d2-4495-b495-aebd8f6cce2b',
  '07389e00-2df3-4437-bca6-28aff9289dca',
  'a24c0e59-c403-4927-96ee-1175886edfb6',
  '9b826ba8-99bf-4c17-8866-c0cb78a932e3',
  'fc2d6821-1736-4c93-9664-00e4a45c5f88',
  'ff9376d8-ab16-4f26-80aa-83a16eadea51',
  'feba7c84-bf3d-4c8f-a751-bc890531d82a',
  'e17d595d-594f-4466-895e-f338826f0544',
  'b88d3fa3-84d0-4835-957d-879eaa27006d'
);

UPDATE autos SET tipo_vehiculo = 'auto' WHERE tipo_vehiculo IS NULL;
ALTER TABLE autos ALTER COLUMN tipo_vehiculo SET DEFAULT 'auto';
ALTER TABLE autos ALTER COLUMN tipo_vehiculo SET NOT NULL;
