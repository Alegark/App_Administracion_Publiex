# ADR-0016 — Gmail gratuito con despacho controlado

**Estado:** aceptada para MKT-A4d local y preparación de staging
**Fecha:** 2026-09-02

## Contexto

MKT-A4a/b/c dejó contratos, consentimiento explícito, outbox, preparación de
campañas y resultados locales, pero no podía enviar. El dueño pidió que Sol
medio decidiera el proveedor inicial, con coste cero por ahora y Gmail para los
envíos. La web pública `Alegark/CatalogoPubliex`, Vercel y producción no forman
parte de este corte.

## Decisión

- El proveedor inicial es Gmail API por HTTPS usando OAuth 2.0 offline y el
  alcance único `https://www.googleapis.com/auth/gmail.send`; no se usará SMTP,
  contraseña de aplicación ni una credencial en el navegador.
- El Worker renueva el access token con el refresh token secreto y llama a
  `users.messages.send` con un mensaje MIME de texto plano codificado en
  base64url. Cada destinatario recibe un mensaje individual con un pie visible
  para responder `BAJA`; la baja automática queda fuera de este corte.
- La preparación continúa siendo local. `dispatch` exige confirmar el conteo
  actual de suscritos y arma la campaña de forma idempotente; `pause-email`
  impide nuevas reclamaciones. El cron solo procesa campañas armadas.
- Se conserva el máximo de tres intentos por destinatario (5 y 30 minutos), se
  reclama como máximo una fila por ejecución de cron de cinco minutos y existe
  un presupuesto global durable de 100 intentos en una ventana móvil UTC de 24
  horas. El límite es deliberadamente inferior al límite diario de una cuenta
  personal de Gmail.
- Un `sending` atascado durante más de 15 minutos se marca `unknown` y registra
  `unknown_outcome`, sin reintento automático. 429/408/5xx/red son temporales;
  400 de mensaje es permanente; 401/403 o `invalid_grant` pausan el despacho
  por configuración.
- Los logs son allowlisted y solo incluyen campaña, proveedor, estado, intento,
  categoría de error y request id. Nunca incluyen destinatario, asunto, cuerpo,
  tokens, secreto de cliente ni respuesta cruda de Google.

## Entornos y activación

`EMAIL_DELIVERY_ENABLED` es `false` por omisión. Las variables/secrets de Gmail
son exclusivas de staging mientras no exista una smoke aprobada; producción
queda sin configurar. Los nombres esperados son:

- `GMAIL_OAUTH_CLIENT_ID`
- `GMAIL_OAUTH_CLIENT_SECRET`
- `GMAIL_OAUTH_REFRESH_TOKEN`
- `GMAIL_SENDER_ADDRESS`
- `EMAIL_DELIVERY_ENABLED`

Crear el proyecto de Google, habilitar Gmail API, consentir la cuenta OAuth,
obtener el refresh token y cargar secrets de staging son acciones externas
pendientes. Este corte no las ejecuta ni envía correo real.

## Consecuencias

- Gmail permite iniciar sin coste de proveedor, pero la aceptación solo prueba
  que Gmail recibió la solicitud; no prueba entrega, apertura ni respuesta.
- La migración `0028_email_gmail_dispatch.sql` es aditiva: añade el estado del
  despacho y metadatos para resultados desconocidos sin reescribir las tablas
  históricas de `0024`.
- El rollback operativo es pausar todos los despachos y mantener o restaurar
  `EMAIL_DELIVERY_ENABLED=false`; si hiciera falta, retirar los secrets de
  staging y revertir el corte Git. No se toca Supabase, R2, Turso remoto,
  Cloudflare, Vercel ni el repositorio público.

## Fuentes externas

- [Gmail API: envío de correo](https://developers.google.com/workspace/gmail/api/guides/sending)
- [Gmail API: `users.messages.send`](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/send)
- [Google OAuth 2.0 para aplicaciones web](https://developers.google.com/identity/protocols/oauth2/web-server)
- [Límites de Gmail](https://support.google.com/mail/answer/22839)
- [Secretos de Cloudflare Workers](https://developers.cloudflare.com/workers/configuration/secrets/)
