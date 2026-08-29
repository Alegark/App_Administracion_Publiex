# STG-A1 — Preflight local para staging

Fecha: 2026-08-29  
Entorno: repositorio local + consultas remotas de solo lectura  
Estado: preflight cerrado; estrategia blue/green elegida y STG-A1a local verificado

Revalidación del comando: `node --experimental-strip-types
apps/api-worker/scripts/migrate-staging.ts --target=publiex-admin-staging`
rechaza el destino anterior antes de leer credenciales o abrir una conexión.

Gate remoto 1 — 2026-08-29: `publiex-admin-staging-v2` fue creada en Turso
(`libsql`, `aws-us-east-1`, grupo `default`) y la consulta de tablas devolvió
un inventario vacío. `publiex-admin-staging` no fue modificada. El token se
usó únicamente desde el entorno local y no se registró en la evidencia.

Gate remoto 2 — 2026-08-29: `migrate-staging.ts --target=publiex-admin-staging-v2`
ejecutó el modo `plan` y devolvió `applied=[]` y las 26 versiones `0001`–`0026`
como `pending`; no se crearon tablas ni se aplicaron escrituras.

Gate remoto 3 — 2026-08-29: se ejecutó con `--apply`; una revalidación posterior
de solo lectura devolvió las 26 migraciones aplicadas, cero pendientes y
`PRAGMA foreign_key_check` sin filas. La base v2 permanece sin datos de negocio.

## Hechos comprobados

- Rama actual: `codex/f3a-clientes-core`.
- `HEAD` actual: `a5882aa`.
- El árbol contenía 230 archivos modificados o no versionados de cortes locales
  acumulados antes de crear la evidencia de STG-A1; con el manifiesto y la
  decisión de drift actuales son 232. Todavía no existe un release candidate
  aislado para publicar.
- Las migraciones versionadas `0001` a `0026` están presentes en
  `apps/api-worker/turso/migrations/`.
- La configuración de despliegue vigente está en
  `apps/api-worker/wrangler.jsonc`, con Worker `publiex-admin`, Static Assets
  desde `apps/admin-ui/dist`, binding `ASSETS` y SPA fallback. No hay un
  `wrangler.toml` activo.
- `apps/api-worker/.dev.vars.example` documenta únicamente nombres de variables
  para Access, `APP_ORIGIN` y Turso; no contiene valores de credenciales en esta
  evidencia.
- La verificación local más reciente (2026-08-29, posterior a la migración)
  pasó `pnpm.cmd check` con 612 pruebas,
  estructura, lint, formato, typecheck, build, Wrangler dry-run y escaneo del
  bundle. Lint conserva el warning preexistente de Fast Refresh y el build el
  warning informativo de chunk grande.
- Turso staging existe como `publiex-admin-staging`, en `aws-us-east-1`, con
  lecturas y escrituras habilitadas. Esta consulta no cambió su configuración.
- La tabla remota `schema_migrations` contiene `0001`–`0014`; `0001`–`0010` y
  `0012`–`0014` coinciden con los SHA-256 locales.
- `0011` no coincide: remoto
  `86cdfaacd250617221e0ddd9d4b6d3c63bb9d9a5ec7a05ae3874de3e293c7e20`, local
  `614a85a4dabef7bf694872f3e05c1d6c92c28c61343f0f236073a651677e2e1a`.
- La forma remota de `media_objects` usa estados `ready/deleted/error`,
  dimensiones anulables, `legacy_url` y el índice
  `idx_media_objects_status_created`. La forma local usa
  `ready/pending_delete/delete_failed`, dimensiones obligatorias y no incluye
  `legacy_url`.
- La forma remota de `product_media` usa clave primaria compuesta
  `(product_id, media_id)`, `created_at`/`updated_at` e índice
  `idx_product_media_order`; la local usa `media_id` como clave primaria,
  carece de esos timestamps y crea un índice parcial de portada.
- Los conteos remotos consultados fueron `media_objects=1`, `product_media=0` y
  `products=3`; no se leyeron filas de clientes ni contenido de archivos.
- El único `media_objects` remoto está en estado `ready`, pero tiene `width` y
  `height` nulos. Esto no satisface el contrato local de dimensiones positivas y
  debe resolverse mediante una transformación o una regla de compatibilidad
  aprobada, no con una corrección silenciosa.

## Lo que aún no está comprobado

- Implementación y pruebas de la validación de checksums del runner: completadas
  localmente el 2026-08-29 (plan de solo lectura, detección de drift y bloqueo
  antes de aplicar migraciones pendientes).
- Creación y migración limpia de `publiex-admin-staging-v2` (completada; falta
  smoke con datos ficticios).
- Commit/push de un release candidate y versión exacta del Worker desplegado.
- Smoke autenticado del panel y smoke de `/catalog` en escritorio y móvil.
- Persistencia de imágenes y banners en R2; este preflight no crea buckets,
  bindings ni URLs públicas.
- Cambio reversible de secretos del Worker.

## Revalidación remota de solo lectura — 2026-08-29

- Turso staging continúa registrando únicamente `0001`–`0014`; no hay cambios
  respecto al preflight anterior.
- El checksum remoto de `0011` continúa siendo
  `86cdfaacd250617221e0ddd9d4b6d3c63bb9d9a5ec7a05ae3874de3e293c7e20`, distinto
  del checksum local documentado arriba.
- Los conteos siguen en `media_objects=1`, `product_media=0` y `products=3`.
- La consulta de ramas no devolvió ramas hijas de `publiex-admin-staging`; no
  existe un clon remoto disponible para ensayar la reconciliación.
- No se realizaron escrituras, migraciones, cambios de configuración,
  despliegues ni operaciones sobre R2, Supabase o producción.

## Próximo paso para Luna `max`

STG-A1a quedó implementado únicamente en local: el runner compara checksums antes
de aplicar faltantes, rechazar drift sin ejecución parcial y ofrecer un comando
reproducible cuyo comportamiento predeterminado sea plan. Después del pipeline y
la revisión del mismo diff, solicitar autorización separada para crear y migrar
`publiex-admin-staging-v2`, cambiar secretos, hacer commit/push y desplegar. La
base actual no se modifica ni elimina.

## Alcance y seguridad

Este documento no contiene secretos, tokens, datos de clientes ni credenciales.
Solo se hicieron consultas de lectura a Turso para comprobar la existencia de
la base, `schema_migrations` y las definiciones de `media_objects`/
`product_media`. No se realizaron cambios en Cloudflare, Turso, R2, Supabase,
la web pública ni producción.
