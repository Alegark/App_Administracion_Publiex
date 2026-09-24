# Verificación — correcciones clientes / contacts / marketing

- Fecha: 2026-09-24
- Alcance: cambios locales en `apps/admin-ui`, `apps/api-worker`,
  `packages/api-contract` y documentación; no hubo despliegues, migraciones
  remotas, cambios de `wrangler`/bindings/secretos ni escrituras en Cloudflare,
  Turso, R2, Access, Supabase o Vercel.

## Correcciones

1. **Dedup Google Contacts por email con teléfono no coincidente.**
   `google-contacts-repository` ya evalúa email aunque haya teléfonos; si el
   teléfono no coincide y el correo sí, propone `link_customer`/`exact_email`.
   Si teléfono y email apuntan a clientes distintos, propone
   `ignore`/`local_conflict`.
2. **Outbox de email — reintentos vs errores.**
   - `error_count` solo cuenta `status=error` con `next_attempt_at IS NULL`.
   - `retry_count` opcional cuenta reintentos programados.
   - `countEligibleRecipients` exige `next_attempt_at IS NOT NULL` (alineado con
     `deliverNext`, sin exigir `<= now` para el armado).
   - Fallos temporales dejan `terminal_outcome = null` mientras haya reintento;
     el terminal `'error'` queda para fallos sin nuevo intento.
3. **Header de Clientes.** Se quitaron los contadores locales engañosos
   «con saldo»/«por contactar»; el subtítulo muestra solo `N clientes`. Las
   pestañas del servidor siguen siendo la fuente de esos filtros.
4. **Auth0 fail-closed en rutas Google Contacts.** Prueba con sesión Auth0 sin
   `customers.contacts.manage` → `403 FORBIDDEN` en status, OAuth start,
   disconnect, sync, proposals y confirm.
5. **Helpers compartidos** `readGoogleContactsJson` /
   `googleContactsErrorCode` en `features/google-contacts-response.ts` para
   customers y settings.

## Usos de `terminal_outcome` revisados

- Migración `0028` (CHECK `NULL|error|unknown`).
- `logicalOutboxStatus`, `countEligibleRecipients`, `getCampaignResults`,
  `deliverNext`, `recoverStuckSending` (`unknown`), `finalizeFailure`,
  éxito (`NULL`).
- Filas históricas con `'error'` y `next_attempt_at` futuro siguen contando
  como reintento vía `next_attempt_at`, no como error terminal.

## TODO/DECISION

Ninguno bloqueante. No se inventaron totales de saldo/inactividad en el
header: la API solo expone `total` del filtro vigente.

## Verificación

- Pruebas focales: dedup GC, outbox/retry, Auth0 GC 403, header Clientes,
  panel marketing, helpers GC, contrato `retry_count`.
- Revisión visual local (mock `%TEMP%\publiex-visual-review-mock`, Vite
  `:5173`, sin staging/producción):
  - **1440×900 Clientes:** subtítulo `3 clientes` sin «con saldo»/
    «por contactar»; pestañas del servidor intactas.
  - **1440×900 Marketing:** panel de resultados con `Con error` y
    `En reintento` separados (1 + 1) y totales coherentes.
  - **393×852:** mismo header de Clientes (`3 clientes`) y panel de
    resultados con grilla apilada sin overflow aparente.
- Pipeline `pnpm check` aprobado: estructura, lint, formato, typecheck,
  84 + 10 + 24 + 422 + 412 pruebas (más 8 del inventariado), builds,
  Wrangler dry-run y escaneo del bundle. Sin despliegue.

## Rollback

Revertir el commit de este corte restaura el comportamiento previo. No hay
migraciones, datos ni recursos remotos que restaurar.
