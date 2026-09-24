# GC-A1 + GC-A2 mínimo + GC-A3: verificación local

Fecha de verificación: 2026-09-15 (America/Caracas)

## Alcance

Se verificó localmente la rama `codex/gc-contacts-sync` con datos sintéticos y
fetch inyectable. Este checkpoint cubre el contrato allowlisted, la migración
aditiva `0044_google_contacts`, autorización owner-only, OAuth/cifrado,
proveedor People API, réplica/propuestas/confirmación, el panel mínimo de
Clientes y la integración del coordinador en el cron existente. La guarda
durable usa `next_eligible_at` y lease; los logs del job son allowlisted. No se crearon proyectos OAuth, secretos, archivos `.env` o
`.dev.vars`, datos reales, migraciones remotas, despliegues ni cambios en
staging/producción.

La frontera Auth0 continúa fail-closed: el flujo Auth0 vigente no expone al
Worker el permiso interno `customers.contacts.manage`. Solo el modo Access con
directorio interno owner-only puede operar estas rutas hasta una decisión
posterior que defina esa frontera.

## Verificaciones focales

- `tsc --noEmit -p packages/api-contract/tsconfig.json`: pasó.
- `tsc --noEmit -p apps/api-worker/tsconfig.json`: pasó.
- `tsc --noEmit -p apps/admin-ui/tsconfig.json`: pasó.
- Contrato, OAuth y proveedor People API: pasaron los casos de validación,
  state, scopes, `invalid_grant`, cifrado AES-GCM, respuesta sobredimensionada,
  paginación, grupos y errores HTTP.
- Repositorio/sync: pasaron staging sin escritura de Clientes, promoción de
  cursor al final, reintento de `EXPIRED_SYNC_TOKEN` y confirmación sintética.
- API cliente/UI: 5 pruebas focales pasaron; la selección de WhatsApp inicia en
  `false`, la confirmación requiere selección y el panel no se muestra ante
  401/403.

## Verificación posterior de GC-A3 y correcciones de revisión

- Proveedor/sync/repositorio/UI de Google Contacts: pasaron los tests focales
  de filtro de grupo con tombstone, cambio de `resourceName` conservando el
  vínculo, lease/elegibilidad, identidad de empresa, link-only y estado de la
  bandeja.
- `tsc --noEmit -p apps/api-worker/tsconfig.json`: pasó.
- `tsc --noEmit -p apps/admin-ui/tsconfig.json`: pasó.
- Suite focal posterior: pasó con datos sintéticos y fetch inyectable.
- `git diff --check`: pasó.

## Gate integrado

`pnpm check` terminó con exit 0 sobre el diff final, después de las
correcciones de scheduler, tombstones, vínculos, identidad, métricas y CSS
responsive:

- estructura: 21 rutas requeridas;
- contratos: 19 archivos / 84 tests;
- dominio: 1 archivo / 10 tests;
- UI: 4 archivos / 24 tests;
- admin-ui: 81 archivos / 407 tests;
- Worker: 50 archivos / 402 tests;
- inventarios: 8 tests;
- build de Vite y `wrangler deploy --dry-run` pasaron;
- `scan:bundle`: 3 archivos sin marcadores de secretos.

Las pruebas de admin-ui imprimen además el `ECONNREFUSED` esperado de probes
que comprueban un servicio local ausente en `localhost:3000`; la suite absorbe
ese escenario y terminó correctamente.

## Revisión visual responsive

Se abrió un preview local con datos sintéticos y fetch simulado (sin OAuth,
Turso, Google ni datos reales) en 1280×720 y 393×852. En ambas dimensiones la
superficie no presentó overflow horizontal ni errores de consola. En móvil las
propuestas pasan a tarjetas, los controles mantienen 44 px y las seis
categorías se desplazan horizontalmente sin solaparse. Se verificó la selección
explícita de una propuesta y la presencia del estado de conexión, el alcance
readonly y el intervalo de doce horas en Ajustes.

## Pendiente del plan

Queda fuera de este corte la conexión con un proyecto OAuth real, la prueba con
la cuenta/contacto ficticio en Google, la aplicación de la migración en Turso y
los gates de staging y producción. También queda pendiente decidir la frontera
Auth0 para exponer el permiso interno; mientras tanto esas sesiones fallan
cerrado. Este checkpoint no implica migración remota, despliegue ni cambios en
staging/producción.
