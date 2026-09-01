# Verificación local — F5-B2f-online (artefactos PDF)

**Fecha:** 2026-08-31  
**Entorno:** rama de integración, ejecución local  
**Alcance:** preparar la persistencia privada de PDFs generados desde los
snapshots inmutables de recibos y presupuestos, sin migrar ni modificar
servicios remotos.

## Resultado

El corte local queda **operativo y verificable** para el contrato, la migración,
el Worker/API, el almacenamiento mediado por R2 y las acciones de la UI.
Cloudflare Access continúa protegiendo las rutas privadas; el navegador nunca
recibe credenciales de Turso/R2 ni la clave interna `r2_key`.

## Cambios cubiertos

- `packages/api-contract/src/document-file-validators.ts` define la respuesta
  segura de `document_files` para `quote` y `receipt`, con estados
  `ready|pending_delete|delete_failed` y validadores estrictos. La respuesta
  pública solo contiene metadatos; `r2_key` y `bucket_scope` permanecen
  internos.
- `packages/api-contract/src/index.ts` publica las rutas tipadas para listar,
  cargar, eliminar y leer el contenido privado de un PDF.
- `apps/api-worker/turso/migrations/0027_document_files.sql` crea la tabla
  aditiva, índices, restricciones de MIME/tamaño/estado y la referencia única
  al objeto R2. La migración está versionada localmente y **no se aplicó a
  Turso remoto**.
- `apps/api-worker/src/document-file-upload.ts` valida multipart, tamaño máximo
  de 5 MiB, firma `%PDF-`, nombre seguro y checksum SHA-256; genera la clave
  `documents/{tipo}/{id}/{fileId}.pdf` en el Worker y elimina el objeto si la
  persistencia de metadata falla.
- `apps/api-worker/src/document-file-repository.ts` comprueba que exista el
  recibo/presupuesto, registra metadata y auditoría dentro de una transacción,
  lista solo archivos activos y marca eliminaciones como tombstones. La
  lectura interna obtiene la clave R2 desde Turso sin exponerla al contrato.
- `apps/api-worker/src/document-file-cleanup.ts` elimina el binario después del
  commit y conserva `pending_delete` o marca `delete_failed` para permitir una
  reconciliación posterior.
- `apps/api-worker/src/index.ts` conecta las rutas privadas:
  `GET/POST /api/v1/documents/{quote|receipt}/{id}/files`,
  `GET .../files/{fileId}/content` y
  `DELETE .../files/{fileId}`. Todas requieren identidad Access, UUID de
  idempotencia para mutaciones y respuestas de error uniformes.
- `apps/admin-ui/src/features/documents/document-files-api.ts` y las vistas de
  recibo/presupuesto generan el PDF desde el snapshot y ofrecen **Guardar en
  documentos**. `DocumentFilesPanel` lista los artefactos guardados, permite
  abrirlos mediante la ruta privada y retirarlos con un diálogo propio de la
  aplicación; muestra carga, vacío, error, éxito y reintento sin usar
  `window.confirm` ni crear binarios definitivos en el navegador.

## Pruebas focales

- Worker: carga/validación/compensación, repositorio, rutas, idempotencia,
  lectura privada, eliminación y autorización: **62 pruebas**.
- UI/cliente: rutas, multipart, recibo, presupuesto y panel de documentos:
  **15 pruebas**.
- Resultado focal: **7 archivos, 77 pruebas aprobadas**.

## Pipeline integrado

`pnpm.cmd check` terminó correctamente el 2026-08-31:

- estructura: 21 rutas requeridas;
- lint y formato: sin errores;
- typecheck: 5 paquetes;
- tests: 64 api-contract, 10 domain, 17 ui, 321 admin-ui y 255 api-worker
  (**667 pruebas**);
- inventario: 2 pruebas;
- build de Vite y Wrangler `--dry-run`: correcto; queda únicamente el warning
  preexistente de chunk JavaScript mayor de 500 kB;
- `scan:bundle`: 3 archivos sin marcadores de secretos.

## Fuera de este corte

No se aplicó `0027` a Turso remoto, no se desplegó Worker, no se copiaron
archivos entre cuentas R2 y no se habilitó producción. La selección de portada
de imágenes y la reconciliación durable de tombstones siguen siendo cortes
separados.

## Próximo gate y rollback

El siguiente paso requiere aprobación operativa separada: aplicar `0027` en la
base de staging aislada, desplegar el Worker correspondiente y ejecutar un smoke
autenticado controlado con un PDF sintético. Si falla, se conserva la versión
remota anterior y se revierten únicamente los registros/objetos ficticios del
smoke; este corte local no ha cambiado ningún servicio externo.
