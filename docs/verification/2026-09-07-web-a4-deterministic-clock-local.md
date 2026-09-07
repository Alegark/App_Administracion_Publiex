# WEB-A4 — revalidación local y reloj determinista

**Fecha:** 2026-09-07
**Alcance:** corrección del registro público de analítica comercial y
revalidación del corte local WEB-A4.
**Rama:** `codex/web-a4-deterministic-clock-20260907`

## Causa raíz y corrección

El POST público de `CATALOG_ANALYTICS_EVENTS_ENDPOINT` construía
`AnalyticsRepository` sin pasar `deps.turso?.clock`. En producción eso usaba el
reloj real, pero en las pruebas el reloj de Turso estaba fijado al
2026-09-04; al ejecutar el corte el 2026-09-07, el evento quedaba fuera del
rango de siete días y el resumen devolvía cero.

La corrección pasa el reloj inyectado al repositorio al registrar el evento. No
cambia el esquema, el contrato, los datos, el cálculo de analítica ni la
configuración remota.

## Verificación

- Test focal WEB-A3 serial: **2 aprobados**, 70 omitidos.
- `pnpm check` ejecutado fuera del sandbox con el runtime local disponible:
  estructura, lint, formato, typecheck, **785 pruebas aprobadas**, build de
  Vite, Wrangler dry-run y escaneo del bundle.
- La prueba que fallaba ahora conserva el evento dentro del rango y devuelve
  `add_to_cart_events = 1`, `units_added = 2` y el producto `hablador`.
- `git diff --check` no reporta errores.

El único aviso restante es el existente de Vite sobre un chunk mayor de 500 kB;
no detiene el build ni expone secretos.

## Estado remoto y rollback

No se modificaron secretos, bindings, Turso, R2, DNS ni despliegues. El
preflight de solo lectura identificó la propiedad `publiex-web-staging`
(`publiex-web-staging.publiex.workers.dev`) y confirmó que los tres secretos de
Analytics aún no existen en `publiex-admin`; el despliegue remoto continúa en
la versión `db5480fe-aae1-466f-a299-b047c7bd109d`.

El rollback del código es revertir el commit de este corte; el estado
`traffic.status = not_configured` y el fallback comercial siguen siendo
compatibles mientras no se haga la promoción remota.
