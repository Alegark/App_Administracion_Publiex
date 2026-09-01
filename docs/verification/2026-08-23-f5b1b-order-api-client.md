# F5-B1b — contrato, API y cliente de Pedidos

Fecha: 2026-08-23

## Alcance aplicado

- `@publiex/api-contract` incorpora endpoints, tipos, envelopes y validadores
  estrictos para pedidos, estados, corte solicitado y conversión desde una
  cotización.
- El Worker expone rutas privadas para listar, obtener, crear, editar, cambiar
  estado, actualizar `cut_requested` y convertir una cotización a pedido.
- Las mutaciones exigen claves UUID de idempotencia. Edición y acciones exigen
  además `If-Match`; las respuestas vigentes entregan `ETag`.
- Los IDs se decodifican de forma segura y las rutas desconocidas, métodos no
  permitidos, validación, conflictos y fallos de servicio usan errores públicos
  controlados.
- El cliente TypeScript de Admin UI valida envelopes, codifica IDs y conserva
  `status`/`code` seguros en los errores de mutación.
- La conversión acepta exclusivamente `{}` vacío; arrays y otros cuerpos son
  rechazados antes de ejecutar el repositorio.

## Verificación

- Contrato: 22/22 pruebas aprobadas.
- Worker: 115/115 pruebas aprobadas.
- Admin UI: 168/168 pruebas aprobadas; el cliente de Pedidos aporta 3 pruebas
  enfocadas.
- Pipeline completo: 332 pruebas aprobadas entre contratos, dominio, UI, Admin
  UI y Worker.
- `pnpm.cmd check` aprobó estructura, lint, formato, TypeScript, pruebas,
  builds, Wrangler dry-run y escaneo del bundle. Lint conserva únicamente el
  warning preexistente de Fast Refresh en `CustomerDetailPage.tsx`.
- Luna `max` aprobó auth, rutas, validación, precondiciones, idempotencia,
  envelopes y errores después de una corrección dirigida al cuerpo de
  conversión.

## Límites y rollback

- No se modificaron el repositorio, la migración `0014_orders`, la UI visual,
  pagos, recibos, PDF, infraestructura ni datos remotos.
- F5-B1a/F5-B1b permanecen locales; staging continúa en la versión documentada
  por `2026-08-23-f5a1f-categories-staging.md`.
- El rollback local consiste en retirar los símbolos de contrato, rutas y
  pruebas de Pedidos y eliminar `orders-api.ts` con su prueba.

## Resultado

F5-B1b queda cerrado localmente. El siguiente corte propuesto es F5-B1c: lista,
detalle y editor responsive de Pedidos, sujeto a aprobación separada.
