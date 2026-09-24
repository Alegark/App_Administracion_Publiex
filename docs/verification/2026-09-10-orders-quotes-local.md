# Verificación local — pedidos y cotizaciones — 2026-09-10

## Alcance

Este corte atiende el feedback de los flujos administrativos de pedidos y
cotizaciones, sin desplegar ni escribir en staging o producción.

- El selector de productos comienza cerrado. Al enfocar el buscador abre una
  lista tipo acordeón; al escribir filtra por nombre y al agregar un producto
  vuelve a cerrarse. La lista no muestra IDs internos ni nombres de archivos.
- Las líneas del pedido usan una grilla estable de cantidad, precio, descuento
  y total; en tablet y móvil se recomponen en dos y una columna con targets de
  44 px.
- Pedidos y cotizaciones muestran el snapshot del cliente y usan
  `Pendiente por escoger` cuando no existe.
- Cotizaciones abiertas tienen acciones directas para `Pasar a pedido` y
  `Cerrar`, con revisión optimista e idempotencia ya provistas por sus APIs.
- Pedidos exponen cambio de estado en ambos sentidos (`Pendiente`, `Hecho`,
  `Entregado`) y una eliminación protegida. El Worker solo elimina pedidos no
  convertidos, sin pagos, recibos ni saldo pagado, exige `If-Match` e
  idempotencia y conserva un registro de auditoría.

## Evidencia

Se ejecutó el gate completo del workspace con el runtime local de pnpm:

```text
pnpm check
estructura: 21 rutas presentes
lint y formato: aprobados
typecheck: 5 paquetes aprobados
tests: api-contract 75, domain 10, ui 22, admin-ui 383, api-worker 331
inventario: 8 comprobaciones aprobadas
build: admin-ui y Wrangler dry-run aprobados
scan:bundle: 3 archivos sin marcadores de secretos
```

La prueba focal del picker (`NewOrderPage.test.tsx`) confirma que el catálogo
no aparece antes del foco, que se abre al enfocar y que el ID de categoría no se
renderiza. Las pruebas de Worker cubren el `DELETE` con `If-Match`, replay de
idempotencia, auditoría y bloqueo de pedidos convertidos o con dependencias
financieras.

La revisión responsive automatizada conserva el gate móvil existente y las
reglas de recomposición de las listas. La sesión autenticada del navegador
remoto no se usó para afirmar un despliegue: el código queda local hasta un
deploy autorizado.

## Riesgos y rollback

- El borrado es deliberadamente reversible solo antes de que exista historial
  financiero o conversión; en esos casos el Worker devuelve `409` y conserva
  el pedido.
- Un cambio concurrente devuelve `REVISION_CONFLICT`; la UI recarga la versión
  vigente y no pisa cambios ajenos.
- El rollback es retirar este corte/revertir su commit. No requiere migración,
  cambio de secreto ni modificación de recursos remotos.
