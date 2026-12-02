# Propuesta de distribución de listados operativos

Fecha: 2026-09-10. Estado: aprobada e implementada en el corte UI-LISTS.
El patrón implementado se documenta en docs/STYLE.md, se verifica en
`docs/verification/2026-09-10-operational-lists-local.md` y no amplía el
alcance de SPECS.md.
Este documento presenta el diseño solicitado. No sustituye SPECS.md, docs/STYLE.md
ni el estado y orden de trabajo de ROADMAP.md.

## Diagnóstico

Se revisaron las tres capturas del dueño, AGENTS.md, README.md, el estado vigente
de ROADMAP.md, las secciones de clientes, cotizaciones, pedidos y móvil de
SPECS.md, las secciones 5, 14–15, 24–29, 39–44 de docs/STYLE.md, el blueprint visual
y la evidencia de pedidos/cotizaciones del 2026-09-10. Se contrastaron con las
tres páginas, sus CSS y los estilos compartidos de listados.

- Pedidos y Cotizaciones tienen siete pistas, con mínimos de aproximadamente
  900 px antes de sumar gaps y padding. La anchura de la ventana no equivale
  al espacio útil después del sidebar y los márgenes.
- La pista de acciones tiene un mínimo de 240 px y permite wrapping libre.
  Los botones apilados determinan la altura de toda la fila, aunque el resto
  del contenido ocupe dos líneas.
- Clientes da mucho peso a la identidad y mantiene columnas independientes
  para métricas breves. La proximidad entre Saldo y Última compra dificulta
  distinguir los grupos.
- A 1100 px se recomponen las filas como una sucesión de campos, con reglas
  adicionales a 900 px y overrides `!important`. Eso alarga el móvil y hace
  depender la adaptación del viewport en lugar del espacio del listado.
- La evidencia anterior documenta regresiones automatizadas responsive;
  no acredita la calidad visual de este rediseño pendiente.

docs/STYLE.md ya establece lista rica para Pedidos, híbrido para Clientes,
recomposición móvil y densidad moderada. Se conserva la marca, tipografía,
paleta, badges, botones y escala de espaciado vigentes.

## Composición propuesta

### Pedidos y Cotizaciones en escritorio

Cuatro grupos alineados entre encabezado y filas:

| Documento y cliente | Estado | Importe | Acciones |
| --- | --- | ---: | --- |
| **#00003 · Cliente de ejemplo** / 10 sept. 2026 · 1 línea · Rev. 1 | Pendiente | **$15.00** / Saldo $15.00 | Ver · Marcar hecho · Más acciones |
| **#00002 · Empresa de ejemplo** / 1 sept. 2026 · 1 línea · Rev. 1 | Abierta | **$1.23** | Ver · Pasar a pedido · Más acciones |

Los ejemplos son ficticios. La barra `/` representa una segunda línea.
Documento/cliente reciben el espacio flexible; fecha, cantidad y revisión
forman metadatos secundarios. Total y saldo comparten eje derecho; el estado
operativo y Corte solicitado conservan etiquetas distintas.

Separación de 24 px entre grupos y 16 px de padding vertical como punto de
partida con los tokens existentes. Altura natural: no recortar contenido ni
imponer alturas fijas. Nombre largo puede ocupar dos líneas y ampliarse al
abrir la ficha; nunca sustituirlo por un identificador interno.

Acciones de Pedidos:

- Visibles: Ver, Marcar hecho si está pendiente o Entregar si está hecho,
  y Más acciones. Entregado conserva Ver y Más acciones.
- Menú secundario: Editar; Solicitar/Quitar corte cuando corresponda;
  separador y Eliminar con tratamiento destructivo y confirmación vigente.
- Retirar el selector Cambiar estado del listado. Conservar los cambios y
  reversiones en la ficha, utilizando sus reglas y handlers existentes.

Acciones de Cotizaciones:

- Abiertas: Ver, Pasar a pedido y Más acciones; este último ofrece Editar
  y Cerrar con tratamiento destructivo y protecciones existentes.
- Convertidas/cerradas: Ver; no añadir un menú vacío ni operaciones nuevas.

### Clientes en escritorio

Cinco grupos: Cliente, Actividad, Comprado, Saldo y acceso a ficha.
Nombre/tipo/teléfono permanecen juntos. Actividad agrupa el número de pedidos
y la última compra con etiqueta explícita, alejando la fecha del saldo.
Comprado y Saldo conservan columnas separadas para comparar importes entre
clientes; ambos alineados a la derecha. Ver ocupa una pista compacta estable.

### Tablet, ventanas estrechas y móvil

Adaptar por ancho disponible del componente. Punto inicial: composición
horizontal a partir de 960 px útiles; por debajo, fila rica de dos niveles;
a menos de 600 px útiles, tarjeta vertical. Ajustar el umbral si la revisión
con textos largos y zoom demuestra que el contenido necesita más espacio.

Ejemplo móvil de Pedido:

```text
#00003                         Pendiente
Cliente de ejemplo
10 sept. 2026 · 1 línea · Rev. 1

Total $15.00               Saldo $15.00

[Ver] [Marcar hecho] [Más acciones]
```

Los tres controles forman una banda separada del contenido. Si no caben,
la siguiente acción ocupa una línea completa y Ver/Más acciones otra línea
de dos columnas. Sin apilado accidental ni botones cortados. Targets de 44 px
y separación mínima de 8 px. No repetir Cliente, Fecha y Productos como tres
filas etiqueta/valor cuando la agrupación ya explica esos datos.

Clientes utiliza identidad arriba, actividad debajo y Comprado/Saldo como
pareja de métricas con etiquetas; Ver queda al pie. Cotizaciones comparte
el patrón de Pedido, sin inventar saldo ni controles que no correspondan.

## Implementación delimitada

- Alcance inicial: componentes de listado y CSS de OrdersPage, QuotesPage y
  CustomersPage; pruebas de interacción y responsive afectadas.
- Reutilizar el primitive Menu de packages/ui; inspeccionar antes su teclado,
  foco, estados disabled y posicionamiento. Corregirlo solo si es necesario
  para este uso, con regresiones sobre consumidores existentes.
- Compartir la estructura visual y banda de acciones mediante clases o un
  componente pequeño. Cada módulo conserva datos, handlers y reglas propios.
- Aislar estilos del patrón para no alterar automáticamente otros consumidores
  de page.css. No convertir Pagos/Informes en tarjetas por una regla global.
- Tras implementación, verificación y revisión, actualizar las secciones 29,
  39 y 44 de docs/STYLE.md con el patrón aprobado y registrar evidencia y estado
  donde corresponda. No crear nuevas fuentes de requisitos paralelas.
- Sin cambios en API, contratos, esquema, cálculos, permisos ni servicios.

## Alternativas e impacto

Solo aumentar gaps conserva las siete columnas y empeora el espacio disponible.
Scroll horizontal dificulta operar desde móvil y contradice docs/STYLE.md.
Ocultar todas las acciones añade navegación repetitiva; por eso la siguiente
acción permanece visible. La propuesta añade un clic a Editar y operaciones
secundarias, a cambio de filas estables y menos acciones destructivas expuestas.

## Verificación y aceptación

- Gates: pnpm check y revisión visual local en navegador a 1440, 1280, 1024,
  768, 393 y 320 px, además de zoom de 200 % y sidebar visible cuando aplique.
- Usar fixtures sintéticos con múltiples filas, nombres largos, importes
  grandes, cero, sin teléfono, sin compras, sin cliente y todos los estados.
- Verificar encabezados alineados, sin overflow horizontal, importes legibles,
  menús sin recortes por overflow del panel y acciones sin colisiones.
- Teclado: abrir/cerrar menú, Escape, navegación, foco visible y restauración;
  comprobar que abrir el menú no abre la ficha ni ejecuta una mutación.
- Preservar confirmación de Hecho, entrega, conversión, cierre, corte y borrado;
  estados de guardado, errores, conflicto y bloqueo sin conexión.
- Verificar filtros, búsqueda, vacíos, carga, error y reintento. La ausencia
  del selector en el listado no debe retirar los cambios de estado de la ficha.
- Orden: implementar, verificar localmente, revisar código y navegador,
  corregir con la misma identidad Luna max, comprobar y documentar.

## Riesgos, situación local y rollback

El menú puede quedar recortado por paneles con overflow hidden; validar su
posición, viewport y foco. El CSS compartido puede afectar otros listados;
limitar selectores y revisar consumidores si se modifica el primitive.

La inspección encontró la rama codex/admin-analytics-labels con cambios previos
en OrdersPage.tsx, orders.css y OrdersPage.test.tsx que ya retiran el selector.
No se han modificado ni verificado en esta evaluación. Antes de iniciar la rama
corta desde main, aclarar su pertenencia y cierre; no mezclar ni descartar esos
cambios ni prolongar automáticamente esa rama para el rediseño.

La implementación requiere aprobación del corte y Luna max conforme a AGENTS.md.
El cierre Git sigue la decisión 0013 tras los gates. Despliegue no incluido.
Rollback: revertir exclusivamente el commit del rediseño, conservando trabajo
previo; no requiere restauración de datos ni migraciones.
