# T-004 — Cerrar smoke autenticado de staging

> Estado: pendiente de aprobación específica para desplegar el bundle local
> actualizado. No autoriza Turso, R2, datos, producción, commit ni push.

## Objetivo

Demostrar y documentar que el administrativo protegido por Cloudflare Access
OTP carga el bundle actual y que una sesión autorizada atraviesa el shell, el
Worker y las rutas privadas sin exponer identidad ni secretos en la UI.

## Contexto requerido

- `AGENTS.md`.
- `ROADMAP.md`: Estado comprobado y Secuencia inmediata, paso F2-A.
- `docs/tasks/T-003-implement-access-auth-session.md`.
- `docs/verification/2026-08-14-cloudflare-staging-provisioning.md`.
- `apps/api-worker/src/access-auth.ts`, `apps/api-worker/src/index.ts` y
  `apps/admin-ui/src/app/App.tsx`.

## Cambio exacto sujeto a aprobación

1. Confirmar que `pnpm.cmd check` pasa sin cambios ajenos.
2. Desplegar el bundle local actual de `publiex-admin` mediante Wrangler.
3. Autenticarse con OTP usando la identidad ya autorizada.
4. Verificar desde la sesión autenticada:
   - la SPA responde y muestra `Sesión activa`;
   - `GET /api/v1/session` responde identidad normalizada;
   - `GET /api/v1/control` responde `authorized: true`;
   - una sesión ausente/inválida no obtiene acceso útil.
5. Actualizar el documento de verificación sin copiar JWT, cookies, OTP ni PII
   innecesaria.

## Acceptance criteria

- [ ] El despliegue fue aprobado de forma específica.
- [ ] Access solicita OTP y solo admite la allowlist configurada.
- [ ] El shell muestra el estado de sesión proveniente del Worker.
- [ ] `/session` y `/control` pasan el smoke autenticado.
- [ ] El bundle y los logs no exponen tokens, cookies ni credenciales.
- [ ] Desktop y móvil 393x852 cargan sin error ni overflow horizontal.
- [ ] La evidencia incluye fecha, versión/despliegue y resultado, no secretos.

## Verification

- `pnpm.cmd check`.
- Smoke autenticado en `https://publiex-admin.publiex.workers.dev`.
- Consola del navegador sin errores de aplicación.
- Inspección de red limitada a estado HTTP y forma de respuesta sanitizada.

## Rollback

Volver a desplegar la versión anterior del Worker. No eliminar Access, la
allowlist ni la organización Zero Trust como parte del rollback rutinario.

## Fuera de alcance

- Crear Turso o R2.
- Cambiar la política/allowlist de Access.
- Modificar Supabase, la web pública, DNS o producción.
- Implementar CRUD o migrar datos.
- Commit o push.

