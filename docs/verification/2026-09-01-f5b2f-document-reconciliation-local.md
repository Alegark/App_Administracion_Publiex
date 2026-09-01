# Verificación local — F5-B2f reconciliación de tombstones PDF

**Fecha:** 2026-09-01
**Entorno:** rama `codex/f5b2f-document-reconciliation`, sin servicios remotos
**Alcance:** reconciliar localmente los `document_files` retirados en Turso
simulado y eliminar sus objetos mediante un store R2 inyectado.

## Resultado

El complemento local queda operativo y verificable para la limpieza durable de
artefactos PDF. Reutiliza los estados ya creados por `0027_document_files.sql`
sin añadir migraciones ni cambiar el contrato HTTP. El Worker selecciona solo
tombstones `pending_delete|delete_failed` del `MEDIA_BUCKET_SCOPE` activo, en
orden estable `updated_at ASC, id ASC`, con un lote máximo de 25 por defecto y
100 como techo de pruebas.

## Cambios cubiertos

- `apps/api-worker/src/document-file-cleanup.ts` expone el selector y el
  reconciliador por lote, mantiene `r2_key` dentro del Worker, reintenta
  `delete_failed` como `pending_delete` y conserva el tombstone después de un
  `R2.delete` exitoso para auditoría.
- `apps/api-worker/src/index.ts` añade el wrapper programado con executor, store
  y clock inyectables. El evento `scheduled` ejecuta en paralelo la limpieza de
  media y de documentos; la prueba del handler confirma que ambos quedan
  encolados y cada wrapper captura su propia caída de transporte.
- Los tests de SQLite cubren scope ajeno, orden/límite, fila `ready` intacta,
  fallo R2 y reintento, binding ausente (`deferred`) y validación del scope.
  Los tests del wrapper cubren skip, resumen exitoso y fallo de Turso sin
  rechazo no manejado.

## Verificación ejecutada

- `pnpm verify:structure`: 21 rutas requeridas presentes.
- `pnpm lint` y `pnpm format:check`: aprobados.
- `pnpm typecheck`: los 5 paquetes con TypeScript, aprobados.
- `pnpm test`: 64 pruebas de `api-contract`, 10 de `domain`, 19 de `ui`, 327
  de `admin-ui` y 270 del Worker; **690 pruebas del workspace aprobadas**.
- `pnpm test:inventory`: suite del manifest aprobada.
- `pnpm build`: Vite transformó 1813 módulos; el dry-run de Wrangler leyó 35
  assets y mostró los bindings esperados (`MEDIA_BUCKET`, `ASSETS` y
  `MEDIA_BUCKET_SCOPE=staging-private`). El warning de chunk JavaScript mayor
  de 500 kB permanece preexistente. En este sandbox Wrangler también mostró
  un aviso `EROFS` al intentar escribir su log local; el dry-run terminó y no
  realizó ninguna escritura remota.
- `pnpm scan:bundle`: 3 archivos sin marcadores de secretos.
- `git diff --check`: sin errores de whitespace.

## Límites y rollback

No se ejecutaron Wrangler deploy, migraciones remotas, lecturas/escrituras en
Turso Cloud, operaciones R2, staging, producción ni cambios en la web pública.
El smoke remoto del cron sigue siendo un gate separado. El rollback local es
revertir el reconciliador de documentos, su wrapper programado, sus pruebas y
esta documentación; `0027_document_files.sql`, sus filas y cualquier objeto
remoto permanecen intactos.
