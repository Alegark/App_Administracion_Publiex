# Verificación local — fundación de autenticación interna

- Fecha: 2026-09-08
- Corte: `codex/auth-rbac-foundation`
- Alcance: migración aditiva, resolución `sub` → roles/permisos, bootstrap y
  compatibilidad del Worker; no incluye migración remota ni deploy.

## Evidencia

- `internal-auth.test.ts`: 2 pruebas, bootstrap idempotente, resolución por
  `access_sub`, usuario desconocido, usuario deshabilitado y caída de Turso.
- `index.test.ts`: 75 pruebas, incluyendo el modo `INTERNAL_AUTH_ENABLED=true`
  y el bloqueo `403` de un `sub` no registrado.
- `tsc --noEmit` pasó para `apps/api-worker`, `packages/api-contract` y
  `apps/admin-ui`.
- ESLint pasó sobre los archivos modificados.
- El gate integrado `pnpm check` pasó fuera del sandbox: estructura, lint,
  formato, typecheck, suites de los cinco paquetes, inventario, build de UI,
  Wrangler dry-run y escaneo del bundle.

## Límites

- `INTERNAL_AUTH_ENABLED` no se activa en `wrangler.jsonc` todavía.
- No se ejecutó `0032` contra Turso staging/producción.
- No se creó ningún usuario remoto ni se desplegó el Worker.
