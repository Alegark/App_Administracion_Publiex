# Verificación local — tarjetas, secuencias y PDF de informes

**Fecha:** 2026-09-09

**Corte:** `codex/ui-products-sequences-reports`

**Alcance:** cambios locales del administrativo; no se desplegó staging ni producción.

## Cambios verificados

- Las tarjetas de Productos usan una fila flexible para `Activo` y `Web` en
  anchos de tarjeta normales. En el breakpoint de 420 px o menor los switches
  pasan a una columna y ocupan todo el ancho táctil disponible.
- Las tres tarjetas de Secuencias usan tres columnas iguales en escritorio y
  una altura de etiqueta común para que los inputs queden alineados. Los
  breakpoints existentes conservan la adaptación en tablet y móvil estrecho.
- `Exportar PDF` ya no depende de la impresión del navegador. Construye un PDF
  A4 temporal desde el mismo snapshot de informe, pagina filas largas, sanea el
  nombre del archivo y descarga un `Blob` local sin llamadas de red ni
  persistencia de documentos.

## Evidencia automatizada

- `pnpm check` pasó completo: estructura, lint, formato, typecheck, 810 tests
  del workspace, inventario, builds con Wrangler dry-run y escaneo del bundle.
- Suite focal de informes: 3 archivos, 9 tests aprobados, incluyendo bytes PDF
  válidos, contenido sin `request_id`, paginación de 100 filas y descarga Blob
  sin `fetch`.
- La compilación generó `apps/admin-ui/dist` y el dry-run de Wrangler solo
  inspeccionó los assets; no hizo una subida remota.

## Revisión visual

Se sirvió una fixture temporal con los selectores reales mediante Vite local
para evitar que la sesión requerida del API alterara la medición. En el
viewport de 1280 px se observaron switches en fila y campos de secuencia de
`104 px` iguales dentro de cada tarjeta; en el viewport de 687 px los switches
continuaron en fila y las tarjetas de secuencia pasaron a una columna. La
fixture se eliminó al terminar la revisión.

## Rollback

El cambio es local y reversible con `git revert` del commit de este corte. No
modifica Turso, R2, Auth0, Cloudflare, Supabase, datos, secretos ni la web
pública.
