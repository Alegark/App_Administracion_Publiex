-- Completa la representación canónica para variantes históricas enteras.
UPDATE product_variants
   SET acrylic_thickness_micrometers = acrylic_thickness_mm * 1000
 WHERE acrylic_thickness_mm IS NOT NULL
   AND acrylic_thickness_micrometers IS NULL;
