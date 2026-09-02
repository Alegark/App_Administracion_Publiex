# Verificación de staging — F5-B2f PDF bajo demanda

**Fecha de revisión:** 2026-09-01 (hora local; el deploy terminó el 2026-09-02
UTC)
**Entorno:** `https://publiex-admin.publiex.workers.dev` con sesión Cloudflare
Access autenticada
**Commit desplegado:** `431ba718e4dacee3a87c80fc275bafe87a504e45`
**Versión Wrangler:** `be2c24d9-be05-43f0-8066-bc8fe9a05691`

## Preflight y promoción

- El dry-run de Wrangler validó el bundle actual con 35 assets (665.24 KiB,
  102.80 KiB gzip), binding `MEDIA_BUCKET` y scope `staging-private`.
- `wrangler deploy --keep-vars` terminó correctamente; no aplicó migraciones y
  no tocó producción ni Supabase.
- La lista de despliegues confirmó la versión nueva al 100 %. El rollback
  inmediato disponible es `2f041b07-ad20-4e5d-ae10-1815d3906621`.
- Una petición HTTP anónima a `/api/v1/health` recibe el `302` esperado de
  Cloudflare Access; no se infiere comportamiento de la API sin sesión.

## Smoke autenticado

En la sesión del navegador se recorrió Dashboard → Cotizaciones → cotización
sintética `00002` (`F5-B2f Reconciliation Smoke 20260901`) → `Vista previa PDF`.

- El diálogo mostró `Descargar PDF`, `Imprimir / PDF` y `Enviar correo`.
- No apareció `Guardar en documentos`, el panel de documentos ni otro control
  para persistir el PDF.
- El diálogo indicó que las referencias visuales son temporales y no se guardan
  como media del catálogo.
- Al pulsar `Descargar PDF` no quedaron errores ni advertencias en la consola
  del navegador. El runtime de navegador no expuso una ruta local de descarga,
  por lo que esta evidencia no afirma un archivo persistido en disco.
- Con viewport explícito de 393×852, el preview conservó la descarga, no mostró
  controles de persistencia y reportó `scrollWidth === clientWidth`.
- La sección Pedidos se cargó correctamente y mostró estado vacío en Pendientes
  y Todos. No se creó un pedido de negocio únicamente para forzar un smoke de
  recibo.

## Cobertura y límites

La generación de presupuesto y recibo, el bloqueo `410 DOCUMENT_PERSISTENCE_DISABLED`
antes de multipart/R2/Turso y la compatibilidad histórica de lectura/retirada
están cubiertos por `pnpm check` y la evidencia local
`docs/verification/2026-09-01-f5b2f-pdf-on-demand-local.md`. En staging queda
pendiente una llamada autenticada directa al POST bloqueado y un smoke remoto
del recibo con un pedido controlado; ambos requieren un fixture/escritura que
no estaba disponible en esta sesión.
