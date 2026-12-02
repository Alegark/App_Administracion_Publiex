# T-003 — Autenticación/sesión V1 con Cloudflare Access

> Estado: Parte A implementada y verificada (2026-08-13); Parte B pendiente de
> aprobación y de recursos remotos. Este documento no autoriza crear recursos ni
> secretos en Cloudflare.
> Predecesor verificado: `docs/verification/2026-08-13-online-foundations.md`.
> Diseño de referencia: `docs/spikes/online-platform-architecture.md` §6–§7 y
> `docs/decisions/0002-online-cloudflare-turso-r2.md`.

## Objetivo

Implementar el primer corte de seguridad: validar la identidad de Cloudflare
Access en el Worker y exponer las rutas privadas `GET /api/v1/session` y
`GET /api/v1/control`, sin crear todavía la aplicación Access remota ni secretos
reales.

## Contexto requerido

- `SPECS.md`: secciones de autenticación, sesión y rol (a confirmar al leer).
- `docs/STYLE.md`: estado de servicio y sesión en la UI.
- `docs/decisions/0002-online-cloudflare-turso-r2.md`.
- `docs/spikes/online-platform-architecture.md` §6 (contrato) y §7 (auth).
- `packages/api-contract/src/index.ts`: ya declara `SESSION_ENDPOINT`,
  `CONTROL_ENDPOINT`, `SessionResponse`, `SessionRole` y `ControlResponse`.
- `apps/api-worker/src/index.ts`: hoy solo implementa `/api/v1/health`.
- `apps/admin-ui/src/app/useServiceHealth.ts`: solo consulta salud.

## Cambio exacto propuesto

### Parte A — código local, sin recursos ni secretos remotos

1. `packages/api-contract/src/index.ts`: añadir códigos de error
   `UNAUTHORIZED` y `FORBIDDEN` al `ApiErrorBody` y un guard de tipo para la
   respuesta de sesión.
2. `apps/api-worker/src/access-auth.ts` (nuevo): verificación de
   `Cf-Access-Jwt-Assertion` con firma (JWKS), `iss`, `aud` (`ACCESS_AUD`),
   `exp` y `type === "app"`. Comportamiento fail-closed: sin header o sin
   configuración devuelve identidad ausente, nunca acceso.
3. `apps/api-worker/src/index.ts`:
   - `GET /api/v1/session` → `200` con identidad y rol solo si la identidad
     Access está autorizada; `401`/`403` en caso contrario.
   - `GET /api/v1/control` → `200 { authorized: true }` solo si está autorizado.
4. `apps/api-worker/worker-configuration.d.ts`: exponer en `Env` las variables
   `ACCESS_TEAM_DOMAIN` y `ACCESS_AUD` como cadenas (sin valores).
5. `apps/admin-ui/src/app/useSession.ts` (nuevo): consulta `/api/v1/session` y
   distingue `checking` / `authorized` / `unauthorized`; sin exponer tokens.
6. Tests vitest del validador (acepta válido; rechaza expirado, `aud`, `iss`,
   `type` o header ausente) y de las respuestas 200/401/403.

Para la Parte A en local/tests se inyecta una clave pública de prueba, nunca una
real. No se requiere crear la aplicación Access para validar el código.

### Parte B — recursos remotos, requiere aprobación y cuenta del dueño

- Crear aplicación Cloudflare Access OTP (deny-by-default + allowlist) en la
  cuenta personal de staging.
- Crear secretos `ACCESS_TEAM_DOMAIN` y `ACCESS_AUD` mediante Wrangler, nunca en
  Git.
- Posterior (opcional, en el corte de datos): crear en Turso staging las tablas
  mínimas `users`, `roles` y `user_roles` con el rol `owner_admin`.
- Desplegar staging solo tras aprobación específica.

## Archivos afectados (propuestos)

- `packages/api-contract/src/index.ts` y su test.
- `apps/api-worker/src/access-auth.ts` (nuevo), `apps/api-worker/src/index.ts`
  y su test.
- `apps/api-worker/worker-configuration.d.ts`.
- `apps/admin-ui/src/app/useSession.ts` (nuevo) y `App.tsx`.
- `scripts/verify-structure.mjs` solo si el nuevo archivo debe entrar en la
  lista de rutas requeridas.

## Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Confiar solo en el header sin verificar firma | verificar siempre firma, `iss`, `aud`, `exp` y `type`; fail-closed |
| Bypass de desarrollo fugándose a producción | gate por entorno explícito y fail-closed |
| `ACCESS_AUD` / team domain aún desconocidos | se mantienen como variables de entorno, no se crean ni fijan |
| Fetch de JWKS en el edge | cache con TTL corto y fallback a 401 |
| UI mostrando error de acceso como dato real | contrato uniforme de error y estado separado |

## Verificación

- `pnpm check` (estructura, lint, formato, typecheck, test, build, scan).
- Tests nuevos de `access-auth` y de las rutas `/session` y `/control`.
- `pnpm scan:bundle`: el bundle del navegador no contiene `ACCESS_AUD` ni
  `ACCESS_TEAM_DOMAIN`.
- Smoke: `/api/v1/session` responde `401` sin token; `200` con token de prueba
  solo en el harness de tests.

## Rollback

Revertir los archivos de la Parte A. No hay datos, recursos ni infraestructura
que restaurar. La web pública, Supabase, Vercel y el scaffold histórico no se
tocan.

## Decisiones que requieren aprobación del dueño

1. Aprobar Cloudflare Access OTP como login de V1 (ya figura como pendiente en
   `ROADMAP.md`).
2. ¿Implementar la Parte A (validación, rutas y tests) ahora, antes de crear la
   aplicación Access real?
3. ¿Introducir ya el esquema mínimo `users`/`roles` en Turso, o diferirlo al
   corte de datos de la Fase 3?

## Fuera de alcance

- Crear la aplicación Access, Turso, R2, Workers o buckets.
- Importar datos, desplegar staging, migrar Supabase o modificar la web pública.
- Reintroducir SQLite, Tauri, LAN o sync local.
- Elegir SDK/ORM o proveedor de correo sin consulta y aprobación.
