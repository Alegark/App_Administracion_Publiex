# Verificación local — listados operativos — 2026-09-10

## Alcance

El corte UI-LISTS recompone los listados de Pedidos, Cotizaciones y Clientes
con el patrón documentado en `docs/STYLE.md`, secciones 29 y 39–44:

- filas compactas en escritorio, una fila rica de dos niveles en el ancho
  intermedio y tarjetas en móvil según el ancho útil del contenedor;
- número/estado, cliente, metadatos, importes etiquetados y acciones con
  jerarquía estable;
- `Ver` y la siguiente acción frecuente permanecen visibles, mientras que las
  acciones secundarias viven en un menú accesible;
- el selector de estado no aparece en el listado y las mutaciones existentes,
  sus confirmaciones, el bloqueo sin conexión y los cambios completos en la
  ficha se conservan;
- Clientes concentra el número de pedidos y la última compra en Actividad y
  presenta Comprado y Saldo como pareja etiquetada.

El preview local está fuera del bundle entregable en
`apps/admin-ui/.review-shots/operational-lists/` y usa exclusivamente fixtures
sintéticos. No contiene secretos, no modifica autenticación y no llama a
servicios remotos.

## Gates ejecutados

La ejecución final de `pnpm check` terminó correctamente:

- `verify:structure`: 21 rutas requeridas presentes;
- lint y Prettier: correctos;
- TypeScript: 5 proyectos correctos;
- tests: 823 pruebas correctas;
- inventario: 8 comprobaciones correctas;
- build: TypeScript y Vite correctos;
- Wrangler dry-run: 35 archivos leídos, sin escrituras remotas;
- `scan:bundle`: 3 archivos sin marcadores de secretos.

El primer intento de Vitest dentro del sandbox quedó afectado por `spawn
EPERM`; la ejecución final escalada de `pnpm check` fue la que produjo los
resultados anteriores. No se modificaron staging, producción, secretos,
esquema, datos ni servicios remotos.

## Revisión de navegador

El preview quedó disponible en:

`http://127.0.0.1:5173/.review-shots/operational-lists/preview.html`

La revisión visual real del principal cubrió 1440, 1024, 393 y 320 px y
confirmó las composiciones horizontal, intermedia y móvil, la banda de acciones
sin colisiones, el foco del menú, el panel móvil transparente y la ausencia de
overflow horizontal en 320 px. Mi inspección del tab local confirmó respuesta
HTTP 200 para `preview.html` y su entrada `.tsx`, y que los tres módulos y sus
fixtures sintéticos renderizaban; no agrego anchos de aceptación que no haya
observado.

## Riesgos y rollback

El cambio está limitado a presentación, accesibilidad del menú y pruebas de
consumidores. No cambia contratos, API, esquema ni persistencia. El rollback
es revertir el commit del corte; el servidor Vite y el preview ignorado son
artefactos locales y no forman parte de la entrega.

## Addendum — UI-LIST-ACTIONS — 2026-09-10

Este microcorte conserva el patrón y cambia únicamente la jerarquía de acciones:

- las cotizaciones abiertas muestran `Pasar a pedido` y colocan `Ver` como
  primer ítem de `Más acciones`; `Editar` y `Cerrar` permanecen después;
- las cotizaciones convertidas o cerradas conservan solo el botón visible `Ver`
  y no montan un menú vacío;
- los pedidos pendientes muestran `Hecho`, con el callback `done`, la
  confirmación y el recordatorio existentes sin cambios.

Los focales de OrdersPage y QuotesPage pasaron 12 tests, y el primitive Menu
pasó 2 tests. El `pnpm check` final del microcorte pasó con 825 tests y 8
comprobaciones de inventario. El preview local siguió sirviendo en la URL
anterior; la inspección de escritorio mostró la cotización abierta con
`Pasar a pedido` y `Más acciones`, y el menú abierto en el orden `Ver`,
`Editar`, `Cerrar`. La revisión responsive compacta y móvil permanece cubierta
por la evidencia visual del corte UI-LISTS anterior.
