# MKT-A4d — Gmail y despacho controlado local

**Fecha:** 2026-09-02 (UTC)
**Entorno:** local, SQLite en memoria y `fetch` falso; no se usaron cuentas,
tokens, secretos, Gmail real, Cloudflare, Turso remoto, R2, Vercel ni el
repositorio público.

## Alcance verificado

- `GmailEmailProvider` renueva OAuth offline con el alcance único
  `gmail.send`, construye MIME de texto plano con base64url y llama a
  `users.messages.send` por HTTPS.
- Las respuestas 2xx, 400, 408/429, 5xx, red e `invalid_grant` se clasifican
  como aceptación, permanente, temporal o configuración sin conservar la
  respuesta cruda. El cuerpo incluye el pie visible para responder `BAJA` y se
  rechazan inyecciones de cabecera.
- `0028_email_gmail_dispatch.sql` añade el despacho `armed|paused` y metadatos
  aditivos para `unknown_outcome`. Preparar una campaña sigue siendo local y no
  arma el cron.
- `dispatch` exige confirmar el conteo actual de suscritos con idempotencia;
  `pause-email` detiene futuras reclamaciones. El cron reclama una fila por
  ejecución, aplica tres intentos con esperas 5/30 minutos y un presupuesto
  global de 100 intentos por ventana móvil UTC de 24 horas.
- Filas `sending` de más de 15 minutos se marcan `unknown` y no se reintentan.
  El consentimiento `subscribed` se revalida justo antes de llamar al
  proveedor. Los logs solo contienen proveedor, estado, intento, razón y
  request id.
- La UI de Marketing muestra confirmación con conteo, activación, pausa y
  resultados desconocidos; el panel explica que “aceptado por Gmail” no es
  entrega ni apertura.

## Gates

```text
pnpm check
```

Resultado: estructura, lint, formato, typecheck, pruebas del workspace,
inventario, builds, Wrangler dry-run y escaneo del bundle aprobados. Wrangler
mantiene el error conocido y no bloqueante `EROFS` al intentar escribir su log
local bajo `/home/diego/.config/.wrangler/logs`; el dry-run termina con código 0.

Las pruebas focales nuevas cubren provider Gmail, contratos, repositorio de
outbox/despacho, cron apagado por omisión, rutas privadas, cliente API y UI.

## Pendiente externo

Crear el proyecto Google, habilitar Gmail API, generar consentimiento OAuth y
refresh token, cargar secrets separados en staging y ejecutar un smoke
autenticado de un solo mensaje requiere una aprobación/acción operativa aparte.
`EMAIL_DELIVERY_ENABLED` permanece desactivado y producción no está configurada.
