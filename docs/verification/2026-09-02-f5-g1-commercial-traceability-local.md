# F5-G1 — Trazabilidad comercial local

## Resultado

El 2026-09-02 se verificó en SQLite efímera el flujo comercial completo del
administrativo:

`cliente + producto/variante → cotización → pedido → pago parcial → pago final → Hecho → Entregado → recibo`

La prueba usa los handlers HTTP privados existentes y crea los datos sintéticos
con idempotencia. No modifica staging, producción, Turso Cloud, R2, Vercel ni
el repositorio de la web pública.

## Comprobaciones

- El cliente se crea por `POST /api/v1/customers`; el producto con su variante
  se crea por `POST /api/v1/products`.
- La cotización resuelve server-side la categoría, producto y variante, y
  conserva el precio aplicado (`$45.00 × 2 = $90.00`) y la descripción
  histórica.
- `POST /api/v1/orders/from-quote/:id` es idempotente: el reintento devuelve el
  mismo pedido y solo queda una relación `source_quote_id`.
- Una recarga con un handler nuevo conserva cliente, snapshots, importes,
  origen de la cotización y revisión.
- Se registra un pago parcial de `$40.00` y uno final de `$50.00`; el saldo pasa
  de `$50.00` a `$0.00`, el reintento del primer pago no duplica filas y quedan
  exactamente dos pagos.
- La solicitud de corte se marca mientras el pedido está pendiente. Al pasar a
  `done` y luego a `delivered`, `cut_requested` se limpia y la producción,
  entrega y pago permanecen como estados independientes.
- El recibo se reconstruye desde el snapshot del pedido y queda asociado al
  pago final. No se crea ningún PDF ni fila en `document_files`.
- Después de cambiar nombre y precio actuales del producto y la variante, la
  cotización convertida, el pedido y el recibo siguen mostrando nombres,
  precios, descripción y total históricos.
- Los controles SQL confirman un evento de conversión de cotización, tres
  eventos relevantes del pedido (`converted` y dos cambios de estado), dos
  pagos, saldo cero, estado `delivered` y `document_files = 0`.

## Verificación reproducible

```text
pnpm --filter @publiex/api-worker exec vitest run src/commercial-flow.test.ts --reporter=verbose
```

Resultado: 1 archivo de prueba y 1 prueba aprobados.

## Límite y rollback

Este subcorte añade únicamente cobertura de integración local y su evidencia;
no cambia contratos, migraciones, rutas, UI, proveedores ni datos remotos.
Revertir el commit del subcorte retira la prueba y el documento sin restaurar
datos de negocio.
