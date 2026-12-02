# F5-B2a — Diff del corte de Pagos

Fecha: 2026-08-26

## Objetivo cerrado

Preparar el dominio server-side de pagos para que el siguiente corte pueda
exponer rutas HTTP sin duplicar reglas en React. Este corte no modifica la UI,
la web pública, Turso remoto, R2, secretos ni despliegues.

## Archivos nuevos

- `apps/api-worker/turso/migrations/0015_payments.sql`
  - Crea `payment_methods` con los cinco métodos iniciales aprobados.
  - Crea `payments` con importes enteros, moneda, snapshot de tasa VES,
    snapshot del nombre del método, referencia, nota, actor, revisión e
    idempotencia.
  - Añade índices para consulta cronológica por pedido y fecha.
- `apps/api-worker/turso/migrations/0016_business_events_payment.sql`
  - Crea el registro de eventos comerciales del corte con el conjunto cerrado
    `payment.recorded` y `payment.exceeds_balance`.
- `apps/api-worker/src/payment-repository.ts`
  - Añade altas transaccionales, listado por pedido, métodos activos y snapshot
    de saldo.
  - Usa `withIdempotency` con el ámbito `payments.create`.
  - Actualiza `orders.paid_minor`, `orders.balance_minor` y `orders.revision`
    con comprobación optimista dentro de la misma transacción.
  - Persiste auditoría y evento `payment.recorded`; registra el rechazo por
    saldo como `payment.exceeds_balance` sin ocultar el error original.
  - Convierte VES a centavos USD con `floor((amount * 100) / rate)` usando
    enteros seguros, conserva la tasa histórica y añade el residuo VES a la
    nota con warning estructurado; rechaza equivalentes menores a un centavo.
- `apps/api-worker/src/payment-repository.test.ts`
  - Añade 14 pruebas SQLite en memoria para reglas, concurrencia, idempotencia,
    auditoría, eventos, métodos, listado y validación.
- `packages/api-contract/src/payment-validators.ts`
  - Define tipos, respuestas, límites y validadores estrictos de pagos.

## Archivos modificados

- `packages/api-contract/src/index.ts`
  - Exporta los contratos y validadores de pagos.
  - Añade `PAYMENTS_ENDPOINT`, `paymentEndpoint` y `orderPaymentsEndpoint`.

## Decisión funcional aplicada

`SPECS.md` indica que producción y pago son independientes y que un pedido
marcado como Entregado con saldo debe advertir y permitir continuar. Por eso el
repositorio permite pagar un pedido `delivered` con saldo positivo y solo
rechaza el intento cuando el saldo actual ya es cero, usando
`OrderDeliveredWithBalanceError`. La integración HTTP deberá mapear los errores
sin exponer los campos numéricos internos.

## Fuera de alcance confirmado

- No se añadieron rutas `/api/v1/payments` ni controladores.
- No se tocaron `apps/admin-ui`, recibos, PDF, web pública, R2, Turso remoto,
  Cloudflare, secretos ni scripts de despliegue.
- No se creó SQLite operativo, sincronización local ni outbox.

## Delegación

Se intentó entregar el corte a Ox Alpha Free mediante el subagente aprobado,
pero el proveedor devolvió `unreadable_encrypted_agent_task` antes de ejecutar
código. No se crearon agentes de recuperación; la implementación y revisión
final se realizaron en el árbol local por el agente principal.
