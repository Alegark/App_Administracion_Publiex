# F5-B2b — Diff del corte de API de Pagos

Fecha: 2026-08-26

## Objetivo cerrado

Exponer el dominio de Pagos mediante rutas HTTP privadas y un cliente API
tipado para la futura UI. El corte es local y server-side: no cambia la web
pública, Turso remoto, R2, secretos, infraestructura, recibos/PDF ni despliegues.

## Archivos modificados

- `packages/api-contract/src/index.ts`
  - Exporta `PAYMENT_METHODS_ENDPOINT`, `orderPaymentsBalanceEndpoint` y el
    código de error `PAYMENT_EXCEEDS_BALANCE`.
- `apps/api-worker/src/index.ts`
  - Protege las rutas de pagos con Cloudflare Access.
  - Añade `GET /api/v1/payments/methods`.
  - Añade `GET /api/v1/payments/by-order/:orderId` y su subruta
    `/balance` (el identificador se decodifica de forma segura).
  - Añade `POST /api/v1/payments` con header `Idempotency-Key` UUID,
    `request_id`, `ETag` y allowlist de errores.
  - No expone los campos numéricos internos del error de saldo insuficiente.
- `apps/api-worker/src/payment-routes.test.ts`
  - Cubre autorización, ausencia de Turso, métodos activos, listado, saldo,
    alta, ETag, replay/conflicto de idempotencia, exceso de saldo y métodos o
    rutas no permitidos.
- `apps/admin-ui/src/features/payments/payments-api.ts`
  - Añade funciones tipadas para métodos, pagos por pedido, saldo y alta.
  - Envía la idempotencia en el header y omite la clave del JSON para evitar
    discrepancias entre cuerpo y cabecera.
  - Convierte respuestas inválidas o errores HTTP en `PaymentApiError` con
    `status` y `code` seguros.
- `apps/admin-ui/src/features/payments/payments-api.test.ts`
  - Verifica rutas codificadas, payload, generación de clave, validación de
    respuestas y errores seguros.

## Contrato HTTP final

| Método | Ruta | Resultado |
|---|---|---|
| `GET` | `/api/v1/payments/methods` | Métodos activos ordenados por `display_order`. |
| `GET` | `/api/v1/payments/by-order/:orderId` | Pagos cronológicos del pedido. |
| `GET` | `/api/v1/payments/by-order/:orderId/balance` | Snapshot `total_minor`, `paid_minor` y `balance_minor` en USD. |
| `POST` | `/api/v1/payments` | Alta transaccional con `Idempotency-Key` UUID, `201`, `ETag` y pago creado. |

Todas las respuestas JSON incluyen `request_id`. Los errores de negocio usan
`PAYMENT_EXCEEDS_BALANCE`, `INVALID_TRANSITION`, `NOT_FOUND` o
`IDEMPOTENCY_CONFLICT` según corresponda; no se reenvían SQL, PII ni los
campos internos `balance_minor_usd`/`attempt_minor_usd`.

## Fuera de alcance

- No integrar todavía `PaymentsPage`, detalle de pedido ni modal de registro.
- No implementar recibo, PDF, correo, WhatsApp, configuración bancaria ni UI.
- No crear SQLite operativo, outbox, sync local ni acceso directo del navegador
  a Turso/R2.
- No ejecutar migraciones remotas, crear recursos, cambiar secretos, commit,
  push o deploy.
