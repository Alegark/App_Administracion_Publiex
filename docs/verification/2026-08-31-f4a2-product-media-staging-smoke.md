# F4-A2 — smoke remoto de media de producto en staging

**Fecha:** 2026-09-01  
**Entorno:** staging personal (`publiex-admin.publiex.workers.dev`)  
**Alcance:** promoción del Worker administrativo, selector multipart real,
lectura privada de portada, fallback sin portada, diálogo propio de eliminación,
fallos controlados de persistencia y reconciliación programada del fixture.  
**Estado:** subcorte F4-A2 verificado en staging; el gate padre sigue abierto
solo para una indisponibilidad de red/servicio Turso reproducible, el lote o
migración masiva y la política pública de imágenes.

## Actualización del gate remoto autorizado (31 de agosto, UTC 1 de septiembre)

Se repitió el smoke sobre la versión activa `f9b8f550-f701-4d3b-955a-1a0ad259f0f2`
con una pestaña autenticada nueva. El despliegue y el binding remoto siguen
siendo los indicados arriba; no se tocó producción ni se aplicó `0027`.

- El formulario de Banners creó el fixture sintético `F4-A2 Remote Banner
  20260831` (`73665b1d-1a69-4cf4-9d52-20238edb7642`) con enlace `/catalog`.
  La tarjeta mostró estado Activo, posición y acciones esperadas; el panel no
  registró errores ni avisos de consola.
- Se cargó el PNG del build en R2 **remoto** (la primera orden sin `--remote`
  quedó únicamente en el almacén local de Wrangler y se descartó). La clave
  remota de banner fue
  `banners/73665b1d-1a69-4cf4-9d52-20238edb7642/f4a2b1d0-7b26-4c75-9c79-9be5bd9f4a22/logo-publiex-D5QSU-RD.png`.
  Turso registró `image/png`, 39.381 bytes, 71×167 y SHA-256
  `db64c6e4cdbe553751473d8a982bf440948874aedb64898b2d13328f2de434d2`.
  La pestaña Banners renderizó la imagen mediante la ruta privada y el listado
  de Productos renderizó la misma portada con ALT accesible.
- Para el fallo controlado se apuntó temporalmente el banner a un registro
  `ready` cuyo objeto no existía en R2. Una pestaña fresca mostró `Imagen no
  disponible`; después se restauró la asociación al objeto existente. Esto
  acredita el fallback de lectura, no una simulación de fallo de Turso.
- El alta del banner dejó una clave de idempotencia con estado `completed` en
  Turso. No se pudo repetir la misma clave desde el navegador porque el
  controlador de multipart agotó el evento `filechooser`; por tanto la
  idempotencia y la compensación remotas de la carga siguen acreditadas solo
  por las pruebas del Worker/locales.
- Se retiraron el banner, sus tres registros de media temporales, la relación
  de producto creada para el smoke, auditoría sintética, clave de idempotencia
  y las dos claves R2 remotas de esta actualización. Las comprobaciones por ID
  devolvieron cero filas y `r2 object get --remote` confirmó las claves ausentes.
  Permanecen sin tocar cuatro objetos `pending_delete` y dos productos de
  smoke preexistentes de sesiones anteriores; borrarlos requeriría una
  autorización de limpieza más amplia porque no fueron creados en este corte.

## Selector multipart real y reconciliación programada (1 de septiembre UTC)

Con la pestaña autenticada de staging se abrió el editor del producto sintético
`F4A2 Smoke Product 20260831` (`d01fa910-ab6c-42c3-ab54-43b0369b8049`) y se
seleccionó el PNG del build mediante el selector de archivos real. El evento
`filechooser` aceptó el archivo con `multiple=false`; no se escribieron claves
R2 desde el navegador.

- La UI mostró la vista previa con `<img alt="Vista previa de
  logo-publiex-D5QSU-RD.png">`, dimensiones y tamaño del archivo, y el toast
  `Imagen subida y asociada al producto.`
- Turso registró la media `fcf2570b-2026-4f58-8a35-02a50b070bdb` en scope
  `staging-private`, con la clave generada por el Worker
  `products/d01fa910-ab6c-42c3-ab54-43b0369b8049/fcf2570b-2026-4f58-8a35-02a50b070bdb/logo-publiex-D5QSU-RD.png`.
- `Eliminar` abrió el diálogo propio `Eliminar imagen` con `Cancelar` y
  `Eliminar imagen`; no se abrió un diálogo nativo del navegador. La
  confirmación mostró `Imagen eliminada del producto.` y dejó el tombstone
  `pending_delete` para reconciliación.
- La clave R2 desapareció tras la eliminación. Después del smoke se borraron
  únicamente la relación, la media, las dos auditorías de media y las tres
  claves de idempotencia de este fixture. Turso confirmó cero filas residuales
  para esos IDs; los cuatro tombstones preexistentes (1 `private`, 3
  `staging-private`) permanecieron intactos.

Para probar el reconciliador sin esperar una ventana de cinco minutos se publicó
temporalmente el Worker `ba54c383-f7f2-478b-bb2d-6daa4672c879` con cron
`* * * * *` y `MEDIA_BUCKET_SCOPE=staging-reconcile-test`. Un tombstone y su
objeto R2 sintéticos produjeron en el tail remoto:
`media_reconciliation`, `scanned=1`, `completed=1`, `failed=0`, `deferred=0`.
El objeto quedó ausente en R2 y el tombstone se conservó hasta completar la
verificación. Luego se restauró el Worker `5cb23f2a-ad3e-4901-9bb1-b072b1aeb620`
con cron `*/5 * * * *` y scope `staging-private`; no se alteró producción.

Las pruebas focales locales del mismo código cubren lote acotado y orden
estable, aislamiento por scope, reintento de `delete_failed`, ausencia de
binding y captura de un transporte Turso fallido (6 tests en 2 archivos). La
configuración de Turso disponible no expone un bloqueo seguro de lecturas o
escrituras, por lo que no se simuló una caída de red del servicio remoto.

## Evidencia previa de Turso remoto e idempotencia (1 de septiembre UTC)

Este bloque conserva la ejecución realizada antes de disponer del selector
multipart operativo; el estado final del gate se describe en la sección
anterior.

Con autorización explícita se ejecutó un smoke acotado contra la conexión real
de `publiex-admin-staging-v2`, usando el handler local y un producto sintético
preexistente como contenedor de prueba. El fallo se inyectó únicamente en el
adaptador de persistencia antes del `INSERT` de metadata, sin degradar el
Worker publicado ni cambiar la configuración de Turso.

- La primera carga multipart recibió `503`; el store de archivos registró el
  `put` seguido de su `delete` compensatorio.
- La consulta remota posterior devolvió cero filas de media, relación y clave
  de idempotencia: no quedó metadata huérfana.
- Al reintentar con la misma clave UUID y el adaptador habilitado, la carga
  terminó con una sola media `ready` y una clave `completed`.
- La repetición exacta de la misma petición devolvió la media existente sin un
  segundo `put`, demostrando replay idempotente.
- Se eliminaron únicamente la media, relación, auditoría y clave del fixture;
  la comprobación final devolvió cero filas sintéticas.

La prueba confirma el comportamiento de compensación e idempotencia del código
con una transacción Turso remota. No simula una caída dentro del servicio Turso
ni sustituye la carga desde el selector real del navegador; esos dos casos
siguen abiertos para el gate completo.

### Variante previa: error de restricción devuelto por Turso (1 de septiembre UTC)

Se repitió el flujo con una colisión de clave primaria controlada en
`media_objects`, usando una conexión real a `publiex-admin-staging-v2`. Turso
devolvió el error de restricción durante la transacción después del `put` del
archivo; el handler respondió `503`, ejecutó el `delete` compensatorio y la
consulta remota confirmó cero filas de media, relación e idempotencia del
fixture. Al liberar la colisión, el reintento con la misma clave creó una sola
media `ready` y quedó `completed`; la repetición exacta respondió con la misma
media sin un segundo `put`. La limpieza final volvió a cero filas sintéticas.

Esta variante acredita un fallo real devuelto por Turso y el rollback/replay del
handler. No simula una caída de red o indisponibilidad interna del servicio
Turso, ni sustituye el selector multipart real del navegador; esos casos y la
reconciliación de `delete_failed` siguen abiertos para el gate completo.

## Release y rollback

- `apps/admin-ui` se compiló con Vite: 1.813 módulos transformados, 35 assets,
  668.33 KiB sin comprimir (102.09 KiB gzip). El warning de chunk JavaScript
  mayor de 500 KiB ya existía y no bloqueó el build.
- `wrangler deploy --dry-run --keep-vars` confirmó los bindings
  `MEDIA_BUCKET` (`publiex-admin-staging-private`), `ASSETS` y
  `MEDIA_BUCKET_SCOPE=staging-private`.
- Se publicó únicamente `publiex-admin` en staging, sin `--env production`,
  para el smoke inicial (`f9b8f550-f701-4d3b-955a-1a0ad259f0f2`), el cron
  aislado (`ba54c383-f7f2-478b-bb2d-6daa4672c879`) y la restauración final
  (`5cb23f2a-ad3e-4901-9bb1-b072b1aeb620`, mensaje `F4-A2 restore staging
  reconciliation schedule 2026-09-01`) y, tras el ajuste de lint, la versión
  activa final `f1810700-756f-4e36-b928-31d15044b1b0` (mensaje `F4-A2
  reconciler lint fix 2026-09-01`). La versión activa quedó con cron
  `*/5 * * * *` y scope `staging-private`.
- La versión anterior quedó disponible para rollback:
  `5cb23f2a-ad3e-4901-9bb1-b072b1aeb620`, seguida de
  `f97215f3-f666-47f2-b57b-43cd8281ac96` y la anterior del smoke inicial,
  `e7cb5b69-49f4-4a12-8873-f5defa1088b8`.
- Se activó `delete_protection=true` en `publiex-admin-staging-v2` y en la
  base histórica `publiex-admin-staging`; `block_reads` y `block_writes`
  permanecen desactivados.
- No se aplicó la migración `0027`, no se modificaron producción, Supabase, la
  web pública ni secretos.

## Fixture sintético

Se creó en el panel, sin datos personales, el producto `F4A2 Media Smoke
20260831` (`ab49e50d-b3d2-472a-9444-dc4ee372b2ae`). La carga del selector de
archivos no expuso un evento automatizable en esta sesión. Se probó el flujo
documentado con `waitForEvent("filechooser")` sobre el `input[type="file"]`; el
evento agotó su timeout antes de aceptar el archivo, por lo que no se emitió
ninguna solicitud de subida desde el navegador. Para no bloquear el smoke se
usó el PNG del propio build (`logo-publiex.png`) y se enlazó mediante las
mismas tablas/clave que consume el Worker:

- media: `5704bd7b-38eb-4dfa-b2b0-6270ade1b29d`;
- clave R2: `products/ab49e50d-b3d2-472a-9444-dc4ee372b2ae/5704bd7b-38eb-4dfa-b2b0-6270ade1b29d/logo-publiex.png`;
- `image/png`, 39.381 bytes, 71×167;
- SHA-256 del objeto y de Turso:
  `db64c6e4cdbe553751473d8a982bf440948874aedb64898b2d13328f2de434d2`;
- ALT: `Logo sintético para prueba de portada en staging`.

El alta directa del fixture no sustituye la prueba multipart del editor; solo
permite aislar la lectura privada y el ciclo visual. La prueba multipart desde
el selector queda pendiente de una sesión/navegador que entregue
`filechooser`.

## Evidencia de UI autenticada

Tras recargar `/products` con la versión `f9b8f550…`:

1. La tarjeta del fixture incluyó una `<img>` con el ALT sintético y la ruta
   privada `/api/v1/products/ab49e50d-b3d2-472a-9444-dc4ee372b2ae/media/5704bd7b-38eb-4dfa-b2b0-6270ade1b29d/content`.
   `downloadMedia` terminó correctamente y no se registraron errores o avisos
   de consola.
2. Las otras dos tarjetas (`F4A2 Smoke Product 20260831` y `Smoke R2 Product`)
   mostraron el fallback accesible de producto sin portada.
3. En el editor, `Eliminar` abrió un diálogo con rol `dialog` y nombre
   `Eliminar imagen`, con el nombre del archivo, botones `Cancelar` y
   `Eliminar imagen`. `getJsDialog()` no encontró diálogo nativo del navegador;
   se canceló la operación y no se borró desde la UI.

La comprobación responsive con viewport solicitado de 393×852 no produjo
overflow horizontal (`scrollWidth` igual al ancho disponible) y no registró
errores o avisos de consola. Después se restauró el viewport normal del
navegador. El fixture ya estaba limpio durante esta comprobación, por lo que las
dos tarjetas originales mostraron únicamente el fallback.

## Reconciliación y limpieza

- Se descargó el objeto desde R2 antes de limpiar. Tamaño, dimensiones y
  SHA-256 coincidieron con los metadatos de Turso.
- Se borró únicamente la clave sintética indicada y la lectura posterior de R2
  devolvió `The specified key does not exist`.
- Se eliminaron únicamente la relación `product_media`, el registro
  `media_objects`, la auditoría sintética y el producto con los IDs anteriores.
- Comprobación final en Turso: `fixture_product=0`, `fixture_media=0`,
  `fixture_relation=0`, `fixture_audit=0`, `ready_media=0` y
  `product_relations=4`, igual que antes del fixture.
- La UI recargada volvió a mostrar solo las dos tarjetas originales, ambas con
  fallback, sin el nombre del fixture y sin errores de consola.

## Verificación del árbol después del smoke

El pipeline `pnpm check` se ejecutó completo después de actualizar la evidencia:

- estructura, lint, formato y TypeScript: correctos;
- pruebas: 64 de `api-contract`, 10 de `domain`, 19 de `ui`, 327 de
  `admin-ui`, 261 de `api-worker` y 2 del manifest (683 en total);
- build de Vite y dry-run de Wrangler: correctos;
- escaneo del bundle: 3 archivos revisados, sin marcadores de secretos.

El build conserva el warning informativo del chunk JavaScript mayor de 500 KiB;
no bloquea el gate y queda como mejora de rendimiento posterior.

## Límites del gate

Este resultado acredita la promoción del bundle actual, la carga multipart desde
el selector real, la lectura privada R2, la representación de portada/fallback
de producto y banner, los diálogos propios de eliminación, la compensación/replay
idempotente con fallos controlados y la reconciliación durable programada con
filtro de scope. No acredita una caída de red/indisponibilidad interna del
servicio Turso, el lote o migración masiva ni la política pública de imágenes;
esas decisiones mantienen F4-A2 abierto para el siguiente gate operativo.
