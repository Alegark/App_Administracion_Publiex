# Verificación local — F4-A2, contención de transporte Turso

**Fecha:** 2026-09-02
**Entorno:** `App_Administracion_Publiex`, sin cambios remotos

## Alcance

Se verificó que los reconciliadores programados de media y de documentos PDF
contienen un fallo de transporte de Turso sin propagar una excepción al evento
del cron. El fallo queda registrado con un evento técnico allowlisted para que
la siguiente ejecución pueda reintentar el lote y no se confunda con un éxito.

La prueba usa un ejecutor inyectado que responde `transport unavailable`. No
simula una caída real de red o del servicio remoto, no toca datos de staging y
no cambia la política de lote, scope ni retención.

## Evidencia

- `apps/api-worker/src/media-reconciliation-schedule.test.ts` comprueba la
  captura del transporte no disponible y el evento `media_reconciliation_failed`.
- `apps/api-worker/src/document-reconciliation-schedule.test.ts` comprueba la
  captura del transporte no disponible y el evento
  `document_reconciliation_failed`.
- La prueba focal ejecuta 6 casos en total (2 de media y 4 de documentos):

  `pnpm --filter @publiex/api-worker exec vitest run src/media-reconciliation-schedule.test.ts src/document-reconciliation-schedule.test.ts`

La cobertura local cierra la contención del error; una caída real, el lote o la
migración masiva de archivos y la política pública de imágenes siguen siendo
gates operativos separados.

## Rollback

Revertir el commit restaura únicamente el texto del roadmap y esta evidencia;
no hay código, datos, servicios ni despliegues que revertir.
