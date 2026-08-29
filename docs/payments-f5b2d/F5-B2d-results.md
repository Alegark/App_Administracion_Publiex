# F5-B2d — Resultados y handoff

Fecha: 2026-08-26

## Objetivo del corte

Cerrar el listado global privado de Pagos: contrato de consulta, ruta Worker,
cliente API, filtros, paginación y estados de UI. El corte sustituye los
fixtures de `PaymentsPage` sin modificar la web pública, staging, Turso remoto,
R2, secretos, recibos/PDF ni infraestructura.

## Verificación local

Comandos ejecutados:

- `pnpm.cmd verify:structure` — OK, 21 rutas requeridas.
- `pnpm.cmd lint` — OK, 0 errores; queda únicamente el warning preexistente
  `react-refresh/only-export-components` en
  `apps/admin-ui/src/features/customers/CustomerDetailPage.tsx`.
- `pnpm.cmd format:check` — OK.
- `pnpm.cmd typecheck` — OK en los cinco paquetes.
- Prueba focal de `PaymentsPage` — OK: 3/3 pruebas.
- `pnpm.cmd test` — OK: 23 pruebas de `api-contract`, 10 de `domain`, 17 de
  `ui`, 192 de `admin-ui` y 139 de `api-worker` (381 en total).
- `pnpm.cmd build` — OK: TypeScript, Vite y `wrangler deploy --dry-run`; 34
  archivos de assets, 311.52 KiB de upload total (48.42 KiB gzip), sin
  despliegue remoto.
- `pnpm.cmd scan:bundle` — OK, 3 archivos sin marcadores de secretos.

El pipeline requirió ejecución elevada únicamente por el bloqueo local de
Windows `spawn EPERM` al iniciar esbuild. No se modificó ningún servicio
externo ni se usaron credenciales en el navegador.

## Revisión local de UI

- La pantalla de Pagos se abrió mediante navegación local en
  `http://127.0.0.1:5173/`.
- La vista expone tabs de moneda, método, rango de fechas, acciones Aplicar y
  Limpiar, alerta de error/reintento y navegación semántica.
- En el viewport disponible de 1280×720, `scrollWidth` coincidió con el ancho
  interno (1280 px), sin overflow horizontal; el panel de filtros midió 984 px.
- La implementación incluye breakpoints explícitos para tarjetas etiquetadas y
  controles apilados en 1100, 800 y 420 px. El runtime de navegador usado en
  esta verificación no expuso cambio programático a 393 px, por lo que no se
  afirma un smoke autenticado móvil.

## Criterios cubiertos

- `GET /api/v1/payments` privado con allowlist estricta de filtros,
  validación de fechas, moneda, método, límite y offset.
- Respuesta paginada con `payments`, `total`, `limit`, `offset` y `request_id`.
- Consulta server-side por moneda, método y rango inclusivo de fechas, con
  orden estable por recepción descendente e identificador descendente.
- Cliente API tipado que valida la forma de la respuesta antes de entregarla a
  React; no accede directamente a Turso desde el navegador.
- `PaymentsPage` sin datos de fixture: carga real, error/reintento, vacío,
  filtros, paginación, métodos activos y etiquetas `data-label` para móvil.
- Corrección de prioridad de estados: un error con `page === null` muestra la
  alerta y no queda atrapado en “Cargando pagos…”.
- Se retiraron `payments-data.ts` y el `RegisterPaymentModal.tsx` antiguo, ya
  sin referencias después de conectar el flujo real.

## Fuera de alcance y rollback

- No se implementan recibos/PDF, selección de imágenes, R2, correo/WhatsApp,
  migraciones remotas, despliegue, Access, secretos ni cambios en la web
  pública.
- El rollback local consiste en revertir los archivos del diff de F5-B2d y
  restaurar los dos archivos de fixture eliminados desde Git; no hubo cambios
  de datos remotos.

## Estado de entrega

F5-B2d queda verificado en local y listo para revisión/integración. No hay
commit, push ni deploy en este corte. El siguiente agente debe tomar el
contrato y las pruebas cerradas, no reintroducir fixtures ni crear otra ruta de
listado.
