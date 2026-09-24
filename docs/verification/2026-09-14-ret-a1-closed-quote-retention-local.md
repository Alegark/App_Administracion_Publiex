# RET-A1 — Retención de cotizaciones cerradas (verificación local)

Fecha: 2026-09-14
Rama: `codex/ret-a1-grace-config`
Base: `main` limpio en `db9d3891336dee4a4d16af11ed41b8001f3ee105`
Entorno: SQLite en memoria, fixtures sintéticos y Worker/UI locales

## Corrección verificada

- `0041_quote_retention.sql` queda intacta. La migración aditiva
  `0042_quote_retention_grace.sql` (SHA-256
  `5d683e04b90c90c77a8a378bf5fd7bf224de11f6c3c9964ccef7b8031c8b4c7d`) añade
  `quotes.retention_purge_at`, añade la gracia owner-only y fija para pendientes
  históricos la fecha que correspondía a la gracia original de siete días.
  Una replay aislada de SQLite confirmó el backfill `2026-09-01T12:00:00.000Z`
  → `2026-09-08T12:00:00.000Z` y el default `grace_days = 30`.
- El contrato ofrece retención de `1`, `3`, `6`, `12`, `24` meses o `Nunca`, y
  gracia independiente de `7`, `15`, `30` o `60` días, con defaults de `12`
  meses y `30` días. El `PUT` exige ambos valores y revisión; la respuesta
  incluye `next_purge_at`.
- La marca se realiza solo cuando vence el plazo UTC desde `closed_at` y
  persiste `retention_purge_at` sumando la gracia vigente. La purga compara esa
  fecha persistida, conserva el número histórico y no recalcula la fecha si la
  política cambia después. La reapertura limpia la fecha y la exclusión de
  órdenes/estados permanece intacta.
- Settings muestra los dos plazos, el conteo, la próxima ejecución y la fecha
  efectiva más próxima. La nota explica que cambiar la gracia solo afecta
  nuevas marcas; la cuadrícula existente cae a una columna en viewport estrecho.

## Gates focales

Vitest serializado con un worker por la limitación EPERM del runner Windows:

```text
vitest run src/quote-retention-validators.test.ts
vitest run src/quote-retention-repository.test.ts src/document-reconciliation-schedule.test.ts src/index.test.ts
vitest run src/features/settings/SettingsPage.test.tsx src/features/settings/settings-api.test.ts
--pool=threads --no-file-parallelism --maxWorkers=1
```

Resultado: **6 archivos, 125 pruebas PASS**: contrato (4), Worker (97) y UI
(24). Cubren las cuatro opciones de gracia, allowlists, defaults, permisos
owner-only, revisión, calendario UTC y fin de mes, exclusiones de estado/orden,
fecha efectiva persistida, cambio posterior de gracia, reapertura, gracia
exacta, lote 50, ledger/números/agregado, tombstones, cascadas, `Nunca`,
guarda diaria y reintentos.

TypeScript por paquete contrato/Worker/UI, formato, lint, estructura, inventario,
build/Vite, Wrangler dry-run y escaneo del bundle pasan. `pnpm check` completo
cerró con 879 pruebas PASS (81 contrato, 10 dominio, 24 UI, 393 admin y 371
Worker); Vite dejó únicamente el aviso conocido de chunk mayor de 500 kB. La
revisión visual mediante navegador y los gates de staging (preflight 0001–0041,
migración 0042, deploy apagado/encendido y smokes ficticios) quedaron registrados
en `docs/verification/2026-09-14-ret-a1-closed-quote-retention-staging.md`.
