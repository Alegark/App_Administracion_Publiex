# F5-A1d — interfaz local de cotizaciones

Fecha: 2026-08-22

## Alcance verificado

- Lista responsive conectada al cliente privado, con filtros por estado y
  estados de carga, error con reintento y vacío.
- Detalle con snapshots históricos, importes en unidades menores, líneas,
  cierre y reapertura protegidos por revisión optimista.
- Alta y edición full-page con cliente enlazado o snapshot personalizado,
  productos, variantes activas, líneas personalizadas, descuentos, IVA,
  fechas, condiciones y notas.
- El resumen de edición replica la semántica monetaria del dominio para
  previsualización; el Worker conserva la autoridad del cálculo definitivo.
- Un conflicto de revisión conserva el borrador local y solo sustituye los
  datos cuando la persona elige cargar explícitamente la versión vigente.
- La hidratación de edición bloquea el formulario, las respuestas obsoletas de
  cliente no pisan la última selección y los recursos fallidos ofrecen
  reintento.

## Evidencia

- `@publiex/api-contract`: 21/21 pruebas.
- `@publiex/domain`: 10/10 pruebas.
- `@publiex/ui`: 17/17 pruebas.
- `@publiex/admin-ui`: 23 archivos y 161/161 pruebas.
- `@publiex/api-worker`: 12 archivos y 105/105 pruebas.
- Total: 314 pruebas.
- `pnpm.cmd check` y la ejecución explícita posterior de tests, build y
  `scan:bundle`: aprobados; estructura, formato, TypeScript, builds, Wrangler
  dry-run y escaneo de secretos del bundle quedaron en verde.
- Lint conserva el warning no bloqueante preexistente de Fast Refresh en
  `CustomerDetailPage.tsx`.
- El detector mecánico de Impeccable no reportó hallazgos.
- Luna `max` encontró cuatro riesgos del editor: pérdida del borrador ante 409,
  selección tardía de cliente, edición antes de hidratar y error sin reintento.
  El mismo implementador corrigió los cuatro y la revalidación fue aprobada.
- Revisión visual local en 1440x900 y 393x852: las superficies alcanzables no
  presentaron overflow horizontal. La sesión local no estaba autenticada, por
  lo que filas con datos, detalle y transiciones no se declaran verificadas por
  navegador; quedan cubiertas localmente por código y pruebas hasta el smoke
  autenticado.

## Límites y siguiente paso

Este corte es local. No incluye conversión a pedido, PDF, adjuntos, imágenes ni
despliegue. No se modificaron Turso staging, Cloudflare, R2, Supabase ni la web
pública.

El siguiente cierre propuesto es F5-A1e: despliegue aprobado y smoke
autenticado de lista, alta, recarga, edición, cierre, reapertura y conflicto en
staging con datos ficticios. Requiere autorización separada antes de desplegar.
