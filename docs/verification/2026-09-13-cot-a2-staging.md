# COT-A2 — cierre operativo de staging

- Fecha local: 2026-09-13 (America/Caracas); despliegues registrados el
  2026-09-14 UTC.
- Repositorios: `App_Administracion_Publiex` y `CatalogoPubliex`.
- SHAs integrados: administrativo `cad78e632e39743477aec34d5396530022bf0922`;
  público `89838d698e046007720760316e8cb79e59305cb8`.
- Entorno: staging personal de Cloudflare y Turso; no se modificó Vercel,
  producción, DNS ni Supabase.

## Migraciones y drift

El plan remoto inicial de `publiex-admin-staging-v2` mostró `0001`–`0034`
aplicadas y solo `0035`, `0036`, `0037` pendientes. El apply terminó con código
0. La verificación posterior mostró `0001`–`0037` aplicadas y `pending=[]`; no
se detectó drift. La consulta de cuota mostró una ventana UTC con
`creation_count=19` después de los fixtures del smoke.

El token de base se generó con expiración de un día y solo vivió en el entorno
del proceso de migración/consulta. No se creó `.env`, `.dev.vars` ni se registró
ningún secreto en Git.

## Despliegues

- `https://publiex-admin.publiex.workers.dev` quedó en la versión
  `c23f84b2-ffca-47d4-a1ac-04765ebcecff`, desplegada desde el árbol admin del
  SHA integrado. `/api/v1/health` respondió `200` con
  `service=publiex-admin`, `status=ok` y únicamente campos públicos
  allowlisted.
- `https://publiex-web-staging.publiex.workers.dev` se publicó primero con
  `PUBLIC_QUOTE_CAPTURE_ENABLED=false` en la versión
  `07d2a6d8-0de4-459b-b98b-2075f61c8778`; Wrangler enumeró
  `ADMIN_QUOTE_INTAKE` hacia `publiex-admin` y
  `PUBLIC_QUOTE_ATTEMPT_LIMIT` con 5 solicitudes/60 segundos.
- El fallback remoto con captura apagada devolvió `503` y
  `PUBLIC_QUOTE_DISABLED`, sin crear datos.
- El mismo árbol público se promovió con
  `PUBLIC_QUOTE_CAPTURE_ENABLED=true` a la versión
  `9553874d-9ab0-4d7c-ba2e-e7b66b0b3563`, conservando ambos bindings.

## Smoke remoto E2E

Se usó el producto público disponible `porta-retratos`, una variante y total
esperado de 300 minor units.

- Creación: `201`, referencia `00003`, una línea, total 300 y respuesta con
  exactamente la allowlist pública, sin `request_id`.
- Replay de la misma clave: `200`, referencia `00003`, `replayed=true` y sin
  nueva cotización.
- Total esperado alterado: `409`, código `PUBLIC_QUOTE_PRICE_CHANGED`, con
  detalle canónico de líneas y totales; no consumió secuencia.
- Rate Limit: una prueba sostenida de 15 solicitudes secuenciales produjo 6
  respuestas `201` y 9 respuestas `429` con código
  `PUBLIC_QUOTE_RATE_LIMITED` y `Retry-After: 60`. La tolerancia inicial es
  consistente con la localidad y consistencia eventual documentadas por
  Cloudflare; el límite se observó durante la misma ventana.
- Turso confirmó las cotizaciones web recientes con `source=web`,
  `customer_id=NULL` y `contact_phone_snapshot=NULL`. El contador de
  `public_quote_daily_usage` quedó en 19; los replays y el conflicto de precio
  no incrementaron la cuota.

## Gates y rollback

Los dos SHAs tenían `pnpm check` completo aprobado en sus evidencias locales;
los dry-runs de Wrangler de ambos árboles pasaron justo antes del despliegue y
enumeraron los assets/bindings esperados. La repetición administrativa de
`pnpm check` en esta máquina quedó bloqueada por la verificación de firma de
Corepack para `pnpm@11.20.0`, sin cambios de código; la repetición pública
escalada superó el `EPERM` inicial y completó sus suites/build/dry-run.

La ruta de rollback conserva el backend compatible y redeploya el Worker
público con `PUBLIC_QUOTE_CAPTURE_ENABLED=false`; el despliegue apagado fue
probado antes de la promoción y devolvió 503. La versión final quedó encendida
para mantener COT-A2 operativo.

## Corrección posterior: flag estático del storefront

El 2026-09-14 UTC se reprodujo el incidente en la web pública de staging:
el Worker tenía `PUBLIC_QUOTE_CAPTURE_ENABLED=true`, pero el bundle Vite del
catálogo no recibía `VITE_PUBLIC_QUOTE_CAPTURE_ENABLED`; por eso el CTA real
seguía construyendo únicamente el mensaje manual de WhatsApp y no persistía una
cotización. La corrección pública quedó integrada sin squash en el PR #14
(`1cec600470ec022703a90d4310c4d7ed9f2319d0`, a partir del cambio
`557019f6fba2a99154f465533eb24b63deeb3b41`). El wrapper de build propaga el
flag de runtime al bundle estático y conserva un override explícito para builds
deterministas; no cambia el contrato ni la UI.

El catálogo se redeployó en staging como versión
`75bc8dc2-a243-4ede-bc79-8824e5e1ac1f`, conservando el binding
`ADMIN_QUOTE_INTAKE` y el límite `PUBLIC_QUOTE_ATTEMPT_LIMIT`. El flujo manual
con producto disponible `Porta Retratos` ahora muestra `Guardar cotización y
llevar a WhatsApp`, abre WhatsApp con `cotización #00022` y, al volver, el
administrativo real muestra `#00022`, `Sin cliente asignado`, `Origen: Web`,
una línea y total `$3.00`. El carrito y las acciones `Abrir WhatsApp nuevamente`
y `Nueva cotización` permanecen disponibles.

La revisión de escritorio en el storefront midió `1272×506`,
`scrollWidth=1272` y `overflow=false`. La revisión móvil aprobada previamente
en `393×852` sigue siendo válida porque este corte solo cambia la propagación
de configuración de build y la documentación, sin modificar componentes,
estilos ni el flujo visual. El `pnpm check` público pasó completo antes del
deploy, con 17 tests de storefront y 18 del Worker; el check de Vercel del PR
quedó fallido por acceso externo al proyecto, pero GitHub confirmó que no era
requerido (sin branch protection ni rulesets). No se tocó Vercel, producción,
DNS, secretos ni el Worker administrativo.

## Corrección integrada: por encargo y CTA silencioso

- Fecha: 2026-09-14 UTC.
- SHAs integrados: admin `a7676128448801010034545577aa1b591dd05f23` (PR #66);
  público `b8980a8d1e29fc22fd0061a6d3105b01220f2002` (PR #15). Ambos merges
  conservaron el commit del corte, sin squash.
- Versiones staging: admin `49089cad-461c-4fcd-8c33-04dd1259b1f5`; público
  `fedbdbfb-ef8d-4888-be1f-968c35d480a4`. El público conserva
  `ADMIN_QUOTE_INTAKE -> publiex-admin#PublicQuoteIntake` y
  `PUBLIC_QUOTE_ATTEMPT_LIMIT` (5 solicitudes/60 segundos). No se aplicaron
  migraciones nuevas.

La reproducción integrada usó `Biombo Giratorio`,
`productId=6e35b011-ffb3-55c8-108a-f070093c23ff`, cantidad 1 y la variante
sintética `Estándar` (`variantId=null`). Su `web_available_quantity=0` es el
estado público `Por encargo`; el filtro de disponibilidad del validador se
ajustó para aceptar ese estado siempre que el producto esté activo y publicado.
El subtotal/precio original de la captura se mantuvo sin cambios.

En la UI real de staging, dos clics deliberados con el mismo carrito generaron
`#00023` y `#00024`. Ambos quedaron visibles en Publiex Admin como `Origen: Web`,
`Sin cliente asignado`, una línea y total `$80.00`. WhatsApp mostró
`Pedido #00023` y `Pedido #00024`; el CTA visible fue exactamente
`Enviar pedido al WhatsApp`, sin tarjeta de cotización, número de cotización,
reapertura ni copy técnico en el catálogo. El smoke HTTP creó además `#00026`
con respuesta `201`; el mismo intento respondió `200` con `replayed=true`, sin
nueva referencia. La respuesta 201 tuvo exactamente las claves allowlisted y no
incluyó `request_id`.

La revisión responsive se ejecutó con viewport real `393×852`. El carrito mostró
el producto por encargo, controles, totales y CTA sin cortes; `innerWidth=393`,
`innerHeight=852`, `scrollWidth=393` y `overflow=false`. La revisión de escritorio
también abrió WhatsApp y conservó el carrito al regresar. El check Vercel del PR
público permaneció fallido por acceso externo, pero GitHub permitió el merge y no
era requerido. Vercel, producción y DNS no se tocaron.
