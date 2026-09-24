# ADR 0018 — Analítica comercial propia para Página web

## Estado

Aceptada para el corte local WEB-A3 (2026-09-04) y ampliada para la
instrumentación pública de intención comercial (2026-09-09). La integración de
la fuente técnica de Cloudflare Web Analytics y cualquier promoción remota
permanecen pendientes de sus gates respectivos.

## Contexto

El panel administrativo necesita mostrar actividad comercial del catálogo sin
inventar visitas ni exponer datos personales. La aplicación pública y el
administrativo son Workers separados; el navegador no debe conectarse
directamente a Turso.

## Decisión

- El catálogo envía eventos anónimos confirmados al endpoint público
  `POST /api/v1/catalog/analytics/events`, servido por el Worker público y
  validado con el mismo contrato que el administrativo.
- El Worker valida una allowlist de eventos y campos, resuelve el snapshot del
  producto para `add_to_cart` y persiste en Turso mediante la migración aditiva
  `0029_analytics_events.sql`.
- `event_id` es la clave primaria y hace el alta idempotente con
  `INSERT OR IGNORE`; no se persisten IP, user-agent, correo, teléfono ni
  identificadores personales.
- El panel privado consulta `GET /api/v1/web/analytics?days=N` detrás de
  Cloudflare Access. `N` acepta 1–31 días y la UI ofrece 7, 14 y 31.
- El contrato actual solo confirma `add_to_cart` y `whatsapp_checkout`. Las
  visitas y vistas de página conservan `null` con estado `not_configured` hasta
  conectar Cloudflare Web Analytics. No se copian eventos históricos de
  Supabase ni se inventan métricas de conversión.
- `amount_usd_minor` de los agregados diarios y de
  `potential_value_usd_minor` solo suma `whatsapp_checkout`: representa el
  valor potencial de los carritos enviados a WhatsApp, no ventas ni ganancias
  confirmadas.

## Consecuencias

El panel puede mostrar eventos comerciales y agregaciones reproducibles aun
cuando la fuente de tráfico técnico no esté conectada. La atribución de
cotización/compra y la integración de Web Analytics siguen siendo cortes
independientes. La instrumentación del Worker público queda implementada
localmente; su despliegue y smoke de staging se registran por separado.

## Verificación y rollback

El corte se verifica con `pnpm check`, pruebas de contrato/repositorio/ruta y
la revisión del panel con estados sin datos y fuente no configurada. El
rollback de código consiste en redeplegar el SHA anterior; la migración es
aditiva y no se ejecuta remotamente en este corte. Cualquier borrado o
reconciliación de datos requiere un plan y autorización separados.
