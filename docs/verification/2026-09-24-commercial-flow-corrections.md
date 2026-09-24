# Verificación — correcciones del flujo comercial

- Fecha: 2026-09-24
- Alcance: cambios locales en `apps/admin-ui`, `apps/api-worker`,
  `packages/domain` (consumo desde admin-ui) y documentación; no hubo
  despliegues, migraciones remotas, cambios de `wrangler`/bindings/secretos ni
  escrituras en Cloudflare, Turso, R2, Access, Supabase o Vercel.

## Correcciones

1. **Entrega con saldo — advertencia.** Al pasar a `delivered` con
   `balance_minor > 0`, el detalle del pedido abre
   `OrderDeliverBalanceDialog` (Modal `@publiex/ui`, mismo patrón que
   `OrderDoneReminderDialog`). Advierte el saldo y permite continuar o
   cancelar; no bloquea (SPECS §14).
2. **Tasa de cambio precargada.** `OrderPaymentModal` consulta
   `GET /api/v1/web/rate` (endpoint admin existente) y precarga
   `ves_minor_per_usd`. Si falla o no hay tasa vigente, usa el respaldo
   `EXCHANGE_RATE = 100.5`. El operador sigue editando la tasa a mano.
3. **Preview de totales con `quantity_discounts`.** `estimateQuoteTotals` y el
   resumen de `NewOrderPage` reutilizan `calculateQuote` de `@publiex/domain` y
   resuelven el tramo activo igual que el Worker
   (`minimum_quantity <= qty`, activo, mayor umbral). Las líneas del editor
   conservan tiers del producto o el snapshot guardado como fallback.
4. **Recibos encadenados.** `ReceiptRepository.create` rellena
   `supersedes_receipt_id` con el recibo anterior del mismo pedido cuando la
   columna ya existe; sin esquema nuevo.
5. **Modal Registrar pago — pie visible.** Las acciones pasan al `footer` del
   `Modal` (fuera del cuerpo con scroll). En BsF, Referencia/Nota pueden
   desplazarse; Cancelar/Registrar permanecen a la vista en 1440×900 y
   393×852.
6. **Carrera de precarga de tasa.** La respuesta de `getWebsiteRate` no
   sobrescribe una tasa escrita a mano (`rateEditedRef`) ni recalcula el monto
   con la moneda inicial: usa `currencyRef` y solo sugiere BsF si la moneda
   actual es VES y el monto no fue editado.

## TODO/DECISION

Ninguno bloqueante en este corte. No se añadió endpoint nuevo de tasa: se
reutilizó `WEBSITE_RATE_ENDPOINT`.

## Verificación

- Pruebas focales: entrega con saldo, precarga de tasa, estimación con
  descuento por cantidad, encadenado de recibos, modal de pago.
- Revisión visual local (mock en `%TEMP%\publiex-visual-review-mock`, Vite
  `:5173`, sin staging/producción):
  - **1440×900:** diálogo «Entrega con saldo pendiente»; modal BsF con tasa
    `365.00`, monto sugerido y botones del pie visibles (`footer` dentro del
    viewport).
  - **393×852:** mismo modal BsF; pie visible; cuerpo con scroll para
    Referencia/Nota.
  - **Nuevo pedido:** Banner ×10 → Total estimado `$85.00` (descuento por
    cantidad $1.50/u).
- Pipeline `pnpm check` aprobado: estructura, lint, formato, typecheck,
  84 + 10 + 24 + 417 + 408 pruebas (más 8 del inventariado), builds,
  Wrangler dry-run y escaneo del bundle. Sin despliegue.

## Rollback

Revertir el commit de este corte restaura el comportamiento previo. No hay
migraciones, datos ni recursos remotos que restaurar.
