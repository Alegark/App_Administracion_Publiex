# Verificación local — listados operativos — 2026-09-10

## Alcance

El corte UI-LISTS recompone los listados de Pedidos, Cotizaciones y Clientes
con el patrón documentado en `STYLE.md`, secciones 29 y 39–44:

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
