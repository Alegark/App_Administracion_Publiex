# F5-B1d — migración, despliegue y smoke de Pedidos en staging

Fecha local: 2026-08-25

## Alcance autorizado

- Aplicar de forma aditiva `0014_orders` en Turso staging.
- Desplegar el commit exacto que contiene F5-B1a/F5-B1b/F5-B1c al Worker de
  staging existente.
- Ejecutar un smoke autenticado con datos ficticios sobre Pedidos y la
  conversión desde Cotizaciones.
- Producción, R2, Supabase y la web pública quedaron fuera de alcance.

## Migración Turso

- Base: `publiex-admin-staging`.
- Antes del cambio, `schema_migrations` contenía `0001..0013`; `0014` no estaba
  aplicada.
- Se aplicó `apps/api-worker/turso/migrations/0014_orders.sql` con SHA-256
  `b95a14553bbc32f93fcdf9aadd7ceca3ffa980192e81fb00a61cbefe3f3f4296`.
- Turso registró `0014` el `2026-08-26T02:45:25.959Z` y confirmó las tablas
  `orders`, `order_items`, `order_events`, sus cuatro índices y la secuencia
  `order` con `next_value = 1` y padding 5.

## Build y despliegue

- Commit desplegado: `5ec1d46ff21eca77eee2c778506f9a4a8858f474`.
- `pnpm.cmd --filter @publiex/admin-ui build`: aprobado.
- `pnpm.cmd --filter @publiex/api-worker build`: aprobado mediante Wrangler
  dry-run; 34 assets estáticos y bundle Worker de 279.80 KiB (42.90 KiB gzip).
- URL: `https://publiex-admin.publiex.workers.dev`.
- Versión Worker: `ed5a5d92-dd86-497b-ae0a-4eb2d852ef7e`.

## Smoke autenticado

### Pedido directo `00001`

- Se creó con el cliente ficticio `SMOKE F5-B1D 20260825` y la línea
  personalizada `Servicio smoke F5-B1D`, cantidad 2 y precio inicial USD 12.50.
- La edición cambió el precio unitario a USD 13.25 y aplicó USD 0.50 de
  descuento general; Turso conserva subtotal 2650, descuento 50 y total 2600
  en unidades menores.
- Se verificaron, con recarga entre pasos, `pending` → solicitud de corte →
  `done` → `delivered`. Al pasar a `done`, `cut_requested` volvió a 0.
- El registro terminó `delivered`, revisión 5, total USD 26.00 y saldo USD 26.00.

### Cotización `00002` → pedido `00002`

- Se creó la cotización ficticia `SMOKE QUOTE F5-B1D 20260825`, con email
  reservado `smoke-f5b1d@example.invalid` y línea `Servicio conversión smoke`
  por USD 8.75.
- La cotización pasó de `open` revisión 1 a `converted` revisión 2. La interfaz
  retiró la acción de convertir después del primer éxito.
- Turso confirmó un único pedido de origen, `source_quote_id` enlazado a la
  cotización y el evento `converted`.
- Se abrieron dos editores sobre la revisión 1 del pedido convertido. El primero
  guardó USD 0.25 de descuento y produjo revisión 2/total USD 8.50; el segundo
  recibió `REVISION_CONFLICT`, conservó sus cambios y ofreció recargar la
  versión vigente. La recarga mostró el descuento USD 0.25 sin sobrescritura.

### Responsive y consola

- En viewport 393x852, Pedidos se presentó como tarjetas con todas sus acciones.
- `documentElement.scrollWidth`, `body.scrollWidth` e `innerWidth` coincidieron
  en 393 px; no hubo desbordamiento horizontal.
- No se registraron errores ni warnings propios de la aplicación. Los tres
  errores visibles provenían de `chrome-extension://.../share-modal.js` y no del
  Worker ni de los assets Publiex.

## Verificación directa de persistencia

- `00001`: `delivered`, `cut_requested = 0`, revisión 5, total 2600.
- `00002`: `pending`, `cut_requested = 0`, revisión 2, subtotal 875, descuento
  25, total/saldo 850 y referencia a la cotización convertida.
- Los eventos registrados fueron `created`, `edited`, `cut_requested`, dos
  `status_changed` y `converted`, según el flujo correspondiente.

## Límites y rollback

- Los datos ficticios se dejaron identificados para auditoría; no se borraron.
- No se modificaron producción, R2, Supabase, la web pública ni sus datos.
- Rollback de aplicación: restaurar la versión Worker anterior
  `ae19d4f4-50d6-4720-b164-2ed661bc04e8`.
- La migración es aditiva. Ante rollback de aplicación, conservar `0014` evita
  pérdida de los pedidos del smoke; cualquier retirada de esquema requeriría
  aprobación destructiva separada.

## Resultado

F5-B1d queda aprobado en staging. Pedidos y conversión desde Cotizaciones están
persistidos y verificados; pagos, recibos y PDF permanecen fuera de este corte.
