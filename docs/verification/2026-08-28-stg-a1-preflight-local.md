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

Gate remoto 4 — 2026-08-29: el commit `4da996e` se publicó en
`codex/f3a-clientes-core` y Wrangler desplegó `publiex-admin` en
`https://publiex-admin.publiex.workers.dev`, versión
`74d9b113-5b66-4d55-a26e-c4e270809a93`. El smoke anónimo confirmó que Access
responde 302 en `/`, `/api/health` y `/api/session`.

## Hechos comprobados

- Rama actual: `codex/f3a-clientes-core`.
- `HEAD` actual: `4da996e` (`chore: consolidate roadmap and staging migration`).
- El release candidate fue publicado en `codex/f3a-clientes-core`; el árbol
  local quedó limpio después del commit.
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
- Turso staging v2 existe como `publiex-admin-staging-v2`, en
  `aws-us-east-1`, grupo `default`; sus 26 migraciones coinciden con los
  SHA-256 locales y no hay filas de negocio.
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
- La base anterior `publiex-admin-staging` conserva sus datos y su drift como
  rollback; no se modificó.

## Lo que aún no está comprobado

- Implementación y pruebas de la validación de checksums del runner: completadas
  localmente el 2026-08-29.
- Creación y migración limpia de `publiex-admin-staging-v2` (completada; falta
  smoke con datos ficticios).
- Smoke autenticado del panel y smoke de `/catalog` en escritorio y móvil.
- Persistencia de imágenes y banners en R2; este preflight no crea buckets,
  bindings ni URLs públicas.
- Smoke autenticado del panel y smoke de `/catalog` en escritorio y móvil.

## Revalidación remota y despliegue — 2026-08-29

- La consulta de solo lectura en v2 devolvió `0001`–`0026`, cero pendientes y
  `PRAGMA foreign_key_check` sin filas.
- Wrangler subió Worker + Assets a `https://publiex-admin.publiex.workers.dev`
  con versión `74d9b113-5b66-4d55-a26e-c4e270809a93`.
- El smoke HTTP anónimo devolvió 302 de Access en `/`, `/api/health` y
  `/api/session`; aún falta verificar la sesión autenticada y `/catalog` en
  escritorio/móvil.

## Próximo paso para Luna `max`

Completar el smoke autenticado del panel y de `/catalog`, incluyendo responsive,
persistencia y errores; después cerrar STG-A1 y preparar F4-A2/R2. La base
anterior no se modifica ni elimina.

## Alcance y seguridad

Este documento no contiene secretos, tokens, datos de clientes ni credenciales.
Solo se hicieron consultas de lectura a Turso para comprobar la existencia de
la base, `schema_migrations` y las definiciones de `media_objects`/
`product_media`. No se realizaron cambios en Cloudflare, Turso, R2, Supabase,
la web pública ni producción.
