# T-002 — Implementar fundaciones operativas locales (cancelada)

> **No ejecutar.** Esta tarea pertenecía a la arquitectura SQLite/Tauri anterior
> y fue reemplazada por ADR-0002. El próximo corte es únicamente el spike
> documental Cloudflare + Turso + R2 + seguridad definido en `ROADMAP.md`.

## Objetivo

Implementar el primer corte vertical local: dinero exacto, empresa/configuración,
secuencias, auditoría y clientes, atravesando core -> SQLite -> API -> UI.

## Contexto requerido

- `SPECS.md`: §§7–9, 17, 32–34, 41–42.
- `docs/STYLE.md`: §§16, 29–31, 39–49.
- `docs/architecture/operational-data-contracts.md`: §§1–4, 8, 11, 14–16.
- `docs/decisions/0001-operational-data-contracts.md`.
- `crates/publiex-db/migrations/0001_catalog.sql` como patrón de portabilidad.

## Acceptance criteria

- [ ] Dinero USD/VES/USDT usa enteros y las reglas de escala/redondeo aprobadas.
- [ ] Migración nueva crea settings, secuencias, audit log, customers y notes.
- [ ] Crear/editar/archivar/buscar cliente atraviesa core, DB y API.
- [ ] Escrituras usan idempotencia y `expected_revision` donde corresponda.
- [ ] Reinicio conserva datos; ningún dato se sincroniza a Turso.
- [ ] UI deja de identificar clientes por nombre.

## Verification

- [ ] Tests unitarios de dinero, normalización y revisión optimista.
- [ ] Tests de migración vacía/anterior, FK e integrity check.
- [ ] Tests API de crear, reintentar, editar con conflicto y archivar.
- [ ] `cargo test --workspace`.
- [ ] `pnpm check`.
- [ ] Prueba desktop y móvil de crear/buscar/editar cliente.

## Dependencias

- Aprobación explícita del dueño para crear la segunda migración y contratos de
  código. Este documento por sí solo no autoriza implementarla.

## Archivos probables

- `crates/publiex-core/src/`
- `crates/publiex-db/migrations/`
- `crates/publiex-db/src/`
- `crates/publiex-server/src/`
- `packages/api-contract/src/`
- `apps/admin-ui/src/features/customers/`

## Fuera de alcance

- Cotizaciones, pedidos, pagos, marketing, LAN, Turso Cloud, Drive y email.
- Cambiar Supabase o la web.
- Reinterpretar dinero, snapshots, secuencias o archivo histórico.
