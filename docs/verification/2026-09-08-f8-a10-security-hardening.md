# Verificación — F8-A10: hardening de CI y dependencias

- Fecha: 2026-09-08
- Alcance: cambios locales en el repositorio administrativo y en la baseline
  pública `codex/f8-a10-public-hardening`; no hubo despliegues ni escrituras en
  Cloudflare, Turso, R2, Access, Supabase o Vercel.

## Cambios

- Los tres actions del CI administrativo quedaron fijados por SHA y el
  workflow declara `permissions: contents: read`.
- La baseline pública incorporó un workflow equivalente, con el mismo límite
  de permisos, `pnpm check` y auditoría de dependencias de producción.
- El lockfile público fuerza versiones corregidas de dependencias transitorias
  de build: `nanoid` 3.3.18, `browserslist` 4.28.9, `postcss` 8.5.23 y
  `esbuild` 0.28.1.

## Verificación

- Administrativo: `pnpm check` aprobado, incluyendo estructura, lint, formato,
  typecheck, 792 pruebas/comprobaciones, build, Wrangler dry-run y escaneo del
  bundle. `pnpm audit --audit-level=high` no reporta vulnerabilidades.
- Pública: `pnpm check` aprobado (boundary de 30 módulos, 21 pruebas, build
  Vite, Wrangler dry-run); `pnpm audit --audit-level=high` y
  `pnpm audit --prod --audit-level=high` no reportan vulnerabilidades.
- `git diff --check` aprobado en ambos checkouts.

## Fuera de alcance y gates pendientes

Este corte no configura rate limiting, HSTS, cookies administradas por Access,
alertas, rotación de secretos ni permisos remotos de Turso/R2. Esas acciones
requieren verificación de cuenta, cambios externos y rollback separado. El plan
de usuarios internos/RBAC queda documentado por Sol y requiere una decisión de
alcance antes de tocar `SPECS.md`, esquema o Worker.

## Rollback

Revertir los commits de este corte restaura el workflow anterior y el lockfile
previo. No hay migraciones, datos ni recursos remotos que restaurar.
