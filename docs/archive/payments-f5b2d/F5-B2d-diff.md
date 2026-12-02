# F5-B2d — Diff de integración del listado global de Pagos

Fecha: 2026-08-26

## Archivos añadidos o modificados

- `packages/api-contract/src/payment-validators.ts`
  - Añade `PaymentListItem`, `PaymentListQuery`, `PaymentPageResponse`, sus
    guards y `parsePaymentListQuery` con allowlist, límites y fechas ISO
    calendario.
- `packages/api-contract/src/index.ts`
  - Exporta los tipos y validadores del listado.
- `apps/api-worker/src/payment-repository.ts`
  - Añade listado paginado con filtros de moneda, método y fechas; une pedido
    para exponer número de documento y snapshot de cliente; conserva orden
    estable y límites server-side.
- `apps/api-worker/src/index.ts`
  - Expone `GET /api/v1/payments` privado con respuesta paginada y
    `request_id`; mantiene el `POST` existente sin cambios de contrato.
- `apps/api-worker/src/payment-repository.test.ts` y
  `apps/api-worker/src/payment-routes.test.ts`
  - Cubren filtros, paginación, orden, validación de query y respuesta HTTP.
- `apps/admin-ui/src/features/payments/payments-api.ts` y su prueba
  - Añaden cliente tipado para listar pagos y validar la respuesta.
- `apps/admin-ui/src/features/payments/PaymentsPage.tsx`
  - Sustituye fixtures por API, incorpora filtros, paginación, estados y
    navegación a Pedidos para registrar un pago.
- `apps/admin-ui/src/features/payments/PaymentsPage.test.tsx`
  - Cubre datos renderizados, etiquetas semánticas, carga, error, vacío,
    paginación y carga inicial de métodos/pagos.
- `apps/admin-ui/src/features/payments/payments.css`
  - Define grid de escritorio, tarjetas etiquetadas y breakpoints responsive
    para filtros y paginación.
- `apps/admin-ui/src/app/App.tsx`
  - Pasa la navegación global a `PaymentsPage`.

## Limpieza

- Eliminados `apps/admin-ui/src/features/payments/payments-data.ts` y
  `apps/admin-ui/src/features/payments/RegisterPaymentModal.tsx` porque no
  tenían referencias y mantenían un flujo ficticio separado del contrato real.

## Contrato consumido

| Operación | Cliente usado |
|---|---|
| Listado global | `GET /api/v1/payments?currency=&method_code=&date_from=&date_to=&limit=&offset=` |
| Métodos activos | `GET /api/v1/payments/methods` |

Los filtros vacíos se omiten. El navegador solo llama al Worker del mismo
origen y nunca recibe credenciales de Turso/R2.

## Próximo handoff

Definir y aprobar el siguiente corte de documentos/recibos antes de tocar PDF,
selección de imagen o R2. Mantener F5-B2d como contrato cerrado y no afirmar
que el endpoint existe en staging hasta ejecutar un despliegue y smoke
autenticado separados.
