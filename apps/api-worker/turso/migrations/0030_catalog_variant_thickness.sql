-- Conserva espesores de acrilico con precision de micrometros sin exponer
-- floats en Turso. acrylic_thickness_mm queda por compatibilidad historica
-- acrylic_thickness_micrometers es la representacion canonica nueva.
ALTER TABLE product_variants
  ADD COLUMN acrylic_thickness_micrometers INTEGER NULL
  CHECK (acrylic_thickness_micrometers IS NULL OR acrylic_thickness_micrometers >= 0);
