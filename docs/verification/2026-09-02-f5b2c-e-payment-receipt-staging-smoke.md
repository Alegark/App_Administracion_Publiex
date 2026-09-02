# F5-B2c/e — Smoke autenticado de pago y recibo en staging

Fecha de ejecución: 2026-09-01 (hora local, `2026-09-02` UTC)

Worker: `publiex-admin`

URL: <https://publiex-admin.publiex.workers.dev>

Versión desplegada: `1b7b1b0c-3797-4f82-b24a-039d7d33e9e2`

Sesión: Cloudflare Access autenticada

## Fixture sintético

- Pedido `00001`, nombre identificable `F5B2 Payment Smoke 20260902`.
- Una línea enlazada al producto sintético existente `F4A2 Smoke Product
  20260831`, por `$1.23` USD.
- Sin cliente real; el pedido usa la opción de cliente no registrado.
- Referencia del pago: `F5B2-SMOKE-20260902`.

## Flujo comprobado

1. Se creó el pedido desde `Nuevo pedido` y el detalle mostró total `$1.23` y
   saldo `$1.23`.
2. `Registrar pago` abrió el modal con USD, método `Efectivo USD` y el monto
   completo. El pago se registró correctamente y el detalle mostró un pago,
   saldo `$0.00` y la referencia sintética.
3. `Pagos` mostró el registro en el listado global; el filtro `USD` conservó el
   mismo resultado.
4. `Recibo` abrió el preview desde el snapshot del pedido. El preview mostró
   `Descargar PDF` e `Imprimir / PDF`, sin `Guardar en documentos` ni panel de
   persistencia. La descarga se activó sin errores ni advertencias de consola.
5. El pedido se marcó `Hecho` y luego `Entregado`; el recibo volvió a abrirse
   mostrando el estado final, manteniendo la descarga bajo demanda y sin
   controles de persistencia.
6. En viewport `393×852`, Pagos y el preview del recibo conservaron
   `scrollWidth === clientWidth`; no hubo overflow horizontal. Los logs del
   navegador terminaron en `[]` para niveles `error`/`warn`.

## Limpieza y límites

El fixture quedó en estado terminal `Entregado` y está identificado como
sintético. El contrato actual no expone eliminación de pedidos ni pagos; por
eso no se ejecutó una purga destructiva ni se fingió que el registro había sido
borrado. No se tocaron datos reales, producción, Supabase, R2 ni proveedores
externos. El smoke cubre USD; la ruta BsF y los exports con datos quedan como
validaciones separadas.
