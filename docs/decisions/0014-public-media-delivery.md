# ADR 0014 — Entrega pública de imágenes mediante R2 privado

**Estado:** aceptada 2026-09-08  
**Ámbito:** web pública y administrativo de staging; producción requiere
recrear la configuración en la cuenta empresarial.

## Contexto

El catálogo público necesita dejar de depender únicamente de placeholders,
pero el navegador no puede conocer claves R2 ni acceder directamente al
bucket. El administrativo ya escribe y limpia media en un bucket privado por
entorno, y el catálogo público debe poder leer únicamente imágenes asociadas a
registros que realmente están activos y visibles en web.

## Decisión

- Cada entorno usa un bucket R2 privado compartido por sus dos Workers. En
  staging el bucket es `publiex-admin-staging-private`.
- El Worker público expone solo `GET` same-origin bajo
  `/api/v1/catalog/media/products/:productId/:mediaId` y
  `/api/v1/catalog/media/banners/:bannerId/:mediaId`.
- Antes de leer R2, el Worker valida en Turso la entidad pública, el vínculo de
  media, `status = 'ready'`, `deleted_at IS NULL` y el `bucket_scope` esperado.
  Nunca devuelve `r2_key`.
- La respuesta permite únicamente MIME de imagen ya aceptados por la carga,
  usa el checksum SHA-256 como `ETag`, soporta `If-None-Match`/`304` y aplica
  caché pública al proxy same-origin.
- El Worker administrativo conserva la escritura, reemplazo, retirada,
  compensación, reconciliación y migración. El bucket no se enumera desde la
  web pública.
- No se introduce transcodificación, variantes ni URLs públicas de R2 en este
  corte. Los originales se sirven primero; optimización y variantes quedan
  como decisión posterior si los datos reales lo justifican.

## Consecuencias y límites

La topología evita duplicar objetos y mantiene las claves privadas en el
servidor, pero exige que ambos Workers reciban el binding correcto por
entorno. El staging actual tiene objetos sintéticos y una base sanitizada sin
productos públicos; la copia de inventario y los diez originales faltantes no
se resuelven con este ADR. La migración masiva, producción, DNS y cutover
continúan siendo gates separados.

## Rollback

Retirar la configuración/versión del Worker público y volver a la versión
anterior conserva los placeholders y no toca el Worker administrativo, Turso,
los objetos R2, Vercel, Supabase ni DNS. En staging, la versión anterior
registrada antes del corte fue `287dce32-4f4a-4399-ae6c-4809d551b9ad`.
