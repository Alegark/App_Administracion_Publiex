# F6-B2 — Consistencia de Informes con fixture amplio

Fecha: 2026-09-02

Entorno: local, rama de integración

Alcance: `apps/api-worker` y exportes de `apps/admin-ui`

## Objetivo

Comprobar que las cuatro categorías de Informes mantienen sus métricas,
ordenamiento, filtros y exclusión de fechas fuera del período cuando el
conjunto tiene varios meses, clientes con y sin compras, pedidos pendientes,
hechos y entregados, pagos parciales/completos en USD y VES, artículos
personalizados, variantes y descuentos.

## Fixture y controles

`reports-wide-fixture.test.ts` crea una base `DatabaseSync` efímera con todas
las migraciones Turso y datos deterministas de diciembre de 2025 a marzo de
2026. Incluye un cliente archivado que debe quedar fuera del ranking, una
variante, un descuento por volumen, líneas con descuento, dos clientes sin
pedidos en el rango y saldos pendientes.

La prueba consulta `ReportsRepository` para Ventas, Productos, Clientes y
Pagos, y compara los KPIs contra consultas SQL de control independientes. Se
verifican además las filas y su orden, una comparación mensual, el filtro por
categoría de Productos y los límites inclusivos del período. Los totales
controlados son:

- Ventas: `29500` vendido, `12500` cobrado, `17000` pendiente y `4` pedidos.
- Productos: `4` grupos, `10` unidades y `29500` de facturación.
- Clientes: `4` clientes, `2` nuevos, `2` inactivos y `17000` de saldo.
- Pagos: `5` pagos, `12500` USD y `150000` VES.

`reports-xlsx.test.ts` usa el mismo conjunto amplio representado en los cuatro
contratos y comprueba que CSV y XLSX tienen exactamente la misma cantidad de
filas que `buildReportRows`, conservan los nombres, fechas, monedas y montos
de cada categoría, y no incluyen `request_id`. El PDF sigue siendo la
impresión bajo demanda del preview; por eso comparte las mismas filas visibles
sin generar ni persistir un archivo en Turso o R2.

## Verificación

```text
pnpm --filter @publiex/api-worker exec vitest run src/reports-wide-fixture.test.ts
1 test passed

pnpm --filter @publiex/admin-ui exec vitest run src/features/reports/reports-xlsx.test.ts
4 tests passed

pnpm check
65 contrato + 10 dominio + 19 UI + 350 Admin UI + 291 Worker + 1 manifest = 736 pruebas
estructura, lint, formato, typecheck, build, Wrangler dry-run y escaneo del bundle correctos
```

El dry-run de Wrangler conserva el warning conocido de escritura de logs en el
filesystem de solo lectura (`EROFS`) y Vite mantiene el warning conocido de un
chunk mayor de 500 kB; ninguno altera el resultado del preflight.

No se modificaron contratos, migraciones, API, datos remotos, secretos,
staging, producción, Supabase, R2 ni la web pública. El corte únicamente añade
regresiones locales y evidencia.

## Límites y rollback

Este corte no sustituye el smoke autenticado ya documentado ni una prueba de
carga con datos reales. Si una regla de atribución temporal de pagos o una
métrica futura resulta ambigua, debe registrarse como `TODO/DECISION` antes de
cambiar la implementación.

Para revertirlo basta retirar los dos tests y este documento; no hay datos ni
servicios externos que revertir.
