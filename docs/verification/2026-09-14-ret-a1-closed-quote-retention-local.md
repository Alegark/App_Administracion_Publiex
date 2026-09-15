# RET-A1 — Retención de cotizaciones cerradas (verificación local)

Fecha: 2026-09-14
Rama: `codex/ret-a1-closed-quote-retention`
Entorno: SQLite en memoria, fixtures sintéticos y Worker/UI locales

## Implementación verificada

- `0041_quote_retention.sql` añade la fase técnica `active`/`pending_purge`,
  la política owner-only, el ledger permanente y el agregado mensual.
- El Worker expone `GET`/`PUT /api/v1/control/quote-retention`, valida una
  allowlist exacta y exige revisión optimista. El scheduled handler usa el cron
  existente y ejecuta la marca/purga como máximo una vez por día UTC.
- La marca usa meses calendario desde `closed_at` y abre siete días de gracia.
  La purga revalida `closed`, ausencia de orden, conserva el número histórico,
  deja tombstones de `document_files`, registra un agregado mensual y procesa
  como máximo 50 filas por ejecución. Los actores con formato de correo se
  omiten del ledger permanente.
- `QuoteRepository.close` y `reopen` limpian la fase técnica para que una
  reapertura quite una candidatura pendiente. La purga elimina explícitamente
  items, eventos y guards COT-A3 dentro de la misma transacción, además de
  conservar las cascadas como defensa de integridad.
- Settings muestra el periodo, el conteo de candidatas y la próxima ejecución,
  con advertencia explícita de irreversibilidad y gracia de siete días. La
  cuadrícula existente cae a una columna en viewport estrecho.

## Gates locales

Comando focal ejecutado con Vitest serializado por la limitación EPERM del
runner Windows:

```text
vitest run packages/api-contract/src/quote-retention-validators.test.ts \
  apps/api-worker/src/quote-retention-repository.test.ts \
  apps/api-worker/src/document-reconciliation-schedule.test.ts \
  apps/api-worker/src/index.test.ts \
  apps/admin-ui/src/features/settings/SettingsPage.test.tsx \
  apps/admin-ui/src/features/settings/settings-api.test.ts \
  --pool=threads --no-file-parallelism --maxWorkers=1
```

Resultado: **6 archivos, 123 pruebas PASS**. Las pruebas cubren opciones y
allowlists, permisos Access/RBAC, revisión de settings, meses calendario y
fin de mes, gracia exacta, exclusiones de estado/orden, reapertura mediante el
repositorio comercial, lote 50, ledger/números/agregado, tombstones,
cascadas, flag `Nunca`, guarda diaria y reintentos.

TypeScript directo por paquete: contrato, Worker y UI **PASS**. ESLint focal,
Prettier focal y `git diff --check` **PASS**. El `pnpm check` completo también
pasó: estructura, lint, formato, cinco typechecks, 885 pruebas, inventario,
build/Vite, Wrangler dry-run y escaneo del bundle. La revisión visual de
navegador y el deploy/migración de staging requieren evidencia separada y no se
infieren de esta nota local.
