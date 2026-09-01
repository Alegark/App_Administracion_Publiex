# F4-A2b — Lectura privada y vista previa de imágenes

Fecha: 2026-08-30  
Alcance: implementación y verificación local; el despliegue de staging se
documenta por separado en `2026-08-30-f4a2-r2-live-smoke.md`.

## Causa corregida

La carga multipart y los metadatos funcionaban, pero el editor siempre mostraba
`ImageOff`. No existía un contrato ni una ruta privada que resolviera el
`r2_key` en el Worker y entregara el objeto al navegador.

## Implementación

- Contrato `GET /api/v1/products/{product_id}/media/{media_id}/content` con
  segmentos codificados.
- Ruta protegida por Cloudflare Access y por la relación activa producto-imagen.
- Lectura de R2 exclusivamente server-side; el navegador no recibe `r2_key` ni
  credenciales del bucket.
- Respuesta con MIME persistido, `Content-Length`, ETag opcional,
  `X-Content-Type-Options: nosniff` y `Cache-Control: private, max-age=300`.
- Vista previa real con `<img>`, `loading="lazy"`, `decoding="async"`, texto ALT
  guardado y fallback accesible cuando el binario no puede mostrarse.

## Verificación

- Prueba roja previa: Worker sin `MediaObjectReader` y UI sin
  `ProductMediaPreview`.
- Contrato focal: 26 pruebas aprobadas.
- Worker focal: 49 pruebas aprobadas, incluyendo autenticación, pertenencia,
  lectura binaria, MIME, caché privada, ETag y 404 sin consultar R2.
- UI focal: 4 pruebas aprobadas entre la vista previa y el cliente de medios.
- `pnpm.cmd check`: estructura, lint, formato, TypeScript, 635 pruebas del
  workspace más 2 del manifest de inventario (637 en total), build,
  dry-run de Wrangler y escaneo del bundle aprobados.
- Detector Impeccable sobre el componente y su CSS: sin hallazgos.
- Smoke remoto posterior al despliegue: el producto sintético conserva
  `Escalera Acrilica.png`; el editor autenticado muestra un `<img>` con
  `naturalWidth=920`, `naturalHeight=704`, `complete=true`, `loading=lazy` y
  cero placeholders. La consola no registró errores ni avisos.

## Límite y rollback

No se cambió esquema, datos, bucket, secretos, política pública ni web pública.
El rollback del código consiste en retirar el endpoint de contenido, el lector
R2 y el componente de vista previa; el rollback de staging es volver a la
versión Worker anterior mediante Wrangler. La prueba no altera productos ajenos
ni objetos binarios existentes.
