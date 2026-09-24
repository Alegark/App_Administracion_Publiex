# Verificación staging — rutas BFF Auth0 y login directo (2026-09-09)

## Alcance

Se publicó el commit `8b42ac6` en el Worker de staging `publiex-admin` después
de añadir `/auth/*` a `assets.run_worker_first`. Antes del ajuste, las rutas
`/auth/login` y `/auth/logout` caían en la SPA porque solo `/api/*` se ejecutaba
primero en el Worker; por tanto, el BFF Auth0 no recibía esas solicitudes.

El despliegue remoto quedó en la versión `e25fdcbd-18a2-4685-8f92-eac3563b9075`
con el bucket `publiex-admin-staging-private`, el scope `staging-private` y el
cron existente `*/5 * * * *`. No se cambiaron datos, migraciones, dominios,
secretos ni producción.

## Verificación previa

- `pnpm check`: estructura, lint, formato, typecheck, 814 pruebas del
  workspace, inventario, builds y escaneo del bundle aprobados.
- `wrangler deploy --dry-run --outdir dist`: 35 assets, 750.23 KiB totales y
  117.96 KiB comprimidos.
- Cuenta Wrangler autenticada como `dagarcia2@urbe.edu.ve` en la cuenta
  `f999898998ad98b3625d53cf11a91d0d`.

## Smoke remoto

1. La URL `https://publiex-admin.publiex.workers.dev/auth/login` dejó de
   entregar la SPA como ruta final. Con una sesión Auth0 existente, el Worker
   validó la sesión y devolvió el administrativo en `/`.
2. Al abrir
   `https://publiex-admin.publiex.workers.dev/auth/logout`, el Worker limpió la
   sesión y el flujo llegó directamente al Universal Login de Auth0 en
   `dev-bvlki5dejei2jvht.us.auth0.com`, mostrando correo, contraseña y
   «Reset password».
3. El formulario remoto mostró el tenant `Publiex Admin Staging`; no se
   expusieron credenciales ni tokens.

Esto confirma el enrutamiento BFF y la entrada directa al formulario Auth0.
Quedan fuera de este smoke los casos de contraseña incorrecta, state/nonce
alterados, expiración/inactividad, caída de Auth0/Turso y auditoría operativa
completa del gate de autenticación.

## Rollback

La versión anterior verificable es
`f0330997-1636-47ba-90e6-297d5b22468b`; puede restaurarse con `wrangler rollback`
si el smoke posterior detecta una regresión.
