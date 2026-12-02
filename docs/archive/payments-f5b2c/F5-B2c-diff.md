# F5-B2c — Diff de integración UI de Pagos

Fecha: 2026-08-26

## Objetivo cerrado

Integrar los contratos HTTP de F5-B2b en el detalle privado de un pedido,
permitiendo consultar pagos y saldo, registrar un pago USD/VES con idempotencia
y mantener estados de carga, error, vacío y sin métodos activos. El corte es
local; no cambia la web pública, Turso remoto, R2, secretos, infraestructura,
recibos/PDF, la lista global de Pagos ni despliegues.

## Archivos añadidos

- `apps/admin-ui/src/features/payments/OrderPaymentsSection.tsx`
  - Panel de pagos del pedido con saldo, pagado, referencia, método, monto,
    estados de carga/error/vacío y acción de registro.
  - Tabla compacta para escritorio y tarjetas etiquetadas para móvil.
- `apps/admin-ui/src/features/payments/OrderPaymentModal.tsx`
  - Modal conectado al cliente API para registrar pagos.
  - Selector visual de moneda y listbox de método renderizado en portal; no usa
    el `<select>` nativo del navegador.
  - Monto con hasta dos decimales, tasa editable obligatoria para VES,
    referencia y nota opcionales, errores de negocio seguros y toast de éxito.
- `apps/admin-ui/src/features/payments/order-payments.css`
  - Layout de resumen, tabla y tarjetas responsive sin overflow horizontal.
- `apps/admin-ui/src/features/payments/payments-format.ts`
  - Formateo compartido de USD, BsF y fecha, separado de los componentes para
    conservar Fast Refresh sin nuevas advertencias.
- `apps/admin-ui/src/features/payments/OrderPaymentsSection.test.tsx`
  - Cubre contenido cargado, estados de carga/error/reintento y estado vacío.
- `apps/admin-ui/src/features/payments/OrderPaymentModal.test.tsx`
  - Cubre campos del modal y la ausencia de un selector nativo, reutilización
    de idempotencia ante reintento y cierre accesible del listbox con Escape,
    restauración de foco y modal conservado.

## Archivos modificados

- `apps/admin-ui/src/features/orders/OrderDetailPage.tsx`
  - Carga métodos, pagos por pedido y saldo desde el cliente API de F5-B2b.
  - Inserta el panel después de Productos, actualiza Pagado/Saldo del resumen
    y conecta el alta idempotente con recarga del pedido y pagos.
  - Mantiene intactos los cambios de estado del pedido y el flujo de edición.
- `apps/admin-ui/src/features/orders/order-detail.css`
  - Agrupa Productos y Pagos en una columna principal con separación uniforme.
- `apps/admin-ui/src/features/payments/register-payment.css`
  - Estilos del modal de registro, moneda segmentada y campos de error.

## Contrato consumido

| Operación | Cliente usado |
|---|---|
| Métodos activos | `GET /api/v1/payments/methods` |
| Pagos del pedido | `GET /api/v1/payments/by-order/:orderId` |
| Saldo del pedido | `GET /api/v1/payments/by-order/:orderId/balance` |
| Registrar pago | `POST /api/v1/payments` con `Idempotency-Key` |

El navegador solo llama al Worker del mismo origen. No recibe credenciales de
Turso/R2 y no persiste Base64 ni datos de servicios externos.

## Fuera de alcance y rollback

- `PaymentsPage` global conserva sus fixtures hasta que exista un endpoint de
  listado global y su aprobación de corte (siguiente F5-B2d).
- No se implementan recibos/PDF, correo/WhatsApp, imágenes/R2, migraciones
  remotas, despliegue, configuración bancaria ni cambios en la web pública.
- Antes de commit, el rollback es retirar los archivos nuevos y revertir solo
  las tres modificaciones de integración listadas arriba; no se tocaron datos
  remotos ni migraciones en este corte.
