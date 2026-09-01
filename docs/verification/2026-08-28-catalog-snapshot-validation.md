# Validación de snapshot de catálogo — solo lectura

Fecha: 2026-08-30
Fuente: `migration-staging/snapshot-2026-08-13`  
Comando: `node scripts/export-inventory/validate-inventory.mjs migration-staging/snapshot-2026-08-13`

## Resultado

El snapshot histórico pasa la validación estructural sin fallos:

| Entidad | Conteo calculado |
|---|---:|
| Categorías | 7 |
| Productos | 36 |
| Variantes | 98 |
| Imágenes | 77 |
| Keywords | 155 |
| Niveles de descuento | 8 |
| Banners | 1 |
| Tasas | 1 |
| Objetos Storage de productos | 77 |
| Objetos Storage de banners | 1 |

No se detectaron categorías o productos huérfanos, slugs duplicados, precios
base con formato inválido, banners con productos inexistentes ni imágenes sin
objeto Storage.

## Divergencias documentales

El snapshot contiene cambios respecto de la referencia XLSX: 98 frente a 99
variantes, 77 frente a 59 imágenes y objetos de productos, y 155 frente a 76
keywords. Son advertencias de drift, no errores de integridad. El XLSX es
control cruzado; el snapshot de Supabase es histórico y no se importa ni se
convierte en SQLite operativo automáticamente.

## Alcance y siguiente paso

Esta comprobación no escribe datos, no modifica Supabase/Turso/R2 y no autoriza
una migración. Antes de importar a staging se necesita reconciliar las
divergencias, tomar un backup/manifest fresco de la fuente actual y ejecutar un
ensayo reproducible con reporte de excepciones. Los binarios seguirán una ruta
separada hacia R2; nunca se guardan como Base64/BLOB en Turso.

## Manifest reproducible local

El 2026-08-30 se añadió `scripts/export-inventory/create-manifest.mjs`, que
calcula los mismos conteos del validador y genera un reporte determinista de
objetos Storage faltantes, huérfanos y URLs no reconocidas. La prueba de la
herramienta se ejecuta con `pnpm test:inventory` y quedó incorporada al gate
`pnpm check`. Contra este snapshot, el reporte no encontró faltantes ni URLs no
reconocidas; las únicas diferencias siguen siendo las advertencias
documentales descritas arriba. La herramienta no reemplaza el backup de
Supabase ni autoriza la migración o la copia de binarios a R2.
