# T-005 — Implementar fundación Turso de staging

> Estado: completado 2026-08-15 (aprovisionamiento + migraciones + secretos +
> despliegue). Pendiente solo el smoke HTTP autenticado (F2-A).

## Estado (2026-08-15)

El corte está completo en su parte de código y de aprovisionamiento:

- `packages/api-contract`: `CONTROL_SETTINGS_ENDPOINT`, `ControlSettingsWriteRequest`,
  `ControlSettingsResponse` y los códigos de error `REVISION_CONFLICT` /
  `SERVICE_UNAVAILABLE`.
- `apps/api-worker/src/turso.ts`: interfaz `TursoExecutor`, `SettingsRepository`
  con revisión optimista y auditoría, y errores `RevisionConflictError` /
  `TursoUnavailableError`.
- `apps/api-worker/src/migrate.ts`: `applyMigrations` idempotente + `checksum`
  SHA-256.
- `apps/api-worker/src/index.ts`: rutas `GET/PUT /api/v1/control/settings`
  protegidas por Access, fail-closed a 503 cuando no hay ejecutor configurado.
- `apps/api-worker/src/turso-executor.ts`: adaptador real contra
  `@tursodatabase/serverless`, ya conectado en el `default export` desde los
  secretos `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN`.
- Tests con `node:sqlite` en `turso.test.ts` y `index.test.ts`.
- Base Turso `publiex-admin-staging` creada en el grupo `default` de `alegark`.
- Migraciones `0001..0005` aplicadas; tablas y smoke de runtime verificados.
- Secretos `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN` fijados y Worker desplegado.

## Objetivo

Crear la primera operación autorizada UI → Worker → Turso en staging, con una
migración mínima versionada, acceso exclusivamente server-side y pruebas que
cierren la Fase 2 sin tocar Supabase ni la web pública.

## Contexto requerido

- `AGENTS.md` y `ROADMAP.md`, Fase 2 y Secuencia inmediata F2-B.
- `SPECS.md`: arquitectura online, seguridad, dinero, Turso y concurrencia.
- `docs/spikes/online-platform-architecture.md`: contrato, esquema e índices.
- `docs/verification/2026-08-15-qa-walkthrough.md`: diferencia entre prototipo
  visual y función operativa.
- `packages/api-contract`, `packages/domain` y `apps/api-worker`.
- Migraciones mínimas ya versionadas en
  `apps/api-worker/turso/migrations/0001..0005` (sin ejecutar).

## Cambio exacto propuesto

1. Aprobar nombre/entorno de la base Turso staging, binding, variables,
   coste/límites, migración mínima y rollback.
2. Aprovisionar únicamente Turso staging después de la aprobación.
3. Mantener URL/token solo en secretos del Worker; nunca usar `VITE_*` ni
   importar el cliente Turso en `admin-ui`.
4. Ejecutar las migraciones ya versionadas en
   `apps/api-worker/turso/migrations/0001..0005` con un token de migración fuera
   del runtime.
5. Conectar una interacción mínima de UI solo para el smoke; no convertir aún
   fixtures de clientes/productos en persistencia parcial.

## Acceptance criteria

- [x] Existe aprobación específica de recurso, esquema y despliegue aplicable.
- [x] El navegador no recibe URL/token de Turso ni consulta la base directamente.
- [x] Migrar una base vacía es repetible y registrar versión es idempotente.
- [x] La ruta privada exige sesión Access válida.
- [x] La escritura/lectura usa validación, idempotencia y auditoría mínima.
- [x] Fallo de Turso produce un error accionable sin afirmar que se guardó.
- [ ] `pnpm.cmd check` pasa y el scan del bundle no encuentra secretos
  (bloqueado por `spawn EPERM` del sandbox; verificado por partes).
- [ ] Smoke autorizado UI → Worker → Turso queda documentado.
- [x] Supabase, web pública, R2 y producción permanecen intactos.

## Verification

- Tests unitarios del repositorio y errores.
- Tests Worker: sin sesión, sesión válida, reintento idempotente y fallo Turso.
- Migración sobre base vacía y segunda ejecución sin cambios destructivos.
- `pnpm.cmd check`.
- Smoke de staging con datos ficticios y consulta de control.

## Rollback

Desvincular el binding/secreto del Worker y volver a la versión previa. La base
staging se conserva aislada para inspección o se elimina solo con aprobación
destructiva específica. No hay rollback sobre Supabase porque no se toca.

## Fuera de alcance

- R2, imágenes, Base64 o migración masiva.
- CRUD de clientes/productos, documentos, campañas o informes.
- Producción empresarial, DNS o integración Git.
- Cambios en Supabase o en `CatalogoPubliex`.
- Decidir un esquema diferente al aprobado sin volver a consultar.

## TODO/DECISION

- Nombre de la base de staging. El spike propone `publiex-admin-staging`, pero el
  Worker desplegado se llama `publiex-admin`. Confirmar el nombre definitivo de la
  base y del binding. Se usó `publiex-admin-staging` (como el spike); el Worker
  mantiene `publiex-admin` y se conecta vía secretos, sin conflicto.
