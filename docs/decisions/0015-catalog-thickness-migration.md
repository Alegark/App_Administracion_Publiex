# ADR 0015 — Precisión de espesores en la migración del catálogo

**Fecha:** 2026-09-08
**Estado:** Aprobada para staging por el dueño
**Alcance:** `MIG-STG-CAT-A1`, sin cambios de producción, DNS ni Supabase

## Contexto

El inventario vivo de Supabase contiene una variante de `reparacion-cubos`
con `acrylicThicknessCm = 0.27`. El esquema inicial de Turso solo permitía
`acrylic_thickness_mm INTEGER`, por lo que redondear a 3 mm habría cambiado el
dato técnico.

Además, el producto legacy 24 contiene dos keywords que colisionan después de
normalizar acentos y espacios: `Reparación de cubos` y `reparacion de cubos`.
`product_keywords` usa esa normalización como identidad para evitar duplicados
operativos.

## Decisión

- La UI y el contrato continúan expresando el espesor en milímetros (`number`)
  con hasta tres decimales; el campo se etiqueta explícitamente `Grosor (mm)`.
- Las migraciones aditivas `0030_catalog_variant_thickness.sql` y
  `0031_backfill_catalog_variant_thickness.sql` agregan y rellenan
  `product_variants.acrylic_thickness_micrometers INTEGER` como representación
  canónica. Se mantienen separadas porque el runner aplica una sentencia SQL por
  migración. `0.27 cm` se importa como `2700`.
- `acrylic_thickness_mm` permanece nullable como compatibilidad histórica y solo
  se rellena cuando el valor es un número entero de milímetros. Lecturas nuevas
  convierten desde micrómetros; no se usa la columna histórica para perder
  precisión.
- El convertidor legacy usa aritmética decimal entera: centímetros × 10 000,
  sin floats persistidos. La entrada administrativa valida como máximo tres
  decimales en milímetros.
- En la colisión de keywords se conserva la primera aparición (`Reparación de
  cubos`), se omite la segunda en el modelo operativo y se registra el detalle
  en `catalog-import.json`. La fuente sigue contabilizando 285 asociaciones;
  Turso recibe 284 y una deduplicación justificada.

## Alternativas descartadas

- Redondear 2,7 mm a 3 mm: pierde información técnica.
- Guardar floats directamente en Turso: hace ambiguas comparaciones y formatos.
- Ampliar `product_keywords` para duplicados normalizados: contradice la regla
  de búsqueda/unicidad vigente y conserva una redundancia semántica.

## Verificación y rollback

La preparación local comprueba tamaños, SHA-256 y dimensiones de los 134
binarios; el uploader R2 trabaja solo bajo `migration-20260908/` en staging y
verifica cada descarga posterior. El importador Turso exige un reporte R2
verificado, rechaza conflictos con filas existentes y aplica las filas en una
transacción.

Supabase permanece intacto como rollback. Ante fallo, se elimina únicamente el
prefijo R2 de esta migración y las filas identificadas por los IDs deterministas
del `catalog-import.json`; no se toca ninguno de los cinco fixtures sintéticos.
