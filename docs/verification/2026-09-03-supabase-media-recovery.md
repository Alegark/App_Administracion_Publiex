# Recuperación acotada de media de staging — 2026-09-03

**Entorno:** cuenta personal de staging (`publiex-admin-staging-v2` y
`publiex-admin-staging-private`).  
**Alcance:** recuperar binarios disponibles y restaurar únicamente los
registros sintéticos que habían quedado como `pending_delete`. No se modificó
producción, la web pública ni el almacenamiento de Supabase.

## Inventario de la fuente

- El snapshot `migration-staging/snapshot-2026-08-13` contiene 77 referencias
  de imágenes de productos y un banner, pero no contiene los bytes.
- Se descargaron desde las URLs públicas de Supabase 68 objetos: 67 imágenes
  de productos y un banner. Los archivos quedaron en el directorio local
  ignorado `migration-staging/supabase-recovery-2026-09-04/` junto con
  `recovery-report.json`.
- Diez referencias devuelven HTTP 400 con cuerpo `NoSuchKey`. Una consulta de
  solo lectura a `storage.objects` confirmó que esos diez nombres ya no existen
  en el proyecto fuente. No se inventaron reemplazos.
- El tamaño de cada uno de los 68 objetos descargados coincide con el tamaño
  registrado en `storage-objects.json`. El manifiesto reproducible se guardó
  como `manifest.json` en el directorio de recuperación; todavía no es un lote
  ejecutable porque falta el mapping explícito hacia productos Turso reales.

## Restauración puntual de los fixtures

La auditoría de `publiex-admin-staging-v2` mostró cuatro medias sintéticas con
`status = 'pending_delete'` y sus objetos R2 ausentes. Se restauraron con los
archivos locales originales, sin tocar otros registros:

| Producto sintético | Media | Archivo | Bytes | SHA-256 |
| --- | --- | --- | ---: | --- |
| `Smoke R2 Product` | `bd485128-bcfc-4827-8f30-0a22e82960e2` | `Escalera Acrilica.png` | 126809 | `19b8ddbb780b25552b27dd6035ce10396c29a732a798aa823c0c2cebb2e15630` |
| `Smoke R2 Product` | `98d40bb2-ff82-4962-a507-75b732864426` | `Sin-título-2.png` | 396696 | `f876daff637aaa4a711d3dd2dec5ee94c3def55ea70afa86bc51dc3e02ca056f` |
| `F4A2 Smoke Product 20260831` | `228010c8-76a8-4acd-af72-c4e1f24b5b7f` | `Escalera Acrilica.png` | 126809 | `19b8ddbb780b25552b27dd6035ce10396c29a732a798aa823c0c2cebb2e15630` |
| `F4A2 Smoke Product 20260831` | `f4a2c1d0-7b26-4c75-9c79-9be5bd9f4a21` | `publiex-symbol.png` | 39381 | `db64c6e4cdbe553751473d8a982bf440948874aedb64898b2d13328f2de434d2` |

Las claves R2 se conservaron exactamente bajo `products/<product_id>/<media_id>/`.
Los cuatro registros de `media_objects` volvieron a `ready`, con
`deleted_at = NULL` y `bucket_scope = 'staging-private'`; las imágenes
`Escalera Acrilica.png` quedaron como portada de cada fixture. Se agregaron
eventos de auditoría `restore` con el actor técnico `codex-media-recovery`.

## Verificación y límites

- `wrangler r2 object get --remote` recuperó las cuatro claves; el SHA-256 de
  cada descarga coincidió con el archivo local original.
- Turso confirmó las cuatro medias en estado `ready`, sin tombstone y con sus
  relaciones de producto.
- El smoke visual remoto autenticado se completó en Edge el 2026-09-04:
  `/products` mostró las dos tarjetas sintéticas con sus portadas privadas.
  Ambas etiquetas `<img>` apuntaron a `/api/v1/products/<id>/media/<id>/content`
  y cargaron con `naturalWidth=920` y `naturalHeight=704`. No hubo errores de
  la aplicación; los avisos registrados pertenecen a una extensión del
  navegador (`chrome-extension://.../share-modal.js`).
- La restauración no resuelve las diez imágenes históricas ausentes ni ejecuta
  la migración masiva. Para ese siguiente corte hacen falta sus archivos de
  reemplazo y un mapping explícito de productos/keys/sha256; los 36 productos
  del snapshot aún no están importados en Turso staging.

## Rollback

No se requiere rollback para la recuperación local. Si se decide retirar los
fixtures restaurados, debe hacerse como una limpieza staging explícita mediante
el flujo administrativo o una operación remota autorizada; no se ejecutó esa
limpieza en este corte.
