# F5-B2a — Resultados y handoff

Fecha: 2026-08-26

## Verificación local

Comandos ejecutados:

- `pnpm.cmd verify:structure` — OK, 21 rutas requeridas.
- `pnpm.cmd lint` — OK, 0 errores; queda únicamente el warning preexistente
  `react-refresh/only-export-components` en
  `apps/admin-ui/src/features/customers/CustomerDetailPage.tsx`.
- `pnpm.cmd format:check` — OK.
- `pnpm.cmd typecheck` — OK en los cinco paquetes.
- `pnpm.cmd test` — OK: 22 tests de `api-contract`, 10 de `domain`, 17 de
  `ui`, 177 de `admin-ui` y 129 de `api-worker` (355 en total).
- Prueba enfocada de pagos — OK: 14/14 en
  `apps/api-worker/src/payment-repository.test.ts`.
- `pnpm.cmd build` — OK: build Vite y `wrangler deploy --dry-run` completados;
  34 archivos de assets, 279.85 KiB de upload total, sin despliegue remoto.
- `pnpm.cmd scan:bundle` — OK, 3 archivos sin marcadores de secretos.

Vitest y el build requirieron ejecución elevada únicamente por el bloqueo local
de Windows `spawn EPERM`; no se modificó ningún servicio externo.

## Criterios cubiertos

- Pagos USD y VES con importes enteros y snapshot de tasa.
- Precio/pago positivo, pago exacto y rechazo por saldo insuficiente.
- Pedido inexistente, moneda sin método activo, método inactivo y límites de
  texto.
- Pedido Entregado con saldo permitido; saldo cero rechazado.
- Concurrencia serializada con una sola alta válida.
- Idempotencia sin duplicar pagos.
- Auditoría `payment/create` y eventos comerciales de éxito/rechazo.
- Listado cronológico y snapshot de saldo.

## Próximo corte recomendado: F5-B2b

Implementar rutas HTTP protegidas y cliente API contra estos contratos:

1. `GET /api/v1/payments/methods` para métodos activos.
2. `GET /api/v1/orders/:id/payments` para listado y saldo.
3. `POST /api/v1/payments` con `Idempotency-Key`, actor de Access y mapeo
   seguro de errores.
4. Pruebas de autorización, `request_id`, respuestas allowlist y reintentos.

No implementar aún UI, recibo/PDF ni despliegue hasta cerrar ese contrato y su
smoke local. La revisión responsive pertenece al corte UI posterior.

## TODO/DECISION pendiente

- Definir el contrato HTTP final para errores por campo y para
  `PaymentExceedsBalanceError` sin exponer `balance_minor_usd` ni
  `attempt_minor_usd` al navegador.
- Decidir si la configuración de bancos y cuentas USDT requiere tablas propias
  antes del formulario de registro de pagos.
- Ampliar `business_events.event_type` en una migración posterior cuando otro
  módulo necesite eventos, sin reescribir `0016`.

## Estado de entrega

El corte queda verificado únicamente en local y sin commit/push/deploy. El árbol
conserva los cambios para que el siguiente agente implemente F5-B2b contra el
contrato cerrado.
