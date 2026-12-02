# F5-B2b — Resultados y handoff

Fecha: 2026-08-26

## Verificación local

Comandos ejecutados:

- `pnpm.cmd verify:structure` — OK, 21 rutas requeridas.
- `pnpm.cmd lint` — OK, 0 errores; queda únicamente el warning preexistente
  `react-refresh/only-export-components` en
  `apps/admin-ui/src/features/customers/CustomerDetailPage.tsx`.
- `pnpm.cmd format:check` — OK.
- `pnpm.cmd typecheck` — OK en los cinco paquetes.
- Prueba enfocada del Worker — OK: 20/20 en
  `payment-routes.test.ts` y `payment-repository.test.ts`.
- Prueba enfocada de Admin UI — OK: 5/5 en `payments-api.test.ts`.
- `pnpm.cmd test` — OK: 22 tests de `api-contract`, 10 de `domain`, 17 de
  `ui`, 182 de `admin-ui` y 135 de `api-worker` (366 en total).
- `pnpm.cmd build` — OK: TypeScript, Vite y `wrangler deploy --dry-run`;
  34 archivos de assets y 305.22 KiB de upload total (47.15 KiB gzip), sin
  despliegue remoto.
- `pnpm.cmd scan:bundle` — OK, 3 archivos sin marcadores de secretos.

Las pruebas de integración usan SQLite en memoria únicamente como harness
local; no se creó ni se habilitó una base SQLite operativa para V1.

## Criterios cubiertos

- Access obligatorio en los cuatro endpoints.
- Respuesta `503` cuando Turso no está configurado.
- Métodos activos, listado por pedido y snapshot de saldo.
- Alta con `Idempotency-Key` UUID, replay seguro y conflicto de payload.
- `request_id` en respuestas y `ETag` de la revisión del pago.
- Mapeo seguro de saldo insuficiente, pedido inexistente, pedido entregado sin
  saldo y errores de validación.
- Cliente API tipado con validación de forma de respuesta y rutas codificadas.

## Próximo corte recomendado: F5-B2c

Integrar el cliente API en la UI privada de Pagos y detalle de pedido:

1. Sustituir fixtures de `PaymentsPage` por listado remoto con estados de carga,
   vacío, error y reintento.
2. Mostrar métodos activos y saldo en el flujo de registro.
3. Registrar pagos USD/VES con monto de dos decimales, tasa requerida para VES,
   referencia/nota y feedback de idempotencia.
4. Actualizar el detalle del pedido sin cambiar el estado de producción.
5. Cubrir responsive móvil/escritorio y pruebas UI antes de cualquier smoke en
   staging.

Recibo, PDF, correo/WhatsApp, R2 y migraciones remotas siguen fuera de este
corte y requieren sus propias aprobaciones.

## Estado de entrega

F5-B2b queda verificado únicamente en local. No hay commit, push ni deploy.
El árbol conserva los cambios para que F5-B2c pueda integrar la UI contra el
contrato cerrado.
