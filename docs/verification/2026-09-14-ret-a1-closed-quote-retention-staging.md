# RET-A1 — verificación de migración, Worker y smoke en staging

- Fecha: 2026-09-14 (America/Caracas); las marcas operativas se muestran en
  UTC.
- Entorno: base Turso `publiex-admin-staging-v2` y
  `https://publiex-admin.publiex.workers.dev`.
- Código: merge `9d46eb3c0835eb42ead10ef164d47a29fec90496` del PR #74,
  integrado sin squash. La rama corta quedó eliminada después del merge.
- Datos: únicamente fixtures sintéticos creados para este smoke.

## Preflight y migración

El preflight autenticado de Turso mostró exactamente `0001`–`0041` aplicadas,
con los 41 checksums remotos iguales a los archivos versionados y sin drift.
`0041_quote_retention.sql` permaneció intacta; antes de aplicar el siguiente
corte no existían sus columnas nuevas ni una fila parcial `0042`.

Se aplicó `0042_quote_retention_grace.sql` de forma aditiva y se registró con
el SHA-256 local
`5d683e04b90c90c77a8a378bf5fd7bf224de11f6c3c9964ccef7b8031c8b4c7d`.
La fila remota quedó aplicada en `2026-09-15T02:20:06.513Z`. La verificación
posterior confirmó `quotes.retention_purge_at`, `quote_retention_settings.grace_days`
con default `30`, integridad `ok` y `PRAGMA foreign_key_check` sin filas.

## Deploy y flag

El Worker administrativo se publicó exclusivamente en staging con el cron
existente `*/5 * * * *`, el bucket `publiex-admin-staging-private`, assets del
administrativo y `MEDIA_BUCKET_SCOPE=staging-private`:

- Con `QUOTE_RETENTION_ENABLED=false`: versión
  `205cc3de-7f5d-4eff-bb9e-aa2fb798de7a`. Settings autenticado mostró 12 meses,
  30 días y cero candidatas; la guarda tenía `last_run_day` y `last_run_at`
  nulos, por lo que el flag apagado no marcó ni purgó.
- Con `QUOTE_RETENTION_ENABLED=true`: versión
  `4907b52c-30f9-491b-b75b-aff9943e8726`. Se conservó el mismo cron, recursos y
  origen, y el smoke continuó sobre la sesión owner existente.

## Smoke sintético de dos plazos y purga

Se insertó la cotización cerrada sintética `RET-A1-SMOKE-0001` (`ret-a1-smoke-20260915-01`),
con `closed_at = 2025-01-01T12:00:00.000Z`, un ítem, eventos, guard COT-A3,
historial de número y un archivo R2 ficticio. El owner seleccionó 1 mes y 15
días. En el tick `2026-09-15T02:35:02.070Z`, el scheduler la marcó
`pending_purge` y fijó:

```text
retention_marked_at = 2026-09-15T02:35:02.070Z
retention_purge_at  = 2026-09-30T02:35:02.070Z
```

La fecha se calculó desde el vencimiento del mes comercial y sumó la gracia
vigente al marcar. Después se cambió la gracia a 60 días; la pantalla mostró
una candidata y conservó la fecha efectiva del 30 de septiembre, demostrando
que los pendientes no se mueven silenciosamente y que el nuevo valor solo
afecta marcas futuras.

Para probar la segunda fase se adelantó únicamente el `retention_purge_at` de
esa fixture sintética al minuto anterior al siguiente tick. En
`2026-09-15T02:40:02.068Z` el lote eliminó la cotización, el ítem, eventos y
guard, y dejó los registros operativos mínimos:

- `quote_count=0`, `item_count=0`, `event_count=0`, `guard_count=0`.
- Historial de número `RET-A1-SMOKE-0001`: `1` fila, actor
  `staging-smoke`, request `ret-a1-smoke-request`.
- Tombstone `ret-a1-smoke-file-01`: `pending_delete`, con `deleted_at` en el
  tick y clave `ret-a1/smoke/RET-A1-SMOKE-0001.pdf`.
- Ledger: `1` fila, `closed_by=staging-smoke`, `total_minor=100`,
  `marked_at=2026-09-15T02:35:02.070Z`,
  `purge_after=2026-09-15T02:35:27.086Z`,
  `purged_at=2026-09-15T02:40:02.068Z` y actor `system:quote-retention`.
- Agregado mensual `2025-01`: `purged_count=1`, `total_minor=100`,
  `last_purged_at=2026-09-15T02:40:02.068Z`.

La política se restauró a 12 meses y 30 días. La fila final de settings quedó
en revisión `6`, con `last_run_day=2026-09-15` y
`last_run_at=2026-09-15T02:40:02.068Z`.

## Revisión visual responsive

La sesión autenticada se revisó con el override real de viewport, que sí fue
aplicado por Edge:

- `393×852`: `scrollWidth=378`; los dos controles se apilaron, la advertencia
  y la fecha efectiva quedaron visibles sin clipping ni scroll horizontal.
- `1280×900`: `scrollWidth=1265`; los controles se mostraron lado a lado con
  el resumen y la advertencia completos.

El override se restableció al terminar. No se tocaron producción, Vercel, DNS,
Supabase, secretos ni datos reales.

Si hubiera que revertir el comportamiento en staging, el procedimiento es
redeployar un SHA compatible con `QUOTE_RETENTION_ENABLED=false`; el flag no
restaura filas ya purgadas y el historial, ledger, agregado y tombstone quedan
como registros de retención.
