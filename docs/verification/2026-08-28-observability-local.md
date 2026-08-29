# Verificación local — observabilidad técnica allowlisted

**Fecha:** 2026-08-28  
**Entorno:** árbol local de integración; sin cambios en staging, producción o la web pública

## Alcance

- `apps/api-worker/src/observability.ts` define el evento interno
  `payment.ves_remainder` con una lista cerrada de campos: `event`,
  `request_id`, `order_id` y `remainder_minor_ves`.
- `PaymentRepository` usa ese helper cuando una conversión VES conserva un
  residuo, por lo que el evento queda correlacionado con la solicitud sin
  registrar el cuerpo, credenciales ni datos de contacto.
- La prueba comprueba la forma serializada y evita que el helper acepte un
  registro arbitrario con campos potencialmente sensibles.
- Este corte no decide retención, consulta, exportación ni alertas de Workers
  Logs; esas políticas siguen pendientes de aprobación por entorno.

## Verificación

```text
pnpm.cmd --filter @publiex/api-worker test -- --run src/observability.test.ts src/payment-repository.test.ts
pnpm.cmd --filter @publiex/api-worker typecheck
```

Resultado: correcto. La suite del Worker queda en 188 pruebas.

El pipeline integrado (`pnpm.cmd check`) también terminó correctamente: 513
pruebas globales, builds de los paquetes, Wrangler en `--dry-run` y escaneo del
bundle sin marcadores de secretos.

## Seguridad y rollback

- Los campos emitidos son internos y allowlisted; no se registran email,
  teléfono, dirección, referencias ni payloads de solicitudes.
- El evento se limita a `console.warn`, sin persistencia en Turso ni cambios en
  el contrato HTTP.
- Para revertirlo, eliminar el helper, su prueba y la llamada desde el
  repositorio; no hay datos ni migraciones que deshacer.
