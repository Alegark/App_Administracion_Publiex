# Verificación MKT-A1b — API y cliente de campañas

Fecha: 2026-08-22

## Alcance verificado

- Rutas privadas `/api/v1/marketing/campaigns` y detalle codificado.
- Lista, detalle, alta y edición de campañas en borrador.
- Access y Turso obligatorios antes de operar.
- Idempotencia UUID en alta/edición, `ETag` y `If-Match`.
- Respuestas y errores uniformes sin SQL ni PII.
- Cliente TypeScript con validación estricta de envelopes y error de actualización
  tipado.

## Revisión

Luna Max aprobó autenticación, orden de rutas, scopes y payload de idempotencia,
revisión, codificación de IDs, errores seguros, validadores y cliente. No hubo
hallazgos críticos, altos o medios ni cambios del revisor.

## Evidencia local

`pnpm.cmd check` aprobó:

- 21 rutas de estructura;
- lint con 0 errores y 1 warning preexistente de Fast Refresh;
- formato y typecheck;
- 264 pruebas;
- build, Wrangler dry-run y escaneo del bundle.

Desglose: contrato 20, dominio 4, UI 17, admin UI 135 y Worker 88.

## Límites

No incluye interfaz conectada, proveedor de correo, outbox, envío, resultados,
métricas, migración remota ni despliegue.
