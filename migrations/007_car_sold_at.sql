-- Vendidos se conservan sin vencimiento; deleted_at sigue reservado a la papelera.
-- No se infiere una venta a partir de una eliminación ni de updated_at.
ALTER TABLE autos ADD COLUMN IF NOT EXISTS sold_at timestamptz DEFAULT NULL;
