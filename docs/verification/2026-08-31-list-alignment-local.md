# Verificación local — alineación de listados administrativos

Fecha: 2026-08-31  
Entorno: workspace local, sin despliegue ni escrituras remotas  
Alcance: distribución de columnas y acciones en Clientes, Pedidos,
Cotizaciones, Pagos, Categorías y campañas de Marketing.

## Cambios comprobados

- Las pistas de columnas de escritorio usan mínimos proporcionales y una
  separación común de `var(--space-3)`; la columna `Acciones` ya no reserva un
  ancho desproporcionado.
- Los controles de acción se alinean al extremo de su columna y pueden
  envolver internamente sin empujar los datos vecinos.
- La vista de tablet/móvil conserva las tarjetas etiquetadas y los targets
  táctiles existentes; no se alteraron contratos, datos ni reglas de negocio.

Archivos de estilo revisados:

- `apps/admin-ui/src/features/customers/customers.css`
- `apps/admin-ui/src/features/orders/orders.css`
- `apps/admin-ui/src/features/quotes/quotes.css`
- `apps/admin-ui/src/features/payments/payments.css`
- `apps/admin-ui/src/features/products/categories.css`
- `apps/admin-ui/src/features/marketing/marketing.css`

## Verificación ejecutada

```text
pnpm.cmd check                                                     PASS
  api-contract: 13 archivos / 61 pruebas
  domain: 1 archivo / 10 pruebas
  ui: 1 archivo / 17 pruebas
  admin-ui: 58 archivos / 314 pruebas
  api-worker: 29 archivos / 246 pruebas
  manifest: 2 pruebas
  lint, formato, typecheck, builds, Wrangler dry-run y bundle scan: PASS
```

## Smoke de navegador local

Se navegó a `http://127.0.0.1:5173/quotes` sin autenticación para comprobar
los límites del shell y los estados de carga/error de la ruta:

```text
393x852   bodyScrollWidth=393    clientWidth=393    PASS
1280x720  bodyScrollWidth=1280   clientWidth=1280   PASS
console errors/warnings: []
```

La sesión local no está autenticada, por lo que este smoke no afirma que una
lista con datos reales haya sido desplegada ni sustituye el smoke autenticado
en staging.

## Límites y siguiente paso

El ajuste cubre los listados administrativos indicados, pero no cierra todavía
la auditoría transversal de cada tarjeta de Banners/Plantillas ni los smokes
remotos. No se hizo commit, push, deploy ni cambio de infraestructura.
