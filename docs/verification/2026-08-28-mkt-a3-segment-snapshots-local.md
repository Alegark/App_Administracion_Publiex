# Verificación local MKT-A3 — segmentos y snapshots de Marketing

**Fecha:** 2026-08-28  
**Entorno:** árbol de trabajo local, sin despliegue ni migración remota  
**Alcance:** persistencia de filtros segmentados y congelación de destinatarios
en campañas de Marketing

## Resultado

El corte MKT-A3 queda verificado localmente. Las campañas admiten `all`,
`segment` y `manual`; un segmento guarda su filtro sin paginación y el Worker
resuelve la audiencia completa al crear o actualizar, congelando en
`campaign_recipients` solo clientes activos con correo válido. Los borradores
existentes `all`/`manual` mantienen compatibilidad.

## Implementado

- Migración aditiva `apps/api-worker/turso/migrations/0023_marketing_audience_filters.sql`
  con `audience_filter_json` nullable.
- Contrato y validadores estrictos para filtros persistibles, con rechazo de
  filtros vacíos, claves desconocidas, clientes manuales en segmentos y
  paginación dentro del snapshot.
- Repositorio de audiencia con resolución sin paginación y fecha UTC del reloj
  del servidor.
- Repositorio de campañas con resolución transaccional, snapshots de nombre y
  correo, revisión optimista y lectura de `segment` desde el filtro guardado.
- API privada de alta/edición/listado/detalle y cliente tipado conservando
  errores uniformes e idempotencia existentes.
- Editor de Marketing con opciones `Todos`/`Segmento`/`Selección manual`,
  resumen del filtro, conteo congelado y acción `Usar en campaña`; el navegador
  no calcula ni envía destinatarios.

## Comprobaciones ejecutadas

| Comprobación | Resultado |
| --- | --- |
| `pnpm.cmd --filter @publiex/api-contract test -- --run src/index.test.ts` | 47 pruebas, OK |
| `pnpm.cmd --filter @publiex/api-worker test -- --run src/marketing-repository.test.ts` | 182 pruebas, OK |
| `pnpm.cmd --filter @publiex/api-worker test -- --run src/index.test.ts` | 183 pruebas, OK |
| `pnpm.cmd --filter @publiex/admin-ui test -- --run src/features/marketing/marketing-state.test.ts src/features/marketing/MarketingPage.test.tsx` | 248 pruebas, OK |
| `pnpm.cmd check` | estructura, lint, formato, typecheck, 505 pruebas, builds, Wrangler dry-run y bundle scan, OK |

El lint conserva únicamente el warning preexistente de Fast Refresh en
`apps/admin-ui/src/features/customers/CustomerDetailPage.tsx`; no fue
introducido por este corte. Vite mantiene el warning informativo de chunk mayor
de 500 kB.

## Límites de la evidencia

La verificación es local y no demuestra ejecución en staging/producción,
Turso remoto, R2, proveedor de correo, consentimiento, outbox, atribución ni
la web pública. No se ejecutó un smoke visual autenticado mediante navegador en
este corte; la UI se validó por render/tests, estilos responsive y pipeline.

## Rollback

No se modificaron servicios externos ni se ejecutó la migración en una base
remota. El rollback local consiste en retirar el contrato, repositorios, ruta,
cliente/UI, pruebas, migración `0023` y esta evidencia en un cambio revisado;
los datos y campañas existentes no requieren transformación.
