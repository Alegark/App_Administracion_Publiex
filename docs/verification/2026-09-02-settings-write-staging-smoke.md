# SET-A2/A3/A4 — Smoke autenticado de escritura de Configuración en staging

Fecha de ejecución: 2026-09-01 (hora local; los eventos de Cloudflare quedaron
registrados el 2026-09-02 UTC)

Worker: `publiex-admin`

URL: <https://publiex-admin.publiex.workers.dev/settings>

Sesión: Cloudflare Access autenticada

Commit desplegado: `2b0751e` (`fix(settings): serialize Turso writes`)

Versión Wrangler: `4b0b7adc-e4b7-43e4-84b2-c3cc950ee873`

## Diagnóstico previo

La pantalla cargaba todas las secciones autenticadas, pero un guardado sin
cambios mostraba `El servicio de configuración no está disponible en este
momento.`. El tail acotado de Workers Logs observó únicamente método, ruta y
estado, sin cuerpos, credenciales ni PII:

- `PUT /api/v1/control/company`: `200`.
- `PUT /api/v1/control/reminders`, `/api/v1/control/exports`,
  `/api/v1/control/payment-methods` y `/api/v1/control/documents`: `503`.
- `PUT /api/v1/control/settings`: `500`.

La UI iniciaba las seis mutaciones a la vez. El driver de Turso documenta que
`transactionAsync()` usa un stream dedicado por transacción y que las
transacciones concurrentes pueden competir; el patrón observado era, por
tanto, contención de escrituras SQLite/Turso y no un fallo de Access, contrato
o migraciones.

## Cambio aplicado

- `settleSequentially` ejecuta las seis escrituras en orden, conserva el
  comportamiento de guardado parcial y evita competir por el stream de Turso.
- La ruta legacy `PUT /api/v1/control/settings` traduce también errores de
  transacción no tipados a la respuesta uniforme `503 SERVICE_UNAVAILABLE`, en
  lugar de propagar un `500` sin contrato.
- Las lecturas de Configuración continúan en paralelo; no se cambió la
  arquitectura de persistencia ni se añadió una migración.

## Smoke remoto

Se usó únicamente una carpeta sintética (`codex-settings-smoke-20260902`) en la
preferencia de exportes:

1. Guardar en Configuración terminó correctamente.
2. Tras recargar `/settings`, la carpeta sintética siguió presente, demostrando
   persistencia remota.
3. Se limpió la preferencia, se guardó de nuevo y una segunda recarga confirmó
   el valor predeterminado vacío.

El tail acotado cubrió las dos operaciones completas. Las seis rutas devolvieron
`200` en cada operación (12 solicitudes `PUT` en total): `company`,
`documents`, `settings`, `reminders`, `payment-methods` y `exports`.

También se verificó el viewport móvil de 393 px: `innerWidth=394`,
`bodyWidth=378`, `documentWidth=378`, sin overflow horizontal. Los logs del
navegador quedaron en `[]` para `error` y `warn`.

## Verificación automatizada

`pnpm check` terminó con código 0 después del cambio:

- 64 pruebas de `api-contract`.
- 10 de `domain`.
- 19 de `ui`.
- 324 de `admin-ui`.
- 271 de `api-worker`.
- 1 de inventario de exportes.
- typecheck, lint, formato, build, dry-run de Wrangler y escaneo del bundle
  correctos.

El build produjo 35 assets. Wrangler mostró únicamente el warning histórico de
chunk JavaScript mayor de 500 KiB y el aviso de entorno read-only al escribir
su log local; el dry-run terminó correctamente.

## Alcance, datos y rollback

No se aplicaron migraciones, no se tocó producción, Supabase, R2 ni datos reales
de clientes o pagos. La preferencia sintética quedó restaurada y no se guardan
PDFs: esa política se mantiene separada y bajo demanda.

El rollback inmediato del Worker es la versión anterior
`1b7b1b0c-3797-4f82-b24a-039d7d33e9e2`; el cambio de código puede revertirse con
el commit `2b0751e` si fuera necesario.
