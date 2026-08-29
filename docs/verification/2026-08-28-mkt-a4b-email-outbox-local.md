# Verificación local — MKT-A4b política y outbox de correo

**Fecha:** 2026-08-28  
**Alcance:** política server-side, consentimiento explícito, outbox persistible
en Turso y adaptador determinista local.

## Decisiones aplicadas

- Solo `subscribed` habilita un envío; `unknown` y `unsubscribed` se excluyen
  al encolar y se vuelven a comprobar antes de llamar al proveedor.
- Los eventos de entrega se conservan 90 días.
- Se permiten 3 intentos totales: el segundo se agenda 5 minutos después y el
  tercero 30 minutos después del intento anterior. Después del tercer fallo no
  se agenda otro intento.
- El adaptador inicial es `test`: acepta de forma determinista, guarda el
  mensaje únicamente en memoria de la prueba y no realiza solicitudes de red.

## Implementado

- Migración aditiva `0024_email_outbox.sql`:
  `email_consents`, `email_outbox` y `email_delivery_events`, con claves,
  restricciones, índices, cascadas y fechas de expiración.
- `EmailConsentRepository` persiste cambios auditables y no infiere
  consentimiento a partir de que exista un correo.
- `EmailOutboxRepository` resuelve snapshots existentes, encola solo
  destinatarios consentidos, evita duplicados, reclama un envío de forma
  transaccional, procesa resultados aceptados/temporales/permanentes y purga
  eventos vencidos.
- `DeterministicEmailProvider` es la única implementación seleccionada para
  esta etapa; no hay secretos, binding, proveedor real, endpoint de envío ni
  llamada externa.

## Comprobación

| Comando | Resultado |
| --- | --- |
| `vitest run apps/api-worker/src/email-policy.test.ts --pool=threads --maxWorkers=1` | OK; 3 pruebas |
| `vitest run apps/api-worker/src/email-outbox.test.ts --pool=threads --maxWorkers=1` | OK; 6 pruebas |
| `vitest run apps/api-worker/src --pool=threads --maxWorkers=1` | OK; 26 archivos, 197 pruebas |
| `pnpm.cmd --filter @publiex/api-worker typecheck` | OK |
| `pnpm.cmd lint` | OK; conserva únicamente el warning preexistente de Fast Refresh |
| `pnpm.cmd format:check` | OK |
| `pnpm.cmd check` | OK; 522 pruebas, build Vite, Wrangler dry-run y escaneo de bundle |

El pipeline integrado quedó en verde después de este corte. El lint conserva
únicamente el warning preexistente de Fast Refresh en `CustomerDetailPage.tsx`.

## Fuera de alcance

No se añade UI de consentimiento/envío, endpoint público de outbox, atribución de
respuestas/compras, proveedor real, credenciales, R2, staging, producción ni
modificación de la web pública. La publicación online requerirá una decisión
separada sobre proveedor, secretos, binding, límites operativos y smoke.

## Rollback

En local, revertir este subcorte eliminando la migración `0024` y los cinco
archivos TypeScript del módulo/pruebas. En una base que ya haya aplicado la
migración no se debe borrar manualmente: preparar una migración compensatoria
aprobada y verificar antes los datos. No se ejecutó ninguna migración remota.
