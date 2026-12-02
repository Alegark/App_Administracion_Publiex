# F5-B2c — Resultados y handoff

Fecha: 2026-08-26

## Verificación local

Comandos ejecutados:

- `pnpm.cmd verify:structure` — OK, 21 rutas requeridas.
- `pnpm.cmd lint` — OK, 0 errores; queda únicamente el warning preexistente
  `react-refresh/only-export-components` en
  `apps/admin-ui/src/features/customers/CustomerDetailPage.tsx`.
- `pnpm.cmd format:check` — OK.
- `pnpm.cmd typecheck` — OK en los cinco paquetes.
- `pnpm.cmd test` — OK: 22 tests de `api-contract`, 10 de `domain`, 17 de
  `ui`, 188 de `admin-ui` y 137 de `api-worker` (374 en total).
- `pnpm.cmd build` — OK: TypeScript, Vite y `wrangler deploy --dry-run`; no se
  realizó despliegue remoto.
- `pnpm.cmd scan:bundle` — OK, 3 archivos sin marcadores de secretos.
- `git diff --check` — OK.
- Preview local — `http://127.0.0.1:4173/` respondió HTTP 200 y entregó el
  `index.html` con el nodo raíz de la aplicación. El preview se detuvo después
  de la comprobación.

La suite de API usa SQLite en memoria únicamente como harness local; no se creó
ni se habilitó una base SQLite operativa para V1. El preview local no tiene una
sesión Access/Turso configurada, por lo que no se afirmó un smoke autenticado ni
un estado remoto.

## Criterios cubiertos

- Detalle de pedido consulta métodos, pagos y saldo por las rutas privadas de
  F5-B2b.
- El resumen muestra Pagado y Saldo con enteros monetarios formateados a dos
  decimales.
- El modal permite USD y VES según métodos activos; VES exige una tasa editable
  con hasta dos decimales, convierte a centavos USD con escala exacta, conserva
  el residuo VES y el snapshot mediante el contrato server-side.
- El registro usa `Idempotency-Key` estable durante reintentos del mismo payload,
  rota la clave cuando cambia la operación o termina correctamente, mantiene el
  modal abierto ante errores y muestra feedback de éxito sin exponer detalles internos.
- Estados de carga, error/reintento, vacío y ausencia de métodos tienen UI
  explícita y accesible.
- El selector de método es un listbox accesible: teclado, foco restaurado y
  `Escape` cierra únicamente la lista sin cerrar el modal.
- Escritorio usa columnas semánticas; móvil cambia a tarjetas etiquetadas y
  apila el layout sin tabla horizontal.
- Seis pruebas UI nuevas cubren el panel, el modal sin `<select>` nativo,
  reintentos idempotentes y navegación/foco del listbox.

## Próximo corte recomendado: F5-B2d

Diseñar y aprobar el endpoint privado de listado global de pagos, sustituir los
fixtures de `PaymentsPage`, conectar filtros/paginación y reutilizar el mismo
formateo y estados del detalle. Recibo/PDF, R2 y despliegue siguen separados.

## Estado de entrega

F5-B2c queda verificado en local y publicado en la rama de integración
`codex/f3a-clientes-core`. No se realizó deploy remoto ni se modificó la web
pública; staging y producción permanecen intactos.
