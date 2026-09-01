# F5-A1c — contrato API y cliente de cotizaciones

Fecha: 2026-08-22

## Alcance verificado

- Contratos y validadores para listar, consultar, crear, editar, cerrar y
  reabrir cotizaciones.
- Rutas privadas `GET/POST /api/v1/quotes`, `GET/PATCH /api/v1/quotes/:id` y
  acciones `close`/`reopen`.
- Alta idempotente mediante el repositorio; edición y transiciones protegidas
  con `Idempotency-Key`, `ETag` e `If-Match`.
- Traducción segura de validación, cálculo monetario, transición, revisión,
  referencia ausente e idempotencia a errores HTTP sin detalles internos.
- Cliente TypeScript para las seis operaciones, con validación de envelopes y
  códigos de error utilizables por la futura interfaz.
- Las respuestas completas exigen `expires_at` explícito como `null` o fecha;
  los items personalizados aceptan referencias ausentes o `null` y los items
  enlazados siguen exigiendo producto.

## Evidencia

- `@publiex/api-contract`: 2 archivos y 21/21 pruebas.
- `@publiex/domain`: 10/10 pruebas.
- `@publiex/ui`: 17/17 pruebas.
- `@publiex/admin-ui`: 20 archivos y 149/149 pruebas.
- `@publiex/api-worker`: 12 archivos y 105/105 pruebas.
- `pnpm.cmd check`: aprobado con 302 pruebas totales, estructura, lint sin
  errores, formato, TypeScript, builds, Wrangler dry-run y escaneo del bundle.
- Lint conserva el warning no bloqueante preexistente de Fast Refresh en
  `CustomerDetailPage.tsx`.
- Luna `max` detectó tres hallazgos: cálculo monetario reportado como `503`,
  referencias `null` de items personalizados y `expires_at` omitible. El mismo
  implementador añadió regresiones y corrigió los tres; la revalidación final
  fue aprobada.

## Límites y siguiente paso

Este corte es exclusivamente local. No añade interfaz visual, conversión a
pedido, PDF, adjuntos, migraciones nuevas ni despliegue.

El siguiente corte es F5-A1d: interfaz responsive de lista, detalle y editor de
cotizaciones, integrada con este cliente y con estados de carga, error, vacío y
conflicto. Conversión a pedido, PDF y adjuntos permanecen fuera de alcance.

No se modificaron Turso staging, Cloudflare, R2, Supabase ni la web pública.
