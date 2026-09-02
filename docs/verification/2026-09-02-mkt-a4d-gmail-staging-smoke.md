# MKT-A4d — Smoke Gmail autenticado en staging

**Fecha:** 2026-09-02 (UTC)  
**Entorno:** Worker `publiex-admin` de staging, Turso
`publiex-admin-staging-v2` y proyecto OAuth `publiex-admin-staging`.

## Alcance

- Se aplicó la migración `0028_email_gmail_dispatch.sql` en la base de staging.
- Se configuraron en Cloudflare únicamente los secretos OAuth de staging y el
  remitente de pruebas `dagarcia2@urbe.edu.ve`; producción y el repositorio
  público no se tocaron.
- Se creó una campaña y un destinatario sintéticos con consentimiento
  `subscribed`. La campaña se preparó y armó confirmando un solo destinatario.
- El cron del Worker está configurado en `*/5 * * * *`.

## Diagnóstico y corrección

Los primeros intentos quedaron como fallos temporales. Un registro temporal,
sin tokens ni cuerpos de respuesta, mostró:

```text
gmail_token_fetch_failed: TypeError — Illegal invocation
```

El runtime de Cloudflare exige conservar el contexto del `fetch` global. El
adaptador capturaba `fetch` sin enlazarlo y luego lo invocaba como propiedad del
proveedor. Se corrigió el constructor para usar
`globalThis.fetch.bind(globalThis)` y se añadió una prueba de regresión que
reproduce el contexto de Workers.

La prueba fue observada en rojo antes del cambio y pasó en verde después:

```text
src/gmail-email-provider.test.ts — 10 tests passed
```

## Smoke online

La versión corregida `55187c74-c94a-4564-bf82-ea019b2371ad` ejecutó el cron de
las 22:05 UTC y registró `email_dispatch` con `status: sent` y `attempt: 3`.
La fila sintética de `email_outbox` quedó:

- `status = sent`
- `attempt_count = 3`
- `last_error = NULL`
- `provider_message_id = 1a0642857d8bbe62`
- `updated_at = 2026-09-02T22:05:58.205Z`

La respuesta de Gmail confirma aceptación por el proveedor; no prueba entrega,
apertura ni lectura por el destinatario.

## Cierre y rollback

- `EMAIL_DELIVERY_ENABLED` se dejó en `false` y se verificó mediante la API de
  Cloudflare después del smoke; no quedan envíos automáticos activos.
- El token temporal de despliegue fue revocado y los archivos temporales de
  credenciales/bridge se eliminaron.
- Para rollback del código basta redeployar la versión anterior; mantener el
  flag desactivado evita nuevos envíos mientras se revisa cualquier cambio.
- La campaña, el cliente y el consentimiento son fixtures sintéticos de
  staging y no representan datos de producción.
