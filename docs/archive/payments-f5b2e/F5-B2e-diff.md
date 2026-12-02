# F5-B2e — Diff de integración de recibos privados

Fecha: 2026-08-26

## Archivos añadidos o modificados

- `packages/api-contract/src/receipt-validators.ts`
  - Define `Receipt`, `ReceiptItem`, `CreateReceiptRequest`, la respuesta
    tipada y guards estrictos con invariantes de saldo.
- `packages/api-contract/src/index.ts` y su prueba
  - Exporta el contrato y centraliza `GET/POST
    /api/v1/orders/{id}/receipts`.
- `apps/api-worker/turso/migrations/0017_receipts.sql`
  - Añade secuencia `receipt`, tablas de snapshot `receipts` y `receipt_items`,
    restricciones monetarias e índices.
- `apps/api-worker/src/receipt-repository.ts`
  - Emite recibos dentro de transacción, copia snapshots del pedido, valida
    pagos, aplica idempotencia y registra `receipt_created` en auditoría.
- `apps/api-worker/src/index.ts`
  - Expone la ruta privada de lectura/emisión con allowlist, `request_id`,
    errores seguros, `ETag` y método 405 para verbos no permitidos.
- `apps/api-worker/src/receipt-repository.test.ts` y
  `apps/api-worker/src/payment-routes.test.ts`
  - Cubren snapshot inmutable, secuencia, replay/conflicto de idempotencia,
    relación pago-pedido, errores HTTP y lectura del último recibo.
- `apps/admin-ui/src/features/orders/orders-api.ts`
  - Añade cliente tipado para obtener y crear el recibo.
- `apps/admin-ui/src/features/orders/OrderDetailPage.tsx` y
  `order-detail.css`
  - Añade acción `Recibo`, estado de preparación y apertura del preview sin
    mezclarlo con las acciones de pagos.
- `apps/admin-ui/src/features/orders/ReceiptPreview.tsx` y
  `receipt-preview.css`
  - Sustituye el fixture por datos reales del snapshot, logo Publiex, tablas
    alineadas, totales, dirección opcional, impresión/PDF del navegador y
    breakpoints de móvil.
- `apps/admin-ui/src/features/orders/OrderDetailPage.test.tsx`
  - Verifica render del preview y sus columnas/valores críticos.

## Contrato consumido

| Operación | Cliente usado |
|---|---|
| Último recibo | `GET /api/v1/orders/{id}/receipts` |
| Emitir recibo | `POST /api/v1/orders/{id}/receipts` con `Idempotency-Key` UUID y cuerpo `{}` o `generated_for_payment_id` |

El navegador llama únicamente al Worker del mismo origen; nunca recibe
credenciales de Turso o R2. El número del recibo se genera server-side y el
preview solo imprime el snapshot recibido.

## Próximo handoff

Mantener este contrato como única fuente para recibos. Antes de R2 o cualquier
despliegue, abrir un corte separado para decidir el generador PDF persistible,
la referencia de imagen/portada y las políticas de acceso. No reutilizar
Base64 ni crear un endpoint alternativo singular `/receipt`.
