# F5-B2a — Tarea para M3 (implementación local de Pagos server-side)

## Objetivo único

Cerrar **F5-B2a**: contrato, migración y repositorio transaccional de pagos en
el Worker. El corte es **server-side y local**: no incluye UI, recibos, PDF,
proveedor externo, despliegue, secretos, infraestructura ni cambios en la web
pública. No añadir endpoints `routes`/`index` más allá de lo estrictamente
necesario; la integración con HTTP y rutas se cubre en F5-B2b.

## Archivos permitidos

- `apps/api-worker/turso/migrations/0015_payments.sql` (nuevo).
- `apps/api-worker/src/payment-repository.ts` (nuevo).
- `apps/api-worker/src/payment-repository.test.ts` (nuevo, obligatorio).
- `packages/api-contract/src/index.ts` (extender, sin romper consumidores).
- `packages/api-contract/src/payment-validators.ts` (nuevo, recomendado).

No tocar `apps/api-worker/src/index.ts`, `apps/admin-ui/**`,
`apps/api-worker/wrangler.jsonc`, scripts de deploy, secretos, R2, Turso
remoto, ni la web pública. Si se necesita un cambio en
`apps/api-worker/src/index.ts` para que las pruebas existentes sigan pasando,
hacerlo mínimo y reversible.

## Contexto obligatorio a leer

- `AGENTS.md`.
- `SPECS.md` (secciones 6, 7.5, 9, 14, 15, 16; lo demás no es necesario).
- `docs/design/UI_UX_BLUEPRINT.md` (PAY-01, PAY-02, PAY-03 y reglas de UI
  que el modelo de datos debe sostener; sin implementar UI).
- `apps/api-worker/src/order-repository.ts` y su test (patrón a imitar).
- `apps/api-worker/src/quote-repository.ts` y su test.
- `apps/api-worker/src/idempotency.ts` (uso obligatorio en altas).
- `apps/api-worker/turso/migrations/0014_orders.sql` (conservar columnas y
  auditoría; la migración `0015` debe ser **aditiva y compatible**).
- `apps/api-worker/turso/migrations/0003_audit_log.sql` y
  `0005_audit_log_index.sql`.

## Reglas de negocio a codificar

- Un pedido admite **0, 1 o múltiples pagos**; cada pago se persiste como fila
  aparte, **no** como columna agregada.
- Producción y pago son **estados independientes**: registrar/abonar un pago
  **no** cambia `orders.status` ni `orders.cut_requested`.
- Cada pago guarda:
  - `id` (UUID v4).
  - `order_id` (FK a `orders.id`, no permite pagos sin pedido existente).
  - `currency`: `"USD"` | `"VES"` (código ISO 4217 en MAYÚSCULAS; el set se
    mantiene en `payment_methods` y el `currency` del pago **debe** estar en
    ese set).
  - `amount_minor`: entero en **unidades menores** de la moneda
    correspondiente (céntimos para USD; para VES usar la **misma convención
    de céntimos** con dos decimales, para evitar `float`).
  - `exchange_rate_minor_per_usd`: **solo** cuando `currency = "VES"`. Es la
    cantidad de unidades menores VES por cada USD; se persiste como snapshot
    histórico inmutable (no recalcular).
  - `method_label_snapshot`: nombre legible del método activo al momento del
    pago. Persistir el snapshot para que cambios de configuración no
    reescriban históricos.
  - `payment_method_code`: código FK opcional a `payment_methods.code`.
  - `reference`: opcional, hasta 120 caracteres.
  - `received_at`: timestamp del momento del pago (`TursoClock.nowIso()`).
  - `received_by`: subject del actor que registró.
  - `note`: opcional, hasta 500 caracteres.
  - `revision` (1 al crear), `created_at`, `updated_at`.
  - `idempotency_key`: persistido para reintentos seguros.
- Reglas de validación:
  - `amount_minor > 0`.
  - No se permite registrar un pago si `order.status = 'delivered'` y ya hay
    saldo pendiente; debe devolver `OrderDeliveredWithBalanceError`.
  - Pago que supere el saldo del pedido → `PaymentExceedsBalanceError` con
    mensajes seguros (sin exponer números internos).
  - `currency` desconocido o no presente en `payment_methods` activos →
    `UnsupportedCurrencyError`.
- Auditoría obligatoria:
  - Insertar fila en `audit_log` con `entity_type='payment'`, `entity_id`,
    `action='create'`, `actor_subject`, `request_id` cuando se exponga.
  - `business_events` con tipo `payment.recorded`; si la tabla aún no
    admite ese `event_type`, **crear** migración aditiva
    `0016_business_events_payment.sql` con un set cerrado de tipos
    (`payment.recorded`, `payment.exceeds_balance`).
- Revisión optimista y concurrencia:
  - Altas usan `withIdempotency` con `scope='payments.create'`.
  - Si dos altas concurrentes intentan pagar el último céntimo del saldo,
    la segunda debe fallar con `PaymentExceedsBalanceError` (controlado por
    transacción y un re-check de `orders.balance_minor` dentro de la
    transacción).
- Cálculo de saldo:
  - `paid_minor` y `balance_minor` viven en `orders`; **no** se duplican
    campos monetarios en `payments`. La suma de pagos por pedido
    (normalizados a USD con su `exchange_rate_minor_per_usd` snapshot) debe
    coincidir con `orders.paid_minor`. La normalización a USD se hace solo
    para el cálculo de `paid_minor`; el resto de campos del pago conserva
    su moneda original.
- Para VES: `paid_minor_usd_equivalent = floor((amount_minor * 100) /
  exchange_rate_minor_per_usd)`, porque ambos valores están expresados en
  unidades menores y el resultado debe volver a centavos USD. Los enteros
  deben calcularse con precisión segura (sin `float`). La porción VES que no
  alcanza un centavo USD se registra en la nota del pago
  (`Residuo no aplicado: X unidades VES`) y se lanza warning estructurado.
  Si el importe VES no alcanza un centavo USD, se rechaza para no guardar un
  pago que no reduzca el saldo. La elección de `floor` evita acreditar más
  dinero del recibido y la nota conserva el residuo histórico.
- Tipos de moneda y métodos:
  - Crear la tabla `payment_methods` con la lista inicial aprobada
    (Efectivo USD, Efectivo Bs., Pago móvil, Transferencia bancaria, USDT)
    y su moneda asociada. Esto vive **dentro** de la migración
    `0015_payments.sql` para que el repositorio no requiera dependencias
    circulares. Documentar que cambios futuros a métodos se harán en otra
    migración aditiva.

## Migración `0015_payments.sql`

Estructura obligatoria (ajustar si hay convención existente en
`0014_orders.sql`):

```sql
CREATE TABLE payments (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  currency TEXT NOT NULL CHECK (currency IN ('USD','VES')),
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  exchange_rate_minor_per_usd INTEGER,
  payment_method_code TEXT REFERENCES payment_methods(code),
  method_label_snapshot TEXT NOT NULL,
  reference TEXT,
  note TEXT,
  received_at TEXT NOT NULL,
  received_by TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  idempotency_key TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (
    (currency = 'USD' AND exchange_rate_minor_per_usd IS NULL) OR
    (currency = 'VES' AND exchange_rate_minor_per_usd IS NOT NULL AND exchange_rate_minor_per_usd > 0)
  )
);
CREATE INDEX payments_order_id_idx ON payments(order_id);
CREATE INDEX payments_received_at_idx ON payments(received_at);

CREATE TABLE payment_methods (
  code TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  currency TEXT NOT NULL CHECK (currency IN ('USD','VES')),
  is_active INTEGER NOT NULL DEFAULT 1,
  display_order INTEGER NOT NULL DEFAULT 0
);
INSERT INTO payment_methods (code, label, currency, is_active, display_order) VALUES
  ('CASH_USD',  'Efectivo USD',           'USD', 1, 1),
  ('CASH_VES',  'Efectivo Bs.',           'VES', 1, 2),
  ('PAGO_MOVIL','Pago móvil',             'VES', 1, 3),
  ('TRANSFER',  'Transferencia bancaria', 'VES', 1, 4),
  ('USDT',      'USDT',                   'USD', 1, 5);
```

Si decides crear `0016_business_events_payment.sql` para ampliar el set de
eventos permitidos, esa migración también es aditiva y debe vivir dentro del
alcance de archivos permitidos.

## Contratos y validadores

En `packages/api-contract/src/index.ts` (o archivo nuevo), exponer:

- `PaymentMethod` (`code`, `label`, `currency`, `is_active`, `display_order`).
- `PaymentCurrency = 'USD' | 'VES'`.
- `Payment` (registro devuelto al cliente) con los mismos campos anteriores,
  más `payment_method_code` y `exchange_rate_minor_per_usd` solo si aplica.
- `CreatePaymentRequest` con `order_id`, `currency`, `amount_minor`,
  `method_code`, `reference?`, `note?`,
  `exchange_rate_minor_per_usd?` (obligatorio si `currency='VES'`),
  `idempotency_key?`.
- Validadores `isPayment`, `isCreatePaymentRequest`, `isPaymentMethod`,
  `isPaymentCurrency`. Mensajes de error **seguros** (sin SQL, sin PII).
- Endpoints (solo constantes, no implementar rutas):
  `PAYMENTS_ENDPOINT = `${API_V1_PREFIX}/payments`` y helpers de path.

Las pruebas existentes en `packages/api-contract` deben seguir pasando. No
romper el `is*Response` actual.

## Repositorio

`payment-repository.ts` debe exportar, como mínimo:

- `class PaymentValidationError extends Error`.
- `class PaymentExceedsBalanceError extends Error` (los campos
  `balance_minor_usd` y `attempt_minor_usd` solo se exponen al log
  server-side, no a la respuesta al cliente).
- `class UnsupportedCurrencyError extends Error`.
- `class OrderNotFoundError extends Error`.
- `class OrderDeliveredWithBalanceError extends Error`.
- Función `createPayment(executor, clock, input, actor, requestId):
  Promise<Payment>` que:
  1. Valida `currency` contra `payment_methods` activos.
  2. Carga el pedido y verifica existencia.
  3. Si `order.status='delivered'` y el `balance_minor` actual es cero,
     rechaza con `OrderDeliveredWithBalanceError`.
  4. Calcula el equivalente USD del pago (con snapshot si VES) y verifica
     que `orders.balance_minor` cubra el pago dentro de la misma
     transacción.
  5. Inserta `payments`, actualiza `orders.paid_minor`/
     `orders.balance_minor`/`orders.revision`, escribe `audit_log` y (si
     existe) `business_events`.
  6. Devuelve el registro insertado.
- Función `listPaymentsByOrder(executor, clock, orderId):
  Promise<readonly Payment[]>`.
- Función `listActivePaymentMethods(executor, clock):
  Promise<readonly PaymentMethod[]>`.
- Función `getOrderBalanceSnapshot(executor, clock, orderId): Promise<{
  total_minor: number; paid_minor: number; balance_minor: number;
  currency: 'USD' }>`.

Reglas de implementación:

- Usar `inTransaction` para todo lo que modifica más de una fila.
- Usar `withIdempotency` para `createPayment`.
- Números: `Number.isSafeInteger` y nunca `parseFloat`/`Number(...)` sin
  validación previa.
- Mensajes de error visibles al cliente en español, sin exponer SQL ni PII.
- Sin `any`. Tipos explícitos o `unknown` con guardas.

## Pruebas obligatorias

- `createPayment` con pedido existente y pago en USD.
- `createPayment` con pedido existente y pago en VES, snapshot presente.
- `createPayment` con pago que iguala exactamente el saldo pendiente.
- `createPayment` con pago que **supera** el saldo →
  `PaymentExceedsBalanceError`.
- `createPayment` con `currency` no soportado → `UnsupportedCurrencyError`.
- `createPayment` con `order_id` inexistente → `OrderNotFoundError`.
- `createPayment` con pedido `delivered` y saldo cero →
  `OrderDeliveredWithBalanceError`.
- Concurrencia: dos pagos simultáneos que juntos exceden el saldo: uno se
  persiste, el otro lanza `PaymentExceedsBalanceError`. Usar `Promise.all`.
- Idempotencia: la misma `idempotency_key` no crea pagos duplicados y
  devuelve el mismo registro.
- Auditoría: tras un alta, existe una fila en `audit_log` con
  `action='create'` y `entity_type='payment'`.
- `listPaymentsByOrder` devuelve pagos en orden cronológico ascendente por
  `received_at`.
- `listActivePaymentMethods` devuelve los métodos iniciales.
- Validación de entrada (importe cero, currency inválida, método inactivo,
  `reference` > 120, `note` > 500).

Las pruebas deben usar `applyMigrations` y bases en memoria como el resto del
repositorio; ver `quote-repository.test.ts` como referencia.

## Criterios de aceptación

- `pnpm.cmd test` pasa incluyendo las nuevas pruebas.
- `pnpm.cmd typecheck` sin errores.
- `pnpm.cmd lint` sin nuevos warnings.
- `pnpm.cmd format:check` limpio.
- Ningún cambio en UI, rutas HTTP, web pública, R2, Turso remoto, secretos
  ni scripts de despliegue.

## Rollback

- Eliminar `0015_payments.sql` (y `0016_business_events_payment.sql` si se
  creó) antes de hacer commit. La rama queda como si el corte nunca hubiera
  ocurrido.
- Si alguna prueba nueva se rompe en CI, revertir el commit, no modificar la
  migración existente.

## Fuera de alcance (no delegable)

- Rutas HTTP (`/api/v1/payments`), controladores, validación con `If-Match`.
- UI, componentes, receipts, PDF.
- Cualquier cambio en Cloudflare, Turso remoto, R2, Supabase o la web
  pública.
- Decisiones de seguridad, esquema o migración distintas a las descritas.

## Entrega

- Diff final en `docs/archive/payments-f5b2a/F5-B2a-diff.md` con archivos tocados.
- Resumen de pruebas ejecutadas y resultados en
  `docs/archive/payments-f5b2a/F5-B2a-results.md`.
- Lista de `TODO/DECISION` que necesiten aprobación posterior.
- Si encuentras algo no cubierto, **detente y pregunta** en lugar de
  inventar.
