# Verificación local — MKT-A4c consentimiento y preparación de campañas

**Fecha:** 2026-08-28  
**Alcance:** API privada y UI para consultar/actualizar consentimiento de correo
y preparar campañas desde snapshots existentes. El corte es local y no cambia
staging, producción, la web pública, Supabase, R2 ni proveedores externos.

## Decisiones aplicadas

- El consentimiento se registra de forma explícita como `unknown`, `subscribed`
  o `unsubscribed`; tener un correo no implica consentimiento.
- Las respuestas del navegador son públicas por diseño y no exponen
  `updated_by`; la identidad solo se conserva server-side para auditoría.
- Preparar una campaña vuelve a consultar el snapshot y el consentimiento,
  encola únicamente destinatarios `subscribed` y es idempotente mediante
  `Idempotency-Key`.
- Preparar no envía correo, no llama a la red y no activa credenciales ni un
  proveedor real. El adaptador `test` y el outbox de MKT-A4b siguen siendo
  locales.

## Implementado

- Contratos y validadores estrictos para consulta/listado de consentimientos,
  actualización y respuesta de preparación.
- `GET /api/v1/marketing/email-consents?customer_ids=...` privado, con límite
  de 500 IDs, deduplicación y estados uniformes de error.
- `PUT /api/v1/marketing/email-consents/:customerId` privado, con control de
  identidad, auditoría e idempotencia.
- `POST /api/v1/marketing/campaigns/:id/prepare-email` privado; devuelve
  cuántos destinatarios se encolaron y omitieron, y permite replay seguro.
- Cliente API y sección responsive del editor de Marketing con estados de
  carga, error, sin snapshot y actualización visual de consentimiento.
- La migración `0024_email_outbox.sql` de MKT-A4b se reutiliza; no se añade una
  migración ni se ejecuta ninguna operación remota en este corte.

## Comprobación

| Comando o prueba | Resultado |
| --- | --- |
| Tests de validadores de contrato enfocados | OK; 4 pruebas |
| `apps/api-worker/src/index.test.ts` enfocado | OK; 38 pruebas |
| Tests de API/UI de Marketing enfocados | OK; 10 pruebas |
| `pnpm.cmd --filter @publiex/api-contract typecheck` | OK |
| `pnpm.cmd --filter @publiex/api-worker typecheck` | OK |
| `pnpm.cmd --filter @publiex/admin-ui typecheck` | OK |
| `pnpm.cmd check` | OK; 530 pruebas, build Vite, Wrangler dry-run y escaneo de bundle |

La revisión de estilos confirma que los estados nuevos usan los tokens y
patrones de `docs/STYLE.md`, con filas apiladas y botones táctiles en móvil. No se
declara un smoke visual autenticado: este corte aún no ejecuta automatización de
navegador ni despliegue remoto.

## Fuera de alcance

Proveedor de correo, binding y secretos por entorno, endpoint de envío,
recuperación de `sending`, rate limiting específico, métricas de respuesta o
compra, staging, producción, R2, Supabase y cualquier modificación de la web
pública. Esos puntos forman el gate MKT-A4d y requieren aprobación nueva.

## Rollback

Revertir únicamente los archivos de contrato, rutas, cliente, UI, estilos y
pruebas de MKT-A4c. Conservar `0024` y los artefactos de MKT-A4b si se mantiene
el outbox local; si se necesita retirarla de una base, preparar una migración
compensatoria aprobada en lugar de borrar tablas manualmente. No se ejecutó
ningún cambio remoto.
