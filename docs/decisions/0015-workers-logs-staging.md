# 0015 — Workers Logs nativos para staging

Fecha: 2026-09-02  
Estado: aceptada por el dueño

## Contexto

El Worker `publiex-admin` ya emite eventos técnicos allowlisted sin PII, pero
la configuración versionada no habilitaba la persistencia de Workers Logs para
consulta en Cloudflare. La retención, consulta y alertas quedaban sin acreditar
por entorno.

## Decisión

- Activar la observabilidad nativa únicamente en la configuración actual de
  staging (`apps/api-worker/wrangler.jsonc`).
- Usar `head_sampling_rate: 1` para conservar el 100 % de las invocaciones
  durante la validación inicial.
- No configurar alertas automáticas, Logpush, OpenTelemetry ni destinos externos
  en este corte.
- No añadir PII, cuerpos de solicitudes, credenciales ni secretos a los eventos
  de aplicación existentes.
- Producción, Supabase, Turso, R2 y el contrato HTTP quedan sin cambios.

## Rollback y límites

El rollback operativo consiste en retirar el bloque `observability` y volver a
desplegar la última versión aprobada del Worker. La retención efectiva depende
del plan de Cloudflare; este corte no promete una retención superior a la nativa
ni sustituye una futura decisión de exportación/alertas.

## Verificación

Después del deploy se debe comprobar la versión de Wrangler, el dry-run, la
lista de despliegues y una consulta/tail de Workers Logs para un evento
allowlisted. La evidencia de ejecución se registra en
`docs/verification/2026-09-02-f2-workers-logs-staging.md`.

