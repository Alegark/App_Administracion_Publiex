# Verificación local — F5-B2f PDF bajo demanda

**Fecha:** 2026-09-01
**Entorno:** rama `codex/f5b2f-pdf-on-demand`, sin deploy remoto
**Alcance:** detener nuevas cargas de PDFs generados, retirar la experiencia de
persistencia del preview y conservar la compatibilidad de lectura/retirada para
artefactos históricos.

## Cambios verificados

- `QuotePreview` y `ReceiptPreview` generan y descargan el PDF desde el
  snapshot mediante `downloadQuotePdf`/`downloadReceiptPdf`; mantienen
  impresión, estado `Generando PDF…`, manejo accesible de errores y referencias
  visuales temporales.
- Se retiraron del preview `Guardar en documentos`, el panel de documentos y
  el cliente UI que subía/listaba/borraba archivos.
- El Worker devuelve `410 DOCUMENT_PERSISTENCE_DISABLED` para POST autenticado
  de nuevas cargas antes de leer multipart, usar idempotencia, escribir Turso o
  llamar R2. Las rutas históricas GET, contenido y DELETE siguen cubiertas.
- La migración `0027_document_files` y los módulos de reconciliación no se
  eliminaron ni se ejecutaron operaciones remotas.

## Verificación ejecutada

- `pnpm --filter @publiex/api-contract test -- src/index.test.ts`: aprobado.
- `pnpm --filter @publiex/api-worker test -- src/index.test.ts`: aprobado.
- `pnpm --filter @publiex/admin-ui test -- src/features/orders/OrderDetailPage.test.tsx src/features/quotes/QuoteDetailPage.test.tsx`: aprobado.
- `pnpm --filter @publiex/admin-ui typecheck`: aprobado.
- `pnpm check`: aprobado. La ejecución completó estructura (21 rutas), lint,
  formato, typecheck, 64 pruebas de contrato, 10 de dominio, 19 de UI, 323 de
  admin-ui, 270 del Worker, manifest, build, dry-run de Wrangler y escaneo de
  bundle. El dry-run mostró el aviso preexistente `EROFS` al intentar escribir
  el log local de Wrangler y terminó sin realizar escrituras remotas; Vite
  mantuvo únicamente el warning preexistente de chunk mayor de 500 kB.
- `git diff --check`: aprobado.

## Límites y rollback

No se hicieron migraciones, deploys, purga de R2/Turso ni cambios en
producción. El smoke remoto histórico de F5-B2f-online permanece como evidencia
fechada del comportamiento anterior; esta decisión no borra sus recursos. El
rollback local consiste en revertir los commits del corte sin restaurar datos.
