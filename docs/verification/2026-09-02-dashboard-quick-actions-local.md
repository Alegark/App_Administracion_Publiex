# F6-A1 — Acciones rápidas del Dashboard

Fecha: 2026-09-02  
Entorno: rama de integración local

## Alcance

Se verificaron los destinos reales de las acciones rápidas existentes sin crear
contratos, migraciones, tablas, proveedores ni datos remotos. El corte se limita
al shell administrativo y reutiliza los formularios y modales ya implementados.

## Cambios

- Las acciones `Nuevo pedido` y `Nueva cotización` del Dashboard conservan sus
  callbacks de navegación y llegan a `/orders/new` y `/quotes/new`.
- El menú global `Nuevo` conserva sus cinco acciones. `Nuevo producto` ya usa
  un intent para abrir directamente el editor; `Nuevo cliente` ahora usa el
  mismo patrón y abre directamente el modal de alta en `/customers`.
- `Registrar pago` conserva la selección operativa existente: abre `/payments`
  y el botón de registro lleva a Pedidos para elegir el pedido antes de
  registrar el pago. No se cambió esa secuencia ni se ejecutó una mutación.
- El menú se cierra al seleccionar, con `Escape` o al pulsar fuera. Cancelar
  el alta de cliente devuelve al listado sin guardar.

## Verificación

Las pruebas focales cubren callbacks, intents, montaje del modal, cancelación,
las cinco acciones del menú y sus estados de cierre:

- `Dashboard.test.tsx`: 10 pruebas del Dashboard, incluidas las acciones y
  destinos esperados.
- `QuickMenu.test.tsx`: acciones disponibles, selección y cierre accesible.
- `customer-navigation.test.ts`: resolución de `create-customer` sin alterar
  navegación ordinaria.
- `CustomersPage.intent.test.tsx`: modal de alta, consumo del intent y
  cancelación.
- `CustomersPage.create-intent.test.tsx`: envío del payload real de alta a
  `createCustomer`, cierre del modal y recarga posterior de la lista.
- Las pruebas existentes de `NewOrderPage`, `QuoteEditorPage`, `ProductsPage`
  y `PaymentsPage` conservan los estados de carga/error, validación y guardado
  de sus formularios de destino.

El paquete Admin UI quedó en verde con 68 archivos y 338 pruebas. La prueba de
alta cubre el handoff UI → cliente API con una respuesta controlada; no se
enviaron formularios contra un Worker remoto ni se modificaron Turso, R2,
staging, producción o la web pública durante este corte.

## Límite del corte

La persistencia extremo a extremo UI → Worker → Turso de una nueva escritura
iniciada desde esos formularios, la recarga contra datos persistidos y la
validación con mayor volumen siguen siendo gates separados.
La confirmación ORD-R1 al marcar `Hecho` ya se muestra desde el listado y el
detalle; el envío externo, la plantilla, el remitente, el destinatario y el
recordatorio automático siguen fuera de alcance hasta definirlos y autorizar
delivery.

## Rollback

Revertir el commit de este corte restaura el enlace anterior de `Nuevo cliente`
sin requerir rollback de esquema ni limpieza de datos.
