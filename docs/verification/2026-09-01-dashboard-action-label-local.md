# Dashboard — acción de pedido sin mutación

**Fecha:** 2026-09-01
**Entorno:** verificación local de `App_Administracion_Publiex`

## Cambio verificado

La tarjeta de pedidos pendientes del Dashboard mostraba `Marcar hecho`, pero
el contrato del Dashboard no contiene el identificador ni la revisión que se
necesitan para ejecutar `setOrderStatus`. El botón solo navega al módulo
`Pedidos`, así que ahora se etiqueta `Ver pedido` para describir la acción real.

No se modificaron contratos, API, datos, estados de pedido, rutas, despliegues
ni la web pública. La mutación de estado continúa disponible desde el detalle
de Pedidos, donde sí existe el contexto necesario.

## Evidencia

- `apps/admin-ui/src/features/dashboard/Dashboard.test.tsx` comprueba que el
  HTML contiene `Ver pedido` y no contiene el texto anterior `Marcar hecho`.
- La prueba focal pasó con `4/4` casos:
  `pnpm --filter @publiex/admin-ui exec vitest run src/features/dashboard/Dashboard.test.tsx`.
- `pnpm check` se ejecutó después del cambio y pasó estructura, lint, formato,
  TypeScript, pruebas, build, dry-run de Wrangler y escaneo del bundle.

El cambio solo altera una etiqueta de texto y conserva la composición del
control; los smokes responsive de Dashboard en escritorio y móvil siguen
siendo aplicables.

## Rollback

Revertir el commit de este corte restaura únicamente la etiqueta anterior. No
hay datos ni servicios externos que revertir.
