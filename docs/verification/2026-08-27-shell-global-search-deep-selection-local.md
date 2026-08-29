# Shell-A2 — selección profunda desde búsqueda global (local)

Fecha: 2026-08-27  
Entorno: árbol local de integración; sin cambios en staging, producción o la web pública

## Alcance

- Cada resultado de la búsqueda global conserva su `module` y su identificador
  estable (`id`), y entrega ambos al shell al seleccionar `Ver`.
- El shell traduce esa intención a la página correspondiente y pasa un
  identificador inicial a Clientes, Pedidos, Cotizaciones o Productos.
- Clientes hidrata directamente la ficha; Pedidos y Cotizaciones abren el
  detalle; Productos carga el registro completo y abre el editor de edición.
- Un registro inexistente o que ya no esté disponible no se convierte en un
  registro nuevo ni en un estado falso: el detalle/editor conserva sus estados
  de error y Productos muestra un aviso seguro.
- El editor de Productos reutiliza el registro completo cuando ya fue cargado
  por la navegación, evitando una segunda consulta innecesaria.
- No se modificaron datos, contratos de seguridad, migraciones, servicios
  externos ni destinos de despliegue.

## Archivos principales

- `apps/admin-ui/src/app/GlobalSearch.tsx`
- `apps/admin-ui/src/app/App.tsx`
- `apps/admin-ui/src/app/GlobalSearch.test.tsx`
- `apps/admin-ui/src/features/customers/CustomersPage.tsx`
- `apps/admin-ui/src/features/orders/OrdersPage.tsx`
- `apps/admin-ui/src/features/quotes/QuotesPage.tsx`
- `apps/admin-ui/src/features/products/ProductsPage.tsx`
- `apps/admin-ui/src/features/products/ProductEditor.tsx`

## Verificación

Prueba focal de la interacción:

```text
pnpm.cmd --filter @publiex/admin-ui test -- --run src/app/GlobalSearch.test.tsx
```

Resultado: correcto. La suite Admin UI queda en 245 pruebas; la prueba de
interacción confirma que seleccionar el resultado de Carlos entrega
`("Clientes", "customer-1")` al shell.

Pipeline integrado:

```text
pnpm.cmd check
```

Resultado: correcto. Estructura (21 rutas), lint (0 errores), formato,
TypeScript, 490 pruebas, build Vite, Wrangler dry-run y escaneo del bundle
terminan satisfactoriamente. Se conserva únicamente el warning no bloqueante
de Fast Refresh ya existente en `CustomerDetailPage.tsx`; el build conserva
el aviso conocido de chunk mayor a 500 kB.

No hubo navegador automatizado disponible en esta ejecución, por lo que esta
nota no afirma un smoke visual autenticado. La revisión visual pendiente debe
comprobar selección y retorno en escritorio, tablet y 393 px con una sesión de
staging.

## Seguridad y rollback

- La navegación solo reutiliza identificadores recibidos de las respuestas del
  Worker; el navegador no recibe credenciales de Turso ni R2.
- La hidratación de cada página sigue usando sus clientes API y sus controles
  de error existentes; no se añadió acceso directo desde React a servicios.
- Para revertir el corte, retirar la intención `recordIntent`, las props
  `initial*Id`, la carga exacta de Productos y la prueba de interacción; la
  búsqueda agrupada de Shell-A1 puede permanecer sin selección profunda.

