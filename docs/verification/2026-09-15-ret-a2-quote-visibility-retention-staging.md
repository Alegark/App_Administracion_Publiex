# RET-A2: staging de visibilidad y retención total

Fecha de verificación: 2026-09-15 (UTC)

## Alcance

Esta nota registra el gate remoto de RET-A2 en `publiex-admin-staging-v2` y en
el Worker administrativo de staging. No se tocaron producción, Vercel, DNS,
Supabase ni el repositorio público.

Fuente integrada y desplegada: `c186bdc03129ed0ac25b140a18c229f05c8c5131`.

## Migración e integridad

- El preflight remoto de `0001`–`0042` no mostró drift ni versiones parciales.
  `0041` y `0042` conservaron sus checksums originales.
- Se aplicó únicamente la migración aditiva
  `0043_quote_retention_total_period.sql`. La fila remota de
  `schema_migrations` quedó en `0043` con checksum
  `6616873fae846b88aa1790b450ae9e64893167ced1f45b51c332740933f1d938`.
  La cuenta de migraciones es 43.
- `idx_quotes_created_at` existe como
  `CREATE INDEX idx_quotes_created_at ON quotes (created_at DESC, id ASC)`.
- `PRAGMA integrity_check` devolvió `ok`; `PRAGMA foreign_key_check` devolvió
  cero filas antes y después del smoke de purga.

La migración se ejecutó desde la pestaña Turso autenticada de la base de
staging. Se creó un token de base con alcance Read & Write y expiración de un
día para el acceso autorizado; su valor nunca se leyó, copió, guardó en un
archivo, variable, historial, chat o Git. No se invalidaron tokens existentes.

## Worker y cron

El despliegue de smoke con `QUOTE_RETENTION_ENABLED=false` quedó en la versión
`2859beb2-cbc8-493c-87bd-1e526d6c94fc`. Health devolvió 200, el acceso sin
sesión devolvió 401 y la UI mostró el login de staging.

El despliegue final, desde el mismo SHA integrado, quedó en la versión activa
`815a9f98-4175-4728-a5de-5a6c7b070e27` con
`QUOTE_RETENTION_ENABLED=true`. Conservó el cron `*/5 * * * *` y los bindings
de staging. Health devolvió 200.

El tail del tick `2026-09-15T07:25:34.119Z` mostró:

```text
event=quote_retention skipped=false marked_count=1 purged_count=1
cron=*/5 * * * *
document_reconciliation scanned=2 completed=2 failed=0 deferred=0
```

## Settings y UI

La fila final de `quote_retention_settings` quedó con `retention_months=3`,
`grace_days=30`, `last_run_day=2026-09-15` y `last_run_at=2026-09-15T07:25:34.119Z`.
La UI owner-only confirmó que el plazo de 3 meses es total desde `closed_at`,
que el aviso de 30 días ocurre antes de la fecha final y que `Nunca` suspende
marcas y purgas conservando fechas pending. Después del smoke se restauró 3/30.

La lista administrativa confirmó el filtro server-side de últimos 30 días y el
control `Mostrar anteriores`. Se probó su combinación con búsqueda, estado,
badges de origen web y paginación. La revisión real de responsive de la misma
superficie cubrió `1280x900` y `393x852`; `scrollWidth` coincidió con el ancho
visible y no hubo overflow.

## Fixture y purga controlada

La cotización sintética `00151` se creó desde la UI sin cliente ni datos reales,
con un ítem de smoke de USD 1.23. Antes de la limpieza tenía un ítem, un evento,
historial de número y ningún archivo R2.

Como el fixture seguía abierto y la guardia diaria ya había corrido, se aplicó
el mecanismo de fixture documentado: solo ese ID se representó como cerrado con
`closed_at=2026-01-01T00:00:00.000Z`, y se rearmó únicamente `last_run_day` para
permitir el siguiente tick. La eliminación ocurrió exclusivamente dentro del
cron real; no se ejecutó `DELETE` manual.

La verificación posterior confirmó:

- `quote_count=0`, `item_count=0`, `event_count=0`, `guard_count=0` y
  `file_count=0`.
- Historial de número: una fila para `00151`.
- Ledger: una fila, `closed_at=2026-01-01T00:00:00.000Z`,
  `purge_after=2026-04-01T00:00:00.000Z`,
  `purged_at=2026-09-15T07:25:34.119Z`, `total_minor=123` y actor del sistema.
- Agregado mensual `2026-01`: `purged_count=1`, `total_minor=123` y el mismo
  `last_purged_at`.
- Auditoría mínima `retention_purged`: una fila con número, fechas y actor del
  sistema. No había archivo R2, por lo que no correspondía tombstone.

## Verificación local y rollback

El `pnpm check` completo del SHA integrado pasó con 886 pruebas e inventarios.
La migración 0043 no se revierte con SQL destructivo. El rollback funcional es
desactivar `QUOTE_RETENTION_ENABLED` y desplegar un SHA compatible; las
cotizaciones ya purgadas no se restauran y los registros permanentes de número,
ledger y agregado se conservan.
