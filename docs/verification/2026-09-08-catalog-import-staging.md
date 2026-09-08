# MIG-STG-CAT-A1 — importación del catálogo a staging

Fecha: 2026-09-08 (UTC)  
Entorno: Turso `publiex-admin-staging-v2` + R2 privado `publiex-admin-staging-private`

## Alcance

Se ejecutó la promoción del inventario preparado desde Supabase hacia el
staging aislado. Supabase, Vercel, producción y la web pública vigente no se
modificaron. El token Turso usado fue temporal, read/write, con expiración de
un día; no se guardó en Git, en el repositorio ni en un Worker.

## Preflight e importación

- El plan remoto confirmó `0001`–`0029` aplicadas, `0030` y `0031` pendientes y
  cero conflictos de categorías, productos, media, banners y tasa actual.
- Se aplicaron `0030_catalog_variant_thickness.sql` y
  `0031_backfill_catalog_variant_thickness.sql` en
  `publiex-admin-staging-v2`.
- El importador transaccional terminó con `--activate`; los 37 productos
  importados quedaron visibles únicamente en staging.
- Conteos importados: 7 categorías, 37 productos, 99 variantes, 284 keywords
  operativas (285 de origen y una colisión normalizada), 8 descuentos, 133
  relaciones producto-media, 1 banner y 134 objetos media.

## R2

El uploader escribió bajo `migration-20260908/` en el bucket privado y
verificó cada objeto mediante descarga, tamaño y SHA-256. Resultado: 134/134
objetos en 6 lotes, con 24.819.038 bytes según el manifest.

## Verificación SQL independiente

- `foreign_key_check`: cero violaciones.
- Stock conservado: producto legacy 1 = `1`, producto legacy 10 = `10`, suma
  importada = `11`.
- La tasa actual quedó en `95.000` VES minor por USD, con fuente
  `supabase:exchange_rate`.
- El producto legacy 24 (`reparacion-cubos`) conserva exactamente
  `acrylic_thickness_micrometers = 2700` y deja nula la columna histórica en
  mm, equivalente exacto a `2,7 mm`.
- Se conserva una variante gratuita (`price_minor_usd = 0`) y el producto
  legacy 30 sin variantes.

## Smoke HTTP público

El Worker público de staging devolvió `200` para categorías, productos,
banners, tasa y una imagen migrada. La lista devolvió 24 de 37 productos y el
detalle de `reparacion-cubos` devolvió cinco variantes y una imagen.

Se detectó un pendiente de compatibilidad: el Worker público actualmente solo
selecciona `acrylic_thickness_mm`, por lo que la variante de `2700 µm` aparece
como `null` en su respuesta aunque el dato canónico en Turso es correcto. El
adaptador µm→mm y su promoción a staging pertenecen al siguiente corte de la
aplicación pública; no se alteraron datos para ocultar el problema.

## Rollback y límites

No se ejecutó rollback. El staging anterior, Supabase y Vercel permanecen
disponibles como reversión independiente; no se cambiaron DNS, Access,
producción ni secretos permanentes. El siguiente gate es adaptar y desplegar
el Worker público, repetir el smoke con datos reales y completar la revisión
visual/responsive antes de cualquier cutover.
