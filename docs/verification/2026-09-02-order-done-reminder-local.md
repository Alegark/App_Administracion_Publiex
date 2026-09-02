# ORD-R1 — Confirmación del aviso al marcar un pedido como hecho

Fecha: 2026-09-02
Entorno: rama de integración local

## Alcance

Se implementó la confirmación explícita prevista por SPECS #19 cuando el
operador intenta pasar un pedido pendiente a `Hecho`, tanto desde el listado
como desde el detalle. El corte conserva la mutación existente y no añade
proveedor, migración, endpoint ni datos nuevos.

## Comportamiento verificado

- `Marcar hecho` abre el diálogo `¿Enviar aviso por correo ahora?` antes de
  llamar a `setOrderStatus`.
- `Ahora no` cierra el diálogo y ejecuta la mutación existente a `done`; la UI
  muestra que el recordatorio puede revisarse después del plazo configurado.
- `Cancelar`, el cierre del modal o Escape dejan el pedido pendiente y no
  generan ninguna mutación.
- `Enviar ahora` permanece visible pero deshabilitado con una explicación
  explícita: el envío transaccional todavía no está habilitado y no se llama a
  ningún proveedor.
- Mientras `Ahora no` guarda, el diálogo permanece abierto, muestra
  `Guardando…` y bloquea cancelar, Escape y el cierre por backdrop; un fallo
  conserva el pedido pendiente y permite reintentar.
- El mismo componente se reutiliza en lista y detalle, con layout responsive
  heredado del modal y sin cambios de esquema.

## Verificación

Pruebas focales:

- `OrderDoneReminderDialog.test.tsx`: 2 pruebas de copia, estado deshabilitado
  y callbacks.
- `OrdersPage.test.tsx`: confirmación, cancelación y mutación `Ahora no` desde
  el listado, además de guardado pendiente, bloqueo de cancelación y error
  reintentable.
- `OrderDetailPage.reminder.test.tsx`: confirmación, cancelación, mutación
  `Ahora no` y bloqueo durante el guardado desde el detalle.

El paquete Admin UI quedó en verde con 68 archivos y 341 pruebas. También
pasaron formato, lint y typecheck. No se enviaron correos ni se modificaron
Turso, R2, staging, producción o la web pública.

## Límite del corte

No hay envío externo, outbox adicional, recordatorio automático ni llamada a
Gmail/proveedor. Siguen pendientes la decisión de proveedor, plantilla,
remitente, destinatario, contenido, semántica del recordatorio y autorización
separada para delivery externo.
Las preguntas de ese siguiente corte quedan registradas en
`docs/decisions/0017-order-done-notice.md`.

## Rollback

Revertir el commit de este corte restaura el cambio directo a `Hecho` sin
requerir rollback de esquema ni limpieza de datos.
