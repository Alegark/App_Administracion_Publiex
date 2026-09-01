# Verificación local F3-A — búsqueda, archivo y notas

**Fecha:** 2026-08-20
**Alcance:** cierre local de la UI de búsqueda, archivo y notas de clientes;
corrección de operaciones obsoletas al cambiar cliente/pestaña o desmontar.
**Entorno:** árbol local de trabajo; no staging ni producción.

## PASS

- Búsqueda y archivo permanecen integrados con los contratos del cliente API.
- Notas cargan bajo demanda y conservan orden descendente por `created_at`.
- `load`, `create` y `update` invalidados no publican estado obsoleto ni muestran
  errores correspondientes a otro cliente.
- El detalle no presenta notas pertenecientes al cliente anterior durante el
  cambio de contexto.
- El modal de nota queda asociado a su `customerId` y se reinicia al cambiar de
  cliente o pestaña; una operación obsoleta no ejecuta setters posteriores.
- `git diff --check`: PASS.
- `pnpm.cmd --filter @publiex/admin-ui test
  src/features/customers/customer-notes.test.ts`: 17/17 PASS.
- `pnpm.cmd --filter @publiex/admin-ui typecheck`: PASS.
- `pnpm.cmd check`: PASS en local; 163 tests, lint, formato, typecheck, builds,
  Wrangler dry-run, escaneo del bundle y estructura. Lint dejó un warning no
  bloqueante de Fast Refresh en `CustomerDetailPage.tsx`.
- Un único revisor revalidó el mismo diff después de las correcciones y cerró
  los dos hallazgos funcionales.
- Browser local en `1440x900` y `393x852`: PASS para carga del módulo Clientes,
  estado no autenticado explícito y `document.scrollWidth === viewport width`.
- Browser local móvil: modal de nuevo cliente de 369 px dentro de 393 px, sin
  overflow; teléfono/WhatsApp unificado, switch de disponibilidad y dirección
  opcional visibles.

## NOT VERIFIED

- No se montó `CustomerDetailPage` en una prueba DOM interactiva; el coordinador,
  el aislamiento por cliente y las mutaciones obsoletas sí tienen regresión
  enfocada.
- No se pudo probar con datos de clientes la búsqueda, archivo y notas por falta
  de sesión autenticada; el smoke visual cubre el estado de error y el modal.
- No se verificó persistencia autenticada ni que este árbol local esté
  desplegado en staging.
- No se verificaron producción, datos reales, Supabase, web pública ni R2.

## BLOCKED

- Ningún bloqueo funcional vigente. Vitest requirió ejecución fuera del sandbox
  porque esbuild recibió `spawn EPERM`; el rerun autorizado pasó.

## Cambios externos

No se hicieron deploys, migraciones remotas, commits, pushes, creación de
recursos ni mutaciones de servicios externos. Supabase y la web pública siguen
intactos.

## Siguiente evidencia requerida

Ejecutar una sola vez el pipeline completo y el smoke local por navegador en
escritorio/móvil. Corregir únicamente fallos reproducidos y actualizar esta
evidencia. Después, con aprobación separada, desplegar exactamente el corte a
staging y verificar creación, recarga, detalle, edición, búsqueda, archivo,
notas y WhatsApp con datos ficticios/sanitizados.
