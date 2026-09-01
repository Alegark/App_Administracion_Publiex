# F5-B1a — núcleo persistente de Pedidos

Fecha: 2026-08-23

## Alcance aplicado

- Se añadió la migración aditiva `0014_orders` con secuencia humana, pedidos,
  items con snapshots y eventos trazables.
- El repositorio permite alta, lectura, listado, edición con revisión optimista,
  cambio de estado y actualización independiente de `cut_requested`.
- Los estados son `pending`, `done` y `delivered`. Un corte solicitado solo es
  válido mientras el pedido está pendiente; pasar a Hecho o Entregado lo limpia.
- Totales, pagos y saldos se mantienen en unidades menores enteras y conservan
  las invariantes monetarias del núcleo de Cotizaciones.
- La conversión Cotización → Pedido conserva snapshots, actualiza la cotización
  en la misma transacción y es idempotente por cotización y por clave explícita.
  Una carrera concurrente devuelve el pedido ganador sin consumir secuencia y
  registra el resultado de idempotencia para impedir reutilizar la clave con
  otra cotización.
- `QuoteRepository` expone la conversión mediante el repositorio de Pedidos sin
  duplicar la lógica transaccional.

## Verificación

- `order-repository.test.ts`: 8/8 pruebas enfocadas aprobadas.
- Suite del Worker: 113/113 pruebas aprobadas.
- Pipeline completo: 326 pruebas aprobadas entre contratos, dominio, UI, Admin
  UI y Worker.
- `pnpm.cmd check` aprobó estructura, lint, formato, TypeScript, pruebas,
  builds, Wrangler dry-run y escaneo del bundle. Lint conserva únicamente el
  warning preexistente de Fast Refresh en `CustomerDetailPage.tsx`.
- Luna `max` revisó el mismo diff y aprobó la corrección final de la carrera
  concurrente con idempotencia.

## Límites y rollback

- No se añadieron todavía contrato HTTP, rutas, cliente Admin UI ni interfaz de
  Pedidos; corresponden a F5-B1b y cortes posteriores.
- No se ejecutó la migración en Turso ni hubo despliegue. Cloudflare, R2,
  Supabase y la web pública permanecieron intactos.
- El rollback local consiste en retirar `0014_orders.sql`, el repositorio y sus
  pruebas, y eliminar el método de conversión añadido a `QuoteRepository`.

## Resultado

F5-B1a queda cerrado localmente. El próximo corte propuesto es F5-B1b: contrato,
API privada y cliente tipado de Pedidos, sujeto a aprobación separada.
