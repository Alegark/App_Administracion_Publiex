# COT-A4 — gate remoto de staging

- Fecha: 2026-09-14 (America/Caracas).
- Estado: migración, configuración y despliegue de staging aprobados; el
  desafío Turnstile interactivo y una observación estable de `429` quedan
  pendientes de cierre manual.
- Entorno: cuenta personal de Cloudflare y base Turso
  `publiex-admin-staging-v2`. No se modificaron producción, Vercel, DNS,
  Supabase ni datos reales.

## Migraciones y preflight

La consulta autenticada de Turso mostró `0034`–`0037` previamente aplicadas y
aplicó en orden `0038_public_quote_duplicate_guards.sql` y
`0039_public_quote_device_daily_usage.sql`. La verificación posterior devolvió
ambas filas en `schema_migrations` con sus checksums del repositorio:

- `0038`: `7c8b28cfa412cb99672a80cf5e068bfe72388760d44cc00111bc663d8c55460d`;
  aplicado `2026-09-14T19:53:04.942Z`.
- `0039`: `07cfdbe8dbb4b241ae950ffb9d023abf8b1536ce4943eccb109d76b0ac3f42d7`;
  aplicado `2026-09-14T19:54:26.063Z`.

También quedaron presentes las dos tablas y sus índices de expiración. No se
detectó drift. El token temporal de Turso se usó únicamente en la sesión
autenticada y no se guardó en archivos, variables del repositorio ni Git. La
interfaz solo ofrece invalidar todos los tokens, lo que rompería credenciales
de Workers existentes; por eso el token temporal de un día se dejó expirar.

## Despliegues y configuración

- Admin `publiex-admin`: SHA integrado
  `919b08334990fe8dee67ea50b4fe261e2d3e63b0`; versión
  `e13c01e6-5253-4eec-ad54-e65720d08925`. Health remoto: `200`, servicio y
  estado `publiex-admin`/`ok`.
- Público `publiex-web-staging`: SHA integrado
  `19e95936a65a7030738183789dfcab4b1dff405e`; versión
  `a33d7378-83ca-487b-a5ee-1bb534c602db`.
- `ADMIN_QUOTE_INTAKE` apunta a `publiex-admin#PublicQuoteIntake`.
- `PUBLIC_QUOTE_ATTEMPT_LIMIT` está enlazado como 5 solicitudes/60 segundos.
- Staging tiene activos `PUBLIC_QUOTE_CAPTURE_ENABLED`,
  `PUBLIC_QUOTE_DUPLICATE_GUARD_ENABLED`,
  `PUBLIC_QUOTE_DEVICE_DAILY_QUOTA_ENABLED` y
  `PUBLIC_QUOTE_TURNSTILE_PROGRESSIVE_ENABLED`.
- El widget Turnstile administrado está creado para el hostname Workers.dev;
  la sitekey pública está configurada y el secret permanece solo como secreto
  de Wrangler.

## Smoke remoto

La ruta real `POST /api/v1/catalog/quote-checkouts` respondió según el contrato
allowlisted:

- `201` creó `00027`; la misma clave técnica respondió `200` con replay.
- Otra clave con el mismo navegador y huella respondió `200` con la misma
  referencia y sin consumir secuencia/cuota.
- Cambios de cantidad y variante crearon `00028` y `00029`.
- Un total fiscal incorrecto respondió `409 PUBLIC_QUOTE_PRICE_CHANGED`.
- El cuarto intento del mismo dispositivo respondió
  `428 PUBLIC_QUOTE_TURNSTILE_REQUIRED`; un token inválido también respondió
  `428` y no creó una fila.
- Una ráfaga sintética de seis solicitudes sin cookie creó `00033`–`00038`.
  El binding de Cloudflare permaneció presente en la versión activa, pero esa
  ráfaga no observó `429`; queda repetir la prueba en una ventana/colo donde
  el límite distribuido se haga efectivo. No se cambió el código para ocultar
  esta observación.

Turso confirmó 36 cotizaciones `source=web`, sin cliente asignado, con la
  secuencia hasta `00038`; la cuota global diaria quedó en 36. La tabla de
  dispositivos tenía 8 filas, máximo 3 creaciones por dispositivo y suma 12,
  sin superar el umbral. El administrativo mostró las referencias nuevas con
  `Origen: Web` y la marca derivada `Web · Pendiente de revisión`; el filtro
  `Web pendientes` está disponible.

## Revisión manual y cierre pendiente

En el catálogo de staging el carrito de `Biombo Giratorio` por encargo mostró
el CTA exacto `Enviar pedido al WhatsApp`, sin lenguaje interno de cotización.
Los clics previos abrieron WhatsApp con `Pedido #00030`, `Pedido #00031` y
`Pedido #00032`; el admin reflejó esas referencias. En el siguiente intento,
con el mismo dispositivo en la cuarta creación, la UI mostró el widget y el
botón `Continuar a WhatsApp`. La pestaña Edge quedó marcada para handoff porque
el iframe protegido requiere que una persona complete el reto; CUA no lo
resuelve ni se rodeó esa protección.

El drawer y los totales se vieron completos en escritorio y la revisión móvil
393×852 de COT-A2 sigue aprobada para el flujo base. Falta repetir el último
intento con token válido en 393×852, comprobar la nueva referencia en Admin y
cerrar la observación del `429`.

Rollback: apagar los tres flags de protección y redeployar una versión
compatible; conservar las tablas, guardas y cotizaciones. Vercel y producción
permanecen intactos.
