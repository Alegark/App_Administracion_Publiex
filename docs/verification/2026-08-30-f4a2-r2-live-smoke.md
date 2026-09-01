# F4-A2 — Despliegue de staging y smoke R2

Fecha: 2026-08-30  
Entorno: staging de la cuenta personal; no se tocó producción.

## Worker y autenticación

- Worker: `publiex-admin.publiex.workers.dev`.
- Versión desplegada: `8adf1a7d-cbd3-436a-8c81-15e31822e419`.
- Cloudflare Access permaneció activo.
- Con una sesión autenticada, `GET /api/v1/health` respondió `200` con el
  estado JSON `service=publiex-admin`, `status=ok` y un `request_id` efímero.

## Roundtrip directo en R2

Se usó únicamente la imagen sintética de referencia
`docs/references/brand/publiex-symbol.png`:

| Comprobación | Resultado |
|---|---|
| Bucket | `publiex-admin-staging-private` |
| Clave temporal | `smoke/f4a2/570d1c91-4880-4e8d-a152-69117e8546a8-publiex-symbol.png` |
| Content-Type | `image/png` |
| Bytes de origen | `39 381` |
| Bytes recuperados | `39 381` |
| SHA-256 origen | `DB64C6E4CDBE553751473D8A982BF440948874AEDB64898B2D13328F2DE434D2` |
| SHA-256 recuperado | `DB64C6E4CDBE553751473D8A982BF440948874AEDB64898B2D13328F2DE434D2` |
| Limpieza | objeto remoto y archivo temporal local eliminados |

El roundtrip confirma acceso real al bucket desde Wrangler y la integridad del
binario. No se guardó Base64 ni se tocaron objetos existentes.

## Datos sintéticos y límite de la prueba

Para confirmar la sesión y la pantalla de catálogo se creó temporalmente una
categoría `Smoke R2` (`smoke-r2`) y un producto interno `Smoke R2 Product`
(`smoke-r2-product`, precio base USD 1.00). Ambos quedaron **inactivos** al
finalizar la prueba; no se modificaron registros ajenos.

Después, el dueño completó manualmente la selección y carga autenticada de
`Escalera Acrilica.png`. El editor volvió a listar el archivo con dimensiones
`920 × 704`, tamaño `124 KB` y estado de portada. Esto confirma remotamente el
POST multipart mediado y la persistencia consultable de `media_objects` y
`product_media` para ese producto sintético.

La versión `8adf1a7d-cbd3-436a-8c81-15e31822e419` ya incluye la ruta privada de
lectura de F4-A2b. En una sesión autenticada, el editor de `Smoke R2 Product`
mostró un único `<img>` apuntando a
`/api/v1/products/{productId}/media/{mediaId}/content`, con
`naturalWidth=920`, `naturalHeight=704`, `complete=true`, `loading=lazy` y sin
placeholders. No hubo errores ni avisos en la consola del navegador. El
viewport móvil `393x852` no presentó overflow horizontal; el smoke de escritorio
también se ejecutó en `1280x720`.

Esto confirma la lectura privada y la vista previa remota del binario ya
persistido. La compensación ante fallo entre R2 y Turso, la reejecución
idempotente provocada y la carga/migración de banners continúan cubiertas por
pruebas locales o cortes posteriores; no se provocaron fallos destructivos en
staging.
