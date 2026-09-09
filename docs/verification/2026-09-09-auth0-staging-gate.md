# Verificación — gate Auth0 de staging (parcial)

- Fecha: 2026-09-09
- Alcance: tenant Auth0 de desarrollo, Worker `publiex-admin` y Turso de staging
- Producción, la web pública, Supabase y Vercel: sin cambios

## Configuración aplicada

- Tenant: `dev-bvlki5dejei2jvht.us.auth0.com`.
- Aplicación: `Publiex Admin Staging` (Regular Web Application).
- Conexión: `Username-Password-Authentication`, con registro público cerrado.
- Callbacks, logout y origen apuntan únicamente a
  `https://publiex-admin.publiex.workers.dev`.
- Se creó manualmente la cuenta propietaria; no hay contraseña ni credencial
  predeterminada en el repositorio.
- `AUTH0_CLIENT_SECRET` y `AUTH0_SESSION_SECRET` existen como secretos del
  Worker; sus valores no se registran aquí.
- Turso staging tiene aplicadas las migraciones `0001`–`0033`, sin pendientes.
- El Worker se desplegó con `AUTH0_ENABLED=true`; la versión restaurada después
  del smoke de rollback es `f0330997-1636-47ba-90e6-297d5b22468b`.
- Static Assets enruta `/auth/*` y `/api/*` al Worker antes del fallback SPA.
- Universal Login tiene branding básico de Publiex (logo, `#240095` y fondo
  `#f8f9fc`), sin dominio personalizado ni tarjeta.

## Evidencia remota

- `/api/v1/health` respondió `200` con servicio `publiex-admin` y estado `ok`.
- `/auth/login` respondió `302` al tenant Auth0 y no a
  `publiex.cloudflareaccess.com`.
- El navegador mostró el formulario Auth0 con correo, contraseña, recuperación
  y branding Publiex.
- El dueño confirmó un login exitoso; el panel mostró `Sesión activa` y cargó
  datos de staging.
- El enlace de logout devolvió a la pantalla local de acceso sin sesión.
- Un smoke con la cookie de transacción de login y un `state` distinto fue
  rechazado por el Worker y redirigió a `/?error=invalid_callback`.
- Rollback remoto controlado (staging, 2026-09-09): con la versión temporal
  `10e88c98-2c09-49d5-92ef-dc5eedbd26e9` y `AUTH0_ENABLED=false`, `/auth/login`
  y `/auth/callback` respondieron `404`, mientras `/auth/logout` conservó el
  fallback `302 /cdn-cgi/access/logout`. Auth0 se restauró inmediatamente con
  `AUTH0_ENABLED=true`; después `/api/v1/health` respondió `200` y `/auth/login`
  volvió a `302` hacia `dev-bvlki5dejei2jvht.us.auth0.com/authorize`.
- La política Access de esta aplicación de staging quedó temporalmente en
  `Bypass` + `Everyone` para permitir el flujo Auth0. La política anterior
  `Allow` + correo del propietario es el rollback manual; producción no fue
  modificada.

## Verificación local

`pnpm check` pasó después del ajuste de Wrangler: estructura, lint, formato,
TypeScript, pruebas, build, dry-run de Wrangler y escaneo del bundle.

La prueba focalizada del BFF Auth0 pasó con 8 casos y la del Worker con 87
casos. Además del login/logout, cubre `state` y `nonce` alterados, transacción
vencida, sesiones vencidas/inactivas/revocadas, fallo de Turso y rollback local
con `AUTH0_ENABLED=false`.

La auditoría de secretos del árbol no encontró credenciales reales: los únicos
valores sensibles detectados son placeholders, fixtures o nombres de variables.
Las cookies de sesión/transacción son `Secure`, `HttpOnly`, `SameSite=Lax`, y
las respuestas API aplican `nosniff`, `no-referrer` y CSP restrictiva.

## Pendiente antes de cerrar el gate

- Probar contraseña incorrecta sin revelar existencia de la cuenta.
- Probar en staging el callback con `nonce` alterado; `state` alterado ya fue
  rechazado por smoke remoto y ambos casos pasan la prueba local.
- Confirmar en staging expiración/inactividad y revocación de sesión; los tres
  casos pasan la prueba local.
- Probar caída controlada de Auth0 y Turso con respuesta cerrada y sanitizada;
  la ruta local de Turso ya falla cerrado.
- El rollback remoto con `AUTH0_ENABLED` apagado ya fue probado y restaurado;
  queda conservar esta evidencia durante el cierre del gate.
- Revisar límites gratuitos, rate limiting, PII, accesibilidad y responsive.
- Revocar o dejar expirar los tokens temporales usados para la migración, sin
  tocar tokens permanentes de otros servicios.
