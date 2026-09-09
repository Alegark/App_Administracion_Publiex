# ADR-0020 — Login normal del administrativo con Auth0 y BFF del Worker

- Estado: aceptada para la fundación local; configuración remota pendiente
- Fecha: 2026-09-08
- Relacionado con: `SPECS.md` §33, `ROADMAP.md`,
  `docs/decisions/0019-internal-auth-directory.md`

## Contexto

El administrativo necesita un login normal para el propietario. Cloudflare
Access OTP sigue siendo un mecanismo de emergencia durante el corte, pero no es
la experiencia de autenticación de la aplicación. El primer corte no necesita
roles ni alta de empleados, aunque la autorización futura debe poder mapearse
por una identidad estable del proveedor.

Se evaluaron proveedores con una restricción de costo cero para este momento.
Auth0 Free cubre el volumen inicial y ofrece Universal Login, recuperación y
protecciones de identidad sin que Publiex almacene contraseñas. El tenant,
las URLs permitidas, el usuario propietario y los secretos todavía no se crean
como parte de esta decisión.

## Decisión

- Usar Auth0 Free como proveedor de identidad para el login normal de V1.
- Usar Authorization Code + PKCE y Universal Login. El registro público queda
  cerrado; inicialmente se habilita solo el propietario creado manualmente en
  Auth0.
- Configurar una conexión Auth0 Database con identificador de correo y
  contraseña. La aplicación redirige automáticamente al flujo `/auth/login`
  cuando no existe una sesión; Universal Login es quien muestra los campos de
  usuario/contraseña y el enlace de recuperación o cambio de contraseña. La
  pantalla propia se reserva para errores de callback y el retorno explícito de
  logout. No se construye un formulario de contraseñas propio en React ni en el
  Worker.
- Crear la cuenta propietaria una sola vez, de forma manual y fuera del
  repositorio, en cada tenant de entorno. No existe una credencial
  `admin/admin` ni una contraseña predeterminada en código; el propietario
  establece o restablece su contraseña mediante Auth0. El registro público
  permanece deshabilitado.
- Implementar un BFF en el mismo Worker: `/auth/login`, `/auth/callback` y
  `/auth/logout`, más `POST /auth/change-password` para iniciar el correo de
  recuperación desde una sesión autenticada. El navegador no recibe el
  `client_secret`, access tokens ni refresh tokens.
- Después del callback, guardar únicamente una sesión opaca aleatoria en una
  cookie `HttpOnly; Secure; SameSite=Lax`. Turso conserva el SHA-256 de esa
  cookie y un snapshot mínimo de `sub`, correo y nombre en `auth_sessions`.
- La sesión tiene vencimiento absoluto de siete días y expiración por
  inactividad de doce horas. Logout revoca la sesión local y termina la sesión
  del proveedor.
- El `sub` de Auth0 es la identidad estable. El correo sirve como snapshot y
  nunca autoriza por sí solo. En este corte `roles` y `permissions` se devuelven
  como arreglos vacíos; la tabla y el mapeo de empleados se definirán después.
- `AUTH0_ENABLED` permanece apagado hasta configurar y verificar un entorno de
  staging. Mientras tanto, el modo Access existente queda como rollback y no se
  combina con la sesión Auth0.

## Seguridad y límites

- El estado de OAuth queda firmado con HMAC del secreto de sesión, expira en
  diez minutos; el secreto de sesión exige al menos 32 caracteres y se valida
  junto con nonce, PKCE, issuer, audience, `kid`, firma RS256 y expiración del
  ID token.
- La migración `0033_auth_sessions.sql` es aditiva. No elimina `0032` ni el
  directorio interno anterior, que queda inerte mientras Auth0 esté apagado.
- No se introducen contraseñas propias, JWT en el navegador, credenciales en
  Git, autoaprovisionamiento por primer login ni roles inventados.
- El correo del propietario funciona como identificador de usuario en la
  conexión inicial; el `sub` de Auth0 continúa siendo la identidad estable.
- El endpoint de cambio devuelve una respuesta genérica `202` y Auth0 envía el
  enlace de un solo uso; así no se revela si un correo existe y no se maneja
  ninguna contraseña en Publiex. El proveedor de correo integrado se acepta
  para staging; producción requiere verificar un SMTP autorizado antes del
  cutover.
- El plan Free de Auth0 mantiene los límites y la marca del proveedor que
  corresponden a su nivel gratuito; un dominio personalizado o capacidades
  superiores se dejan para una decisión posterior.

## Verificación y despliegue

La fundación local prueba PKCE, callback con firma y nonce, cookie opaca,
expiración, logout, sesión privada sin roles y fallo cerrado cuando faltan
secretos. El tenant Auth0, secretos de Worker, migración remota, despliegue y
smoke de staging requieren autorización separada y no forman parte de este
corte.

## Rollback

Mantener `AUTH0_ENABLED` apagado conserva el flujo Access existente. Si el
staging Auth0 falla, no se cambia la cuenta ni los datos remotos: se revierte el
Worker al SHA anterior o se deja el flag apagado. La migración nueva es
aditiva y puede permanecer sin uso.
