# Verificación — F2-B fundación Turso de staging (aprovisionada y desplegada)

> Evidencia fechada. Su pendiente de F2-A fue superado por
> `2026-08-15-f2a-auth-smoke-close.md` el 2026-08-16. Consultar `ROADMAP.md` para
> el estado vigente; esta nota no define la siguiente tarea.

- Fecha: 2026-08-15 (local America/Caracas)
- Alcance: código local completo, base Turso staging creada, migraciones aplicadas,
  secretos fijados en el Worker y despliegue realizado.

## Qué se implementó

- `packages/api-contract`: endpoint `CONTROL_SETTINGS_ENDPOINT`, tipos de
  escritura/respuesta y códigos de error `REVISION_CONFLICT` y
  `SERVICE_UNAVAILABLE`.
- `apps/api-worker/src/turso.ts`: `TursoExecutor`, `SettingsRepository` (revisión
  optimista + auditoría), `RevisionConflictError`, `TursoUnavailableError` y
  reloj por defecto con `crypto.randomUUID`.
- `apps/api-worker/src/migrate.ts`: `applyMigrations` idempotente y `checksum`
  SHA-256.
- `apps/api-worker/src/index.ts`: `GET/PUT /api/v1/control/settings` protegidas
  por Access y fail-closed a 503 sin ejecutor.
- `apps/api-worker/src/turso-executor.ts`: adaptador real contra
  `@tursodatabase/serverless` (usa `all()`/`run()`), conectado en el
  `default export` desde `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN`.
- Migraciones versionadas `apps/api-worker/turso/migrations/0001..0005`.
- Tests con `node:sqlite` en `turso.test.ts` e `index.test.ts`.
- Dependencia `@tursodatabase/serverless@^1.4.0` instalada en `apps/api-worker`.

## Verificado

- `verify:structure`, `lint`, `format:check` y `typecheck` (5 paquetes) pasan.
- Verificación en Node con `node:sqlite` (type stripping): las 5 migraciones se
  aplican una vez y se omiten al repetir (incluido el índice `idx_audit_log_entity`);
  escritura/lectura de configuración, incremento de revisión, auditoría y
  conflicto de revisión se comportan como se espera.
- Migraciones reales aplicadas a la base Turso de staging (`applied: 0001..0005`).
- Tablas presentes: `app_settings`, `audit_log`, `idempotency_keys`, `schema_migrations`.
- Smoke de escritura/lectura con el token de runtime contra Turso real:
  `SettingsRepository.put/get` funcionan y la limpieza posterior es correcta.

## No verificado en este sandbox

`pnpm build` y `pnpm test` no pueden ejecutarse porque `esbuild` y `vitest`
necesitan lanzar procesos hijos y el sandbox devuelve `spawn EPERM`. Es una
limitación del entorno, no del código: el typecheck y la ejecución directa de la
lógica pasan. El `pnpm check` completo debe repetirse en el entorno normal de
desarrollo sin esa restricción.

## Recursos aprovisionados (staging, cuenta personal)

| Recurso | Valor |
|---|---|
| Organización Turso | `alegark` (personal) |
| Grupo | `default` · `aws-us-east-1` · uuid `c0736fac-9fa0-4d5f-a90b-26edcb46e889` |
| Base | `publiex-admin-staging` · `publiex-admin-staging-alegark.aws-us-east-1.turso.io` |
| Token runtime | `full-access` (`a: rw`), expira 2027-08-15 |
| Token migración | `full-access` (`a: rw`), expira 2027-08-15 |
| Secretos Worker | `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` (junto a `ACCESS_*`) |
| Despliegue Worker | versión `1098aee8-5ced-4c4c-8aad-54049b79ea7f` |

El token de API de Turso proporcionado por el dueño se usó únicamente en memoria
para crear el grupo, la base y los dos tokens; no se guardó en el repo ni como
secreto del Worker. Los secretos del Worker contienen el token de runtime, no el
token de API de la plataforma.

## Pendiente (solo lectura / smoke autenticado)

El hostname completo sigue detrás de Cloudflare Access OTP, por lo que la ruta
`/api/v1/control/settings` solo puede probarse con una sesión autenticada. El
smoke HTTP autorizado UI → Worker → Turso queda pendiente de que el dueño
complete el OTP y documente `/session` y `/control` (mismo pendiente de F2-A).

Supabase, la web pública, R2 y producción permanecen intactos.
