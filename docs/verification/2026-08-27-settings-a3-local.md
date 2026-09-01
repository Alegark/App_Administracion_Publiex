# SET-A3 — Recordatorios y métodos de pago local

Fecha: 2026-08-27  
Entorno: local, rama de integración  
Alcance: contrato, migración, repositorios, API privada, cliente TypeScript y
UI responsive para recordatorios y administración de métodos/cuentas de pago.

## Entregado

- Se añadió la migración aditiva `0020_reminders_payment_method_settings.sql`.
  Crea el singleton `reminder_settings`, la tabla compañera
  `payment_method_settings` y `payment_method_accounts`. La tabla existente
  `payment_methods` conserva sus códigos y monedas históricas; no se altera el
  snapshot de pagos.
- Los umbrales de pedido hecho sin entregar, cotización abierta y cliente
  inactivo tienen límites SQL y de contrato. La preferencia de recordatorio de
  correo solo se guarda; este corte no envía correo ni WhatsApp.
- Los métodos permiten editar etiqueta, orden y activación, pero no cambiar la
  moneda histórica. Las cuentas guardan únicamente etiqueta, detalle visible,
  método, orden y activo; no aceptan tokens, contraseñas, claves ni secretos.
  Una cuenta persistida se desactiva, no se elimina del historial.
- `ReminderSettingsRepository` y `PaymentMethodSettingsRepository` validan en
  servidor, usan transacciones, revisión optimista y auditoría. Las rutas
  privadas `GET`/`PUT` son `/api/v1/control/reminders` y
  `/api/v1/control/payment-methods`, protegidas por Cloudflare Access y con
  errores uniformes de validación, conflicto, ausencia y disponibilidad.
- La vista de Configuración carga y guarda las cinco fuentes de la sección,
  muestra límites de umbral, switches, orden, moneda, cuentas y referencias.
  Los campos se apilan en móvil; el selector cerrado usa el mismo tratamiento
  visual del formulario y no se introduce scroll horizontal intencional.

## Fuera de alcance

- No se envían correos ni mensajes de WhatsApp desde los recordatorios.
- No se suben imágenes ni se modifican R2, Turso remoto, staging, producción,
  Supabase o la web pública.
- No se crean tablas de SQLite operativo, LAN, pairing, sync local ni almacenes
  de secretos en el navegador.

## Verificación automatizada

Comandos ejecutados el 2026-08-27:

```text
pnpm.cmd check
  verify:structure: Scaffold verified: 21 required paths present.
  lint: 0 errores; permanece el warning histórico de Fast Refresh en
    apps/admin-ui/src/features/customers/CustomerDetailPage.tsx:70.
  format:check: All matched files use Prettier code style!
  typecheck: 5 paquetes correctos.
  test: 5 paquetes, 41 archivos de admin-ui y 20 del Worker; 459 pruebas aprobadas.
  build: Vite y Wrangler dry-run correctos; 35 archivos de assets, 407.66 KiB
    total / 64.32 KiB gzip.
  scan:bundle: 3 archivos sin marcadores de secretos.
git diff --check
  sin errores.
```

Pruebas específicas de SET-A3:

```text
pnpm.cmd --filter @publiex/api-contract test -- src/payment-settings-validators.test.ts
  contrato incluido en la suite: 37 pruebas aprobadas.

pnpm.cmd --filter @publiex/api-worker test -- src/settings-a3.test.ts
  suite del Worker: 20 archivos / 168 pruebas aprobadas.

pnpm.cmd --filter @publiex/admin-ui test -- src/features/settings/settings-api.test.ts
  suite de admin-ui: 41 archivos / 226 pruebas aprobadas.

pnpm.cmd --filter @publiex/admin-ui test -- src/features/settings/SettingsPage.test.tsx
  suite de admin-ui: 41 archivos / 226 pruebas aprobadas.
```

Las pruebas del Worker aplican todas las migraciones en SQLite en memoria y
usan un JWT de Access sintético. No prueban una base Turso remota.

## Verificación de navegador local

- Se levantó el shell local en `http://127.0.0.1:5173/#configuracion` y se
  inspeccionó el DOM tras iniciar también el Worker local en el puerto `8787`.
- El shell mostró `Disponible` y el estado accionable `Sesión no validada`, sin
  overflow horizontal ni errores de runtime visibles. La sesión del navegador
  no estaba autenticada ante Access; por ello no se afirma un smoke autenticado
  de la vista de configuración. La cobertura visual del formulario y sus
  breakpoints queda respaldada por `SettingsPage.test.tsx`, `settings.css` y la
  verificación de build; el smoke autenticado queda pendiente para staging.

## Resultado y rollback

SET-A3 queda cerrado únicamente en local. Para revertirlo antes de aplicar la
migración en otro entorno, se deja de consumir los dos endpoints nuevos y se
retira `0020_reminders_payment_method_settings.sql` del conjunto de migraciones
pendientes; no se ejecutó commit, push ni deploy. Los datos externos y la web
pública permanecen intactos.
