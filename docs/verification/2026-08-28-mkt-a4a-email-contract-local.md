# Verificación local — MKT-A4a contrato de correo

**Fecha:** 2026-08-28  
**Alcance:** contratos internos del Worker para correo, consentimiento y outbox.

## Implementado

- `apps/api-worker/src/email-provider.ts` define `EmailProvider`, el mensaje
  normalizado, resultados aceptados/rechazados, consentimiento explícito y
  metadatos de outbox.
- Los validadores usan allowlists de claves, límites de longitud, correo válido,
  fechas UTC ISO y contadores de intento no negativos.
- `email-provider.test.ts` cubre mensajes con claves extra, errores temporales y
  permanentes, consentimiento desconocido/desuscrito y metadatos inválidos.

No se creó migración, tabla, endpoint, proveedor, secreto, outbox persistente ni
envío. El navegador no importa este módulo.

## Comprobación

| Comando | Resultado |
| --- | --- |
| `pnpm.cmd --filter @publiex/api-worker test -- --run src/email-provider.test.ts` | OK; suite del Worker: 23 archivos, 187 pruebas |
| `pnpm.cmd --filter @publiex/api-worker typecheck` | OK |
| `pnpm.cmd exec prettier --write apps/api-worker/src/email-provider.ts apps/api-worker/src/email-provider.test.ts` | OK |

La comprobación integrada (`pnpm.cmd check`) queda como gate de cierre del
subcorte y debe ejecutarse después de cualquier cambio adicional antes de
actualizar el estado del roadmap.

## Límites y rollback

Este corte es local y no demuestra proveedor, consentimiento operativo, outbox,
Turso remoto, R2, staging, producción ni envío. El rollback es eliminar los dos
archivos del subcorte; no hay migraciones ni datos que revertir.
