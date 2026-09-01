# F6-A — Eje semanal del dashboard local

Fecha: 2026-08-30  
Alcance: presentación del gráfico mensual y su promoción al staging
administrativo; no se modificaron API, Turso, R2, cálculos monetarios ni datos.

## Cambio

El gráfico conserva una barra por cada día del mes. Las etiquetas del eje X
dejan de usar intervalos de cinco días y muestran `1`, `7`, `14`, `21`, `28` y
el último día real del mes. En meses de 28 días la marca final no se duplica.

## Verificación

- La prueba nueva falló primero contra las etiquetas anteriores y pasó después
  del cambio.
- `pnpm.cmd --filter @publiex/admin-ui test -- Dashboard.test.tsx`: 55 archivos
  y 305 pruebas aprobadas.
- Detector Impeccable de layout sobre `Dashboard.tsx`: sin hallazgos.
- `pnpm.cmd check`: estructura, lint, formato, TypeScript, 635 pruebas del
  workspace más 2 del manifest de inventario (637 en total), build, dry-run de
  Wrangler y escaneo del bundle aprobados.

## Verificación de staging

La versión administrativa `8adf1a7d-cbd3-436a-8c81-15e31822e419` se abrió en
staging con sesión autenticada después del despliegue. El dashboard mostró las
marcas `1`, `7`, `14`, `21`, `28` y `31`, sin errores de consola ni overflow en
el viewport móvil usado para el smoke. La misma versión conserva el resultado
de escritorio validado en `1280x720`.

## Límite

La verificación cubre la presentación del eje y no cambia la fuente de datos,
los cálculos ni la instrumentación de analítica.
