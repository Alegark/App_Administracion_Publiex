# F5-A1b — persistencia local de cotizaciones

Fecha: 2026-08-22

## Alcance verificado

- Migración aditiva `0013_quotes.sql` con secuencias documentales,
  cotizaciones, items y eventos.
- Numeración humana reservada dentro de la misma transacción que crea el
  documento; un rollback no consume el número.
- Alta idempotente, snapshots de cliente y catálogo, dinero exacto mediante el
  núcleo F5-A1a, auditoría sin PII y eventos de dominio.
- Lectura y listado, edición de documentos abiertos con revisión optimista y
  reemplazo atómico de items.
- Transiciones `open → closed → open` y `open → converted`, con invariantes SQL
  para `closed_at` y `converted_order_id`.
- Descuentos por cantidad de items enlazados resueltos server-side por el mayor
  tramo activo alcanzado; los valores manipulables del cliente se ignoran.
- Productos y variantes enlazados deben estar activos. Los personalizados
  conservan precio `0` como valor válido.
- Conflictos concurrentes de pedido convertido se traducen a un error de
  dominio y no exponen el error SQL.

## Evidencia

- Pruebas enfocadas del repositorio: 12/12.
- `@publiex/api-worker`: 12 archivos y 102/102 pruebas.
- `pnpm.cmd check`: aprobado con 295 pruebas totales, lint sin errores, formato,
  TypeScript, builds, Wrangler dry-run y escaneo del bundle.
- Lint conserva el warning no bloqueante preexistente de Fast Refresh en
  `CustomerDetailPage.tsx`.
- Luna `max` detectó dos hallazgos altos y dos medios; el mismo implementador
  añadió regresiones, corrigió los cuatro y la revalidación final fue aprobada.

## Límites y siguiente paso

Este corte es exclusivamente local. No incorpora contrato HTTP, rutas, cliente
de datos, interfaz, conversión real a pedido, PDF, adjuntos ni despliegue.

El siguiente corte es F5-A1c: contrato API, rutas privadas y cliente TypeScript
para listar, consultar, crear, editar, cerrar y reabrir cotizaciones. La
conversión a pedido permanece fuera hasta existir el repositorio de pedidos.

No se modificaron Turso staging, Cloudflare, R2, Supabase ni la web pública.
