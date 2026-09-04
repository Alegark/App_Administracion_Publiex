# WEB-A4 — verificación local del adaptador de Cloudflare Web Analytics

**Fecha:** 2026-09-04
**Alcance:** contrato, Worker/API, panel y responsive local.
**Entorno:** rama `codex/web-a4-cloudflare-analytics-20260904`, Vite en
`127.0.0.1:5187` y Worker local en `127.0.0.1:8787`.

## Resultado

El corte prepara una fuente técnica opcional sin cambiar la web pública ni
escribir en servicios remotos. `GET /api/v1/web/analytics?days=N` puede obtener
la serie diaria desde Cloudflare GraphQL cuando el Worker tenga configurados los
secretos del entorno. Sin esa configuración, la respuesta queda en
`traffic.status = not_configured`, `traffic.visitors/pageviews = null` y el
panel conserva los eventos comerciales de Turso como fallback.

La consulta server-side usa `rumPageloadEventsAdaptiveGroups`, `sum.visits` para
visitas y `count` para vistas de página. Se limita a 1–31 días, rellena con cero
los días sin grupo, rechaza fechas duplicadas o respuestas fuera de contrato y
aplica un timeout de 4 segundos. Los fallos HTTP, GraphQL, JSON, esquema y
transporte se degradan a `unavailable` con una advertencia allowlisted. El token
no se incluye en la respuesta, logs ni bundle del navegador.

## Verificación de código y contrato

- Sin configuración no se ejecuta ningún `fetch` a Cloudflare.
- Una respuesta válida produce `traffic.daily` ordenado por fecha y mantiene
  `traffic.daily` separado de `commerce.daily`.
- Los días ausentes se representan como cero; no se convierten métricas técnicas
  desconocidas en cero.
- `AnalyticsRepository` ejecuta Turso y la fuente técnica en paralelo y deja el
  fallback comercial intacto si la fuente externa falla.
- La UI cambia a “Visitas por día” y “Tráfico confirmado” solo con estado `ok`
  y una serie no vacía. En cualquier otro estado muestra “Actividad diaria” y
  “Eventos comerciales”.

## Pruebas ejecutadas

Pruebas focales antes del pipeline:

- `@publiex/api-contract`: 70 pruebas aprobadas.
- `@publiex/api-worker`: 312 pruebas aprobadas, incluidas las del adaptador,
  timeout, HTTP/GraphQL y repositorio.
- `@publiex/admin-ui`: 366 pruebas aprobadas, incluida la selección de la serie
  técnica y el fallback visual.

`pnpm.cmd check` pasó después de la implementación: estructura, lint, formato,
typecheck, 785 pruebas, build de Vite, Wrangler dry-run y escaneo del bundle.
Solo permanece el aviso existente de chunk grande de Vite; no es un error del
corte.

## Revisión responsive por navegador

Se levantó un harness temporal con datos sintéticos de 30 días para revisar el
panel en la pestaña local. El harness se eliminó después de la comprobación y no
forma parte del commit.

- Escritorio: el DOM expone los controles Hoy/3 días/7 días/30 días/Mes actual/
  Personalizado, la leyenda de visitas, los ejes y 30 columnas de día en una
  sola fila.
- Móvil `390×844`: no existe overflow del documento (`document` y `body`
  quedaron en 375 px); el viewport interno del gráfico mide 327 px y conserva
  las 30 columnas en un lienzo desplazable de 1192 px. El desplazamiento queda
  limitado al gráfico, no a la página completa.
- Las etiquetas accesibles incluyen fecha, visitas y vistas de página para cada
  barra; el eje vertical anuncia máximo, mitad y cero.

La revisión se hizo con datos sintéticos porque la propiedad Web Analytics aún
no está configurada en staging; no se afirma tráfico real.

## Pendiente remoto y rollback

Falta definir en staging `accountTag`, `siteTag`, permisos del token y, si se
necesita, `hostname`; luego ejecutar un smoke autenticado que confirme el
esquema RUM, fechas, visitas/vistas y el fallback ante fallo. Esa configuración
requiere autorización de infraestructura independiente y no se realizó aquí.

### Preflight de staging (2026-09-04)

Se hizo una comprobación de solo lectura sin imprimir valores sensibles:

- `wrangler secret list` no muestra `CLOUDFLARE_ANALYTICS_API_TOKEN`,
  `CLOUDFLARE_ANALYTICS_ACCOUNT_TAG` ni `CLOUDFLARE_ANALYTICS_SITE_TAG` entre
  los secretos del Worker.
- `wrangler deployments list` muestra como versión activa más reciente
  `db5480fe-aae1-466f-a299-b047c7bd109d`, creada el 2026-09-02; todavía no
  contiene el corte WEB-A4 de esta rama integrada.
- Una petición anónima a
  `/api/v1/web/analytics?days=7` devuelve `302` por la protección Access, sin
  seguir la redirección ni enviar credenciales.

El preflight confirma que el bloqueo es de configuración/promoción externa y
no de código local. No se modificaron secretos, bindings, datos, cron ni
despliegues.

Para revertir el corte basta volver al commit padre (`56bfd8e`) o retirar el
adaptador y conservar `traffic` con estado `not_configured`; el esquema y los
eventos comerciales de Turso no cambian.
