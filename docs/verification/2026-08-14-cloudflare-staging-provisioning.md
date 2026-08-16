# Verificación — aprovisionamiento Cloudflare staging (Access OTP)

- Fecha: 2026-08-14 (local America/Caracas)
- Alcance: crear recursos de staging en la cuenta personal del dueño; sin
  despliegue del Worker, sin secretos de wrangler y sin tocar Turso/R2.
- Autorización: aprobación explícita del dueño ("Hazlo") sobre el plan
  presentado de Fase 2 / T-003 Parte B.

## Qué se creó

| Recurso | Valor |
|---|---|
| Cuenta | `f999898998ad98b3625d53cf11a91d0d` (`Dagarcia2@urbe.edu.ve's Account`) |
| Subdominio `workers.dev` | `publiex` |
| Organización Zero Trust | `Publiex` · `publiex.cloudflareaccess.com` · sesión `12h` |
| Identity provider OTP | `8b6a8892-a497-40e5-b31d-447cbaae1fb0` (`onetimepin`) |
| Aplicación Access | `0043f4af-aef1-43e1-9993-c86e4e0985b5` · `Publiex Admin` |
| Dominio protegido | `publiex-admin.publiex.workers.dev` |
| Política Access | `b1bce0bc-26bd-4c7a-b60d-e3303fad1646` · `Owner allowlist` |
| Allowlist | `Dagarcia2@urbe.edu.ve` (única entrada, decisión `allow`) |

## Valores de configuración del Worker

- `ACCESS_TEAM_DOMAIN` = `publiex`
- `ACCESS_AUD` = `0bbaedd6c287d626cff3fb1d21744c13cffe7c859b25f55cc9e737adb7797435`
- URL prevista del Worker: `https://publiex-admin.publiex.workers.dev`

Ambos son configuración de identidad, no credenciales: el team domain aparece en
la URL pública de login y el `AUD` es el identificador de audiencia que viaja en
cada JWT emitido por Cloudflare. El Worker sigue validando firma RS256 vía JWKS,
por lo que conocer estos valores no permite forjar un token.

## Estado del corte

- El código de validación de Access y las rutas `/api/v1/session` y
  `/api/v1/control` ya estaban implementados y verificados (Parte A).
- `useSession` está conectado al shell de `admin-ui` mediante un indicador
  responsive de estado (`Verificando sesión`, `Sesión activa` o `Sesión no
  validada`). El shell no muestra credenciales ni datos de identidad.
- `apps/api-worker/dist/index.js` es un bundle completo y listo para desplegar.

La integración del indicador fue verificada con `pnpm.cmd check` en local. No se
desplegó el nuevo bundle en Cloudflare como parte de este corte; el Worker
remoto conserva el despliegue que ya había sido aprobado.

## Despliegue verificado (2026-08-15)

El Worker `publiex-admin` quedó publicado mediante `wrangler deploy` desde la
máquina del dueño, con `has_assets` y `has_modules` activos. Los secretos
`ACCESS_TEAM_DOMAIN` y `ACCESS_AUD` fueron fijados con `wrangler secret put`.

Verificación remota:

- `/accounts/.../workers/scripts` lista `publiex-admin` con `has_assets: true`,
  `has_modules: true`, `last_deployed_from: "wrangler"` y handler `fetch`.
- `https://publiex-admin.publiex.workers.dev/api/v1/health` redirige a la
  pantalla de login de Access con `kid` igual a `ACCESS_AUD`, confirmando que
  la aplicación Access protege el hostname y que los secretos coinciden.

Consecuencia esperada del modelo deny-by-default: al proteger el hostname
completo, incluso `/api/v1/health` y el shell SPA quedan detrás de Access. El
usuario debe autenticarse con OTP antes de cargar la app. Esto es consistente
con "el administrativo completo se protege con Access", pero conviene revisarlo
si en un corte futuro se requiere un health público sin autenticación.

## Pasos restantes (siguiente agente)

El dueño completó el login OTP y la SPA protegida llegó a renderizar el
dashboard. Esto confirma el acceso interactivo al hostname, pero todavía no
documenta las respuestas de `/api/v1/session` y `/api/v1/control` ni demuestra
que el despliegue remoto contiene el último bundle local.

1. Seguir `docs/tasks/T-004-close-authenticated-staging-smoke.md`.
2. Desplegar el bundle actualizado solo con aprobación específica.
3. Completar y registrar el smoke de `/api/v1/session` y `/api/v1/control` sin
   guardar JWT, cookies, OTP ni respuestas con PII innecesaria.
4. Después, tratar Turso como otro corte mediante
   `docs/tasks/T-005-implement-turso-staging-foundation.md`.

## Rollback

- Eliminar la política, la aplicación Access y el proveedor OTP por API.
- El subdominio `workers.dev` y la organización Zero Trust no tienen borrado
  simple por API; son cambios de cuenta semipermanentes. Quedan limitados a la
  cuenta personal de staging y no afectan producción, Supabase ni la web pública.
- R2 y Turso no se tocaron; siguen pendientes de sus fases respectivas.
