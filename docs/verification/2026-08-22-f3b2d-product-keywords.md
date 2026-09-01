# Verificación local — F3-B.2d keywords de producto

Fecha: 2026-08-22
Entorno: árbol local de `App_Administracion_Publiex`
Estado: aprobado localmente; smoke autenticado y despliegue pendientes de
aprobación separada.

## Alcance comprobado

- Migración aditiva `0011_product_keywords` con FK a producto, orden estable,
  valor original, valor normalizado, PK compuesta y unicidad normalizada por
  producto.
- Normalización a minúsculas, sin acentos y con espacios compactados, conservando
  mayúsculas y acentos del valor presentado.
- Contratos de alta, PATCH y detalle; la lista resumida no carga keywords.
- Persistencia en la misma transacción que producto, variantes y ofertas.
- PATCH omitido conserva keywords y `keywords: []` las elimina.
- Editor con entrada por comas o líneas, detalle de solo lectura y validación de
  duplicados normalizados.
- Keywords no participa todavía en búsqueda ni SEO; esa decisión sigue separada.

## Revisión y correcciones

El mismo implementador Luna `max` ejecutó el corte. El único revisor Luna `max`
no encontró defectos funcionales, pero pidió demostrar dos propiedades antes de
cerrarlo:

1. rollback real ante un fallo durante una inserción parcial de keywords;
2. repetición idempotente del mismo PATCH, sin duplicar filas ni revisión, y
   conflicto seguro al reutilizar la clave con otro payload.

El mismo implementador añadió ambas pruebas. La revalidación confirmó que usan
SQLite y transacciones reales, no mocks que oculten escrituras parciales.

## Evidencia

| Comando | Resultado |
|---|---|
| `pnpm.cmd check` | 232 tests; estructura, lint, formato, typecheck, builds, Wrangler dry-run y escaneo del bundle OK |
| `@publiex/api-contract` | 17/17 tests OK |
| `@publiex/api-worker` | 67/67 tests OK |
| `@publiex/admin-ui` | 127/127 tests OK |
| Rollback parcial | Create y update no dejan producto, relaciones ni revisión parcial |
| Idempotencia PATCH | Misma clave/payload conserva respuesta, ETag y revisión; payload distinto devuelve `IDEMPOTENCY_CONFLICT` |
| `git diff --check` | OK |

Lint conserva el warning preexistente de Fast Refresh en
`CustomerDetailPage.tsx`; no pertenece a este corte.

## Riesgos y pendientes

- Falta ejecutar la migración en staging y probar alta/edición/recarga con una
  sesión autenticada y datos ficticios.
- No se decidió si keywords alimentará búsqueda administrativa, pública, SEO o
  una combinación. Este corte no cambia consultas ni catálogo público.
- No incluye imágenes ni R2.

## Rollback

El corte no tiene commit ni despliegue. Antes de integrar puede retirarse la
migración `0011`, los campos contractuales, la persistencia y el campo del editor
junto con sus pruebas. No retirar `0010_products` ni F3-B.2a/2b/2c. No ejecutar
rollback remoto o destructivo sin aprobación separada.
