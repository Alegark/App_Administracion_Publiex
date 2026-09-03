# F6-A3 — Dashboard con fixture amplio y controles independientes

Fecha: 2026-09-02

Entorno: local, rama de integración

Alcance: `apps/api-worker/src/dashboard-repository.test.ts`

## Objetivo

Validar que el Dashboard conserva sus métricas, serie diaria, pendientes,
alertas, actividad y oportunidades con un conjunto de datos más amplio que el
fixture mínimo anterior. No se cambia la definición vigente de ninguna alerta
ni se agregan umbrales nuevos.

## Fixture y controles

La prueba aplica todas las migraciones Turso sobre `DatabaseSync` en memoria y
crea datos deterministas de enero de 2025 a marzo de 2026:

- pedidos `pending`, `done` y `delivered`, con pagos parciales/completos, saldos
  y dos pedidos del mismo día para comprobar la agregación diaria;
- clientes activos, sin compras, con compras antiguas y un cliente archivado;
- cotizaciones abiertas frescas/antiguas y una conversión;
- artículos personalizados, eventos de pedido y pagos USD/VES suficientes para
  comprobar el orden descendente y el límite de ocho actividades.

El resultado de `DashboardRepository` se compara con consultas SQL de control
independientes para ventas del mes, por cobrar, pendientes, hechos, días con
ventas, conteo de artículos pendientes y las cuatro categorías de atención.
También se verifica el orden y contenido de la lista de actividad, la
oportunidad de clientes inactivos y la longitud de los ejes de febrero (28
días), marzo (31) y abril (30).

Valores controlados para marzo de 2026:

- ventas: `24500` centésimos;
- por cobrar: `16500` centésimos;
- pedidos pendientes: `3`;
- pedidos hechos: `3`;
- alertas: `3` hechos antiguos, `3` clientes con saldo, `1` cotización antigua
  y `2` clientes inactivos.

## Verificación

```text
pnpm --filter @publiex/api-worker exec vitest run src/dashboard-repository.test.ts
4 tests passed

pnpm check
65 contrato + 10 dominio + 19 UI + 350 Admin UI + 292 Worker + 1 manifest = 737 pruebas
estructura, lint, formato, typecheck, build, Wrangler dry-run y escaneo del bundle correctos
```

El dry-run de Wrangler conserva el warning conocido de escritura de logs en el
filesystem de solo lectura (`EROFS`) y Vite mantiene el warning conocido de un
chunk mayor de 500 kB; ninguno altera el resultado del preflight.

No se modificaron contratos, migraciones, API, datos remotos, secretos,
staging, producción, Supabase, R2 ni la web pública. El corte añade una
regresión local sobre el repositorio existente.

## Límites y rollback

Este corte no sustituye un smoke autenticado ni una prueba de carga en staging.
Si una futura métrica de oportunidad o un umbral configurable resulta ambiguo,
debe registrarse como `TODO/DECISION` antes de cambiar la semántica.

Para revertirlo basta retirar la prueba y este documento; no hay datos ni
servicios externos que revertir.
