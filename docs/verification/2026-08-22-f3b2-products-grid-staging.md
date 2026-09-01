# F3-B.2 — cuadrícula de Productos en staging

Fecha: 2026-08-22

## Alcance

- Sustituir la presentación tabular de Productos por una cuadrícula de tarjetas.
- Conservar búsqueda, filtros, paginación, alta, edición, detalle y switches de
  activo/publicación.
- No modificar datos, esquema, R2, web pública ni producción.

## Resultado

- Cada producto se representa como `article` con precio (`Gratis` cuando es
  cero), variantes, estado, disponibilidad/publicación, switches y acciones.
- Escritorio usa una cuadrícula fluida; a 393 px el CSS mantiene dos columnas,
  controles táctiles de 44 px, etiquetas visibles `Activo`/`Web` y `min-width: 0`.
- La categoría no se muestra todavía: `ProductSummary` solo entrega
  `category_id`. Exponer el nombre requiere un cambio posterior de contrato/API;
  no se mostró el UUID al usuario.

## Verificación

- `pnpm.cmd check`: aprobado; 232 tests, lint sin errores, formato, typecheck,
  build, Wrangler dry-run, estructura y escaneo del bundle. Permanece un warning
  previo de Fast Refresh en `CustomerDetailPage.tsx`.
- Admin UI enfocado: 128/128 tests y TypeScript aprobado.
- Detector Impeccable sobre TSX/CSS/test: `[]`.
- Revisión Luna `max`: aprobada después de mantener visibles las etiquetas de
  switches y eliminar datos duplicados de las tarjetas.
- Despliegue staging: `https://publiex-admin.publiex.workers.dev`, versión
  `14eab341-a637-455d-8dd6-2b2612b776c3`.
- Sesión autenticada: lectura de dos productos de staging y comprobación visual
  de escritorio correctas; DOM sin roles de tabla.

## Límite de evidencia

El navegador externo autenticado no expuso cambio programático de viewport. La
vista de 393 px fue revisada en CSS, tests y por el revisor, pero no se obtuvo una
captura autenticada móvil en este corte. No se ejecutó creación ni edición porque
esas acciones requieren un smoke de escritura separado.
