# Verificación de staging — F5-B2f-online (artefactos PDF)

**Fecha:** 2026-09-01  
**Entorno:** `publiex-admin-staging-v2` + `publiex-admin.publiex.workers.dev`  
**Alcance:** aplicar la migración `0027`, publicar el Worker que media PDFs
privados en R2 y comprobar el flujo autenticado con un fixture sintético.

## Cambios operativos autorizados

- Se aplicó la migración aditiva `0027_document_files.sql` en Turso staging.
  El plan posterior quedó con `0001`–`0027` aplicadas y sin migraciones
  pendientes. La tabla `document_files` quedó disponible; no se alteraron
  tablas de producción ni la web pública.
- Se desplegó el Worker `publiex-admin` con la configuración existente de
  Static Assets, Access, R2 y `MEDIA_BUCKET_SCOPE=staging-private`.
  Versión publicada: `2af8c578-05b1-42df-b1c6-058f9effdb7f`. El cron conservó
  `*/5 * * * *` y el bucket fue `publiex-admin-staging-private`.

## Smoke autenticado

1. Se creó una cotización sintética con contacto y productos de smoke; no se
   usaron datos personales reales.
2. Desde `Vista previa del presupuesto` se ejecutó **Guardar en documentos**.
   La UI mostró `PDF guardado en documentos`, listó `presupuesto-00001.pdf` en
   estado `Disponible` y mantuvo el `r2_key` fuera del DOM/contrato público.
3. El enlace privado `Abrir PDF` se abrió en una pestaña autenticada del mismo
   origen. El visor reconoció la respuesta como contenido PDF; el objeto remoto
   se descargó con Wrangler y coincidió con la metadata de Turso: **56 861
   bytes**, `application/pdf` y SHA-256
   `b69bd749b17f8c080a664b1375c20ae70608d70d9750f76de927690b95598005`.
4. Se pulsó **Retirar** y apareció el diálogo propio `Retirar documento`.
   Tras confirmar, el panel mostró `Todavía no hay PDFs guardados` y un toast
   `Documento retirado.`. Turso registró temporalmente el tombstone
   `pending_delete` y R2 confirmó que la clave ya no existía.
5. Se eliminaron únicamente el quote, líneas, evento, auditoría, claves de
   idempotencia y metadata creados por este fixture. Las consultas posteriores
   devolvieron cero filas para cada identificador; al recargar `/quotes` la UI
   mostró `0 abiertas`.

## Resultado y límites

- **Aprobado:** migración remota, despliegue, sesión Access, multipart generado
  por la UI, persistencia Turso/R2, lectura privada, checksum, eliminación
  coordinada y confirmación propia de la aplicación.
- La suite local previa permanece en verde: 683 comprobaciones integradas
  (681 workspace + 2 manifest), lint, formato, typecheck, build, dry-run de
  Wrangler, escaneo de bundle y estructura.
- Este smoke no migra archivos históricos, no toca producción, no cambia la web
  pública y no prueba un apagón real de Turso ni una migración masiva de R2.
  La reconciliación durable de tombstones de documentos y la selección remota
  de portada son gates posteriores.

## Rollback

La migración es aditiva y no se deshace con un `DROP`. Ante un fallo del Worker
se conserva la base staging y se restaura la versión anterior con Wrangler. Los
datos sintéticos ya fueron retirados por identificador exacto; no se eliminaron
fixtures preexistentes ni recursos de rollback.
