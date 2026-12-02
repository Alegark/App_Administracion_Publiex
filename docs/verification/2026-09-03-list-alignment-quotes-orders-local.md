# Verificación local — alineación de Cotizaciones y Pedidos

Fecha: 2026-09-03
Entorno: workspace local, sin despliegue ni escrituras remotas
Alcance: encabezados y filas de las listas de Cotizaciones y Pedidos.

## Cambios comprobados

- `Total` y `Acciones` del encabezado de Cotizaciones se alinean al extremo
  derecho, igual que el importe y los controles de la fila.
- La celda `Productos` de Pedidos agrupa la cantidad y `línea(s)` en una sola
  línea en escritorio, con separación estable y sin alterar el contrato de
  datos.
- En tablet y móvil la etiqueta `Productos` conserva el patrón de tarjetas y
  el grupo de valor permanece unido a la derecha sin overflow.

Archivos:

- `apps/admin-ui/src/features/quotes/quotes.css`
- `apps/admin-ui/src/features/orders/OrdersPage.tsx`
- `apps/admin-ui/src/features/orders/orders.css`
- `docs/STYLE.md`

## Verificación ejecutada

```text
pnpm.cmd --filter @publiex/admin-ui test: 73 archivos / 362 pruebas PASS
Prettier sobre los tres archivos modificados: PASS
ESLint sobre OrdersPage.tsx: PASS
Build de @publiex/admin-ui (tsc + Vite): PASS
Detector Impeccable scope layout: []
git diff --check: PASS
```

El servidor Vite local cargó el shell en `http://127.0.0.1:5187/`. Como no se
levantó una API autenticada en `127.0.0.1:8787`, las rutas privadas mostraron el
estado esperado de sesión no validada y no fue posible renderizar filas reales
en el navegador. No se tocó staging ni se hizo deploy.

## Límites y rollback

El cambio es de presentación y estructura de la UI; no cambia contratos, datos,
persistencia ni servicios externos. El rollback consiste en revertir el commit
del corte y no requiere restaurar migraciones ni fixtures.
