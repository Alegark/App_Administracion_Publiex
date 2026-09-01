# F4-A2 — Carga de imágenes de producto: corte local

Fecha: 2026-08-29  
Entorno: repositorio local; no desplegado

## Implementado

- El cliente de Productos envía una imagen como `multipart/form-data` al
  endpoint privado existente, con `Idempotency-Key` UUID y sin fijar el header
  `Content-Type` manualmente.
- El editor muestra selector de archivo, acción de subida, estado ocupado y
  formatos/tamaño permitidos (AVIF, GIF, JPEG, PNG, WebP; hasta 5 MiB).
- La respuesta reutiliza la lista vigente de medios y conserva las acciones de
  portada, orden, ALT y borrado lógico.
- Se añadió una prueba del cliente para multipart, idempotencia y metadatos del
  archivo.

## Verificación

- `pnpm.cmd --filter @publiex/admin-ui test -- product-media-api`: 290 tests
  pasaron en 54 archivos.
- `pnpm.cmd --filter @publiex/admin-ui typecheck`: pasó.
- `pnpm.cmd exec prettier --write ...` y `git diff --check`: pasaron.

## Pendiente remoto

El endpoint Worker ya acepta el binding `MEDIA_BUCKET`, pero el bucket R2 de
staging aún no se pudo aprovisionar: la cuenta Cloudflare devuelve el error
10042 (`Please enable R2 through the Cloudflare Dashboard`). Por eso este corte
no modifica `wrangler.jsonc`, no crea bindings, no despliega ni sube archivos.
Al habilitar R2 se continuará con el bucket privado de staging, el binding y el
smoke de una imagen ficticia; producción y Supabase permanecen intactos.
