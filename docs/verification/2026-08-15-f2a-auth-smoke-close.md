# Verificación — F2-A cerrado: smoke autenticado de Access

- Fecha: 2026-08-15 (local America/Caracas)
- Fecha de cierre autenticado: 2026-08-16

## Estado confirmado del repositorio

`pnpm.cmd check` pasó completo: estructura, lint, formato, TypeScript (5
paquetes), 37 tests, build Vite, build Worker `--dry-run` (binding `ASSETS`) y
escaneo del bundle sin marcadores de secretos. El repositorio sigue en verde.

## Worker desplegado

- Script `publiex-admin` publicado vía `wrangler`.
- 4 versiones; la vigente es `v4`, creada 2026-08-15 02:32 UTC, autor
  `dagarcia2@urbe.edu.ve`.

## Acceso denegado por defecto (verificado remoto)

Sin sesión Access, las tres rutas devuelven `302` hacia el login de Access, con
`kid` igual al `ACCESS_AUD` configurado:

| Ruta | Resultado sin sesión |
|---|---|
| `/api/v1/session` | `302` -> login de Access |
| `/api/v1/control` | `302` -> login de Access |
| `/api/v1/health` | `302` -> login de Access |

Esto confirma que la aplicación Access protege el hostname completo y que los
secretos `ACCESS_TEAM_DOMAIN` y `ACCESS_AUD` coinciden con el validador del
Worker. El modelo deny-by-default mantiene el administrativo completo detrás de
OTP, incluido `/health`.

## Smoke autenticado (cerrado 2026-08-16)

Con el dueño autenticado por OTP en Edge, se verificó en el navegador real:

- El shell muestra `Sesión activa`, proveniente de `GET /api/v1/session`.
- La página Clientes carga desde Turso: `0 clientes · 0 con saldo · 0 por
  contactar` (consistente con la base vacía tras limpiar el registro de prueba).
- El hostname completo sigue detrás de Access; sin sesión devuelve `302`.

## Dos defectos corregidos durante el cierre

1. **`aud` como array.** El JWT de identidad de Access trae `aud` como array de
   strings (no un string). El validador comparaba `aud !== accessAud` y rechazaba
   el token. Se añadió `audMatches()` que acepta string o array.
2. **Secretos desvinculados del script.** Los secretos `ACCESS_*` y `TURSO_*`
   existían en la tienda, pero los deploys por `wrangler deploy` sin declararlos
   dejaron `env.ACCESS_*`/`env.TURSO_*` como `undefined` en runtime. Se
   reasignaron con `wrangler secret bulk`, que persiste entre deploys.

El validador quedó cubierto con un test nuevo de `aud` como array (26 tests en
el paquete Worker). No se registra JWT, cookie, OTP ni PII en esta evidencia.

## Fuera de alcance

Supabase, la web pública, DNS y producción permanecen intactos.
