-- Migración 004: Incorporación de especificaciones de vehículo (color, combustible, transmision, ubicacion)
-- Garantiza columnas disponibles con valores por defecto consistentes para el catálogo.

ALTER TABLE autos ADD COLUMN IF NOT EXISTS color text;
ALTER TABLE autos ADD COLUMN IF NOT EXISTS combustible text;
ALTER TABLE autos ADD COLUMN IF NOT EXISTS transmision text;
ALTER TABLE autos ADD COLUMN IF NOT EXISTS ubicacion text DEFAULT 'Resistencia, Chaco';

-- Asigna valor por defecto a vehículos existentes que tengan ubicación nula
UPDATE autos SET ubicacion = 'Resistencia, Chaco' WHERE ubicacion IS NULL;
