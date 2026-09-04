# Verificación local — alineación de ficha comercial

Fecha: 2026-09-04  
Entorno: workspace local, sin despliegue ni escrituras remotas  
Alcance: pestañas de Pedidos, Cotizaciones y Pagos dentro de la ficha de cliente.

## Cambios comprobados

- Los encabezados `Total` y `Monto` se alinean a la derecha con sus importes.
- Los encabezados y controles de `Acciones` comparten el mismo extremo derecho
  que los botones de cada fila.
- Las proporciones de las columnas y el reflujo etiquetado para móvil no se
  modifican; el ajuste solo añade alineación explícita en escritorio.
- No cambian contratos, datos, persistencia, reglas monetarias ni servicios
  externos.

Archivo del corte:

- `apps/admin-ui/src/features/customers/customer-detail.css`

## Verificación ejecutada

```text
pnpm.cmd check                                                     PASS
  api-contract: 69 pruebas
  domain: 10 pruebas
  ui: 22 pruebas
  admin-ui: 365 pruebas
  api-worker: 308 pruebas
  manifest: 5 pruebas
  total: 779 pruebas/comprobaciones
  estructura, lint, formato, typecheck, builds, Wrangler dry-run y bundle scan: PASS
git diff --check                                                  PASS
```

La verificación de UI se limitó al diff CSS y a las pruebas del componente.
No se ejecutó un smoke autenticado con filas reales ni se desplegó staging; por
tanto, la auditoría transversal de todos los listados permanece abierta.

## Rollback

Revertir el commit `f622499` restaura el CSS anterior. No requiere migraciones,
restauración de datos ni cambios de infraestructura.
