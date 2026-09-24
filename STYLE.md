# STYLE.md — Publiex Administrativo

> **Estado:** Guía de referencia UX/UI V1 — diseño final aún abierto  
> **Última revisión:** 2026-09-04
> **Propósito:** Fuente de verdad visual para modelos/agentes que creen componentes.  
> **Especificación funcional/técnica:** `SPECS.md`.

---

# 0. Contrato visual para modelos

1. Este archivo manda sobre decisiones UX/UI.
2. No cambiar la identidad de Publiex por una estética genérica.
3. No agregar colores de marca nuevos sin aprobación.
4. No convertir el administrativo en un dashboard saturado de tarjetas.
5. No crear formularios extensos si pueden simplificarse.
6. Desktop y móvil comparten sistema, pero no deben ser una copia 1:1.
7. La interfaz debe reducir tiempo operativo.
8. Toda acción frecuente debe ser fácil de localizar.
9. Claridad antes que decoración.
10. La web y el repositorio actuales ya fueron auditados; consultar el informe
    citado en `AGENTS.md` solo cuando una tarea dependa de esa baseline.

---

# 1. Colores de marca — fijos

```css
--brand-blue: #240095;
--brand-yellow: #fcc71e;
--brand-white: #ffffff;
```

## Azul `#240095`

Uso principal:

- botón primario;
- navegación activa;
- enlaces importantes;
- foco/selección;
- encabezados/accent;
- datos destacados;
- elementos principales de marca.

No usar como fondo de todas las secciones.

## Amarillo `#fcc71e`

Uso:

- acentos pequeños;
- highlights de marca;
- elementos promocionales;
- indicadores seleccionados cuando tenga sentido.

No usarlo para todos los CTA ni convertirlo automáticamente en color de warning.

## Blanco `#ffffff`

Uso dominante:

- fondo principal;
- superficies;
- tarjetas;
- formularios;
- documentos.

La app debe sentirse clara, limpia y con mucho blanco.

---

# 2. Neutros baseline

Neutros vigentes de la aplicación administrativa:

```css
--bg: #ffffff;
--surface: #ffffff;
--surface-subtle: #f8f9fc;

--text-primary: #17151f;
--text-secondary: #666272;
--text-muted: #8b8795;

--border: #e7e5ec;
--border-strong: #d4d0dc;
```

No hardcodear por componente; usar tokens.

Cambiar esta escala requiere una decisión visual explícita, no otra auditoría.

---

# 3. Colores semánticos

No forman parte de la marca.

Usar semánticos moderados para:

- success;
- warning;
- danger;
- info.

Reglas:

- verde: pagado/hecho/operación correcta;
- ámbar: atención real;
- rojo: error, fallo o acción destructiva;
- violeta Publiex: selección, estado normal, acción primaria.

### Regla crítica

**Pendiente NO debe verse como error ni advertencia.**

Un pedido pendiente es normal.

---

# 4. Tipografía

La web publicada y la rama activa del repositorio usan **Plus Jakarta Sans**. Es la familia de marca que debe reutilizarse en la aplicación administrativa, siempre que la licencia/forma de carga quede incluida en el proyecto.

```css
font-family:
  "Plus Jakarta Sans",
  sans-serif;
```

No mezclar familias sin necesidad.

Señales visuales verificadas en la web actual:

- fondo general `#fbfaf9` aproximado;
- texto principal `#1a1a1a` aproximado;
- header blanco de 65 px en desktop;
- controles rectangulares con radio de 6 px;
- filtros de categoría en píldora;
- azul `#240095` confirmado en selección y acciones primarias;
- cards blancas con bordes tenues y jerarquía compacta.

Estas señales son referencia de continuidad de marca, no obligación de copiar la composición del catálogo dentro del administrativo.

---

# 5. Principio UX principal

> **El dueño debe poder operar el sistema mientras trabaja, no sentarse a “hacer administración”.**

Reducir:

- escritura;
- clics;
- navegación;
- decisiones repetitivas;
- confirmaciones innecesarias.

Priorizar:

- autocompletado;
- valores por defecto;
- búsqueda;
- acciones directas;
- edición contextual;
- formularios progresivos;
- siguiente acción clara;
- preservación de contexto.

---

# 6. Personalidad visual

Debe sentirse:

- Publiex;
- moderno;
- limpio;
- rápido;
- profesional;
- ligero;
- utilitario.

No debe sentirse:

- ERP antiguo;
- template administrativo genérico;
- página promocional;
- dashboard fintech lleno de cards;
- interfaz pesada.

---

# 7. Desktop layout

Objetivo mínimo cómodo:

- 1366 × 768;
- optimizado también para 1920 × 1080.

Estructura:

```text
┌─────────────────────────────────────────────────────────────┐
│ Header / Search / Quick actions                            │
├──────────────┬──────────────────────────────────────────────┤
│ Sidebar      │                                              │
│              │               Content                        │
│              │                                              │
└──────────────┴──────────────────────────────────────────────┘
```

Sidebar fija/colapsable.

Contenido con padding consistente y sin pegarse a bordes.

---

# 8. Navegación desktop

Orden:

```text
Dashboard
Pedidos
Cotizaciones
Clientes
Productos
Pagos
Marketing
Página web
Informes
Configuración
```

Agrupación visual discreta opcional:

- Operación
- Catálogo
- Comercial
- Página web
- Sistema

No crear árboles profundos.

Preferir tabs/filtros internos.

---

# 9. Header

Debe incluir:

- búsqueda global;
- `+ Nuevo`;
- estado de servicio/publicación discreto;
- acceso de usuario/configuración si hace falta.

`+ Nuevo` puede ofrecer:

1. Nuevo pedido
2. Registrar pago
3. Nuevo cliente
4. Nueva cotización
5. Nuevo producto

---

# 10. Búsqueda global

Placeholder:

```text
Buscar cliente, pedido, teléfono, RIF...
```

Resultados agrupados:

```text
CLIENTES
PEDIDOS
COTIZACIONES
PRODUCTOS
```

Debe funcionar bien con teclado.

---

# 11. Dashboard desktop

## Objetivo

Responder en segundos:

- ¿cuánto se vendió este mes?
- ¿qué pedidos siguen pendientes?
- ¿qué está hecho por entregar?
- ¿qué falta cobrar?
- ¿qué necesita atención?
- ¿qué pasó recientemente?

## Métricas superiores

Principal:

```text
Ventas del mes
$X
```

Secundarias:

- Por cobrar
- Pedidos pendientes
- Hechos por entregar

Máximo 4 métricas principales visibles arriba.

No mostrar ticket promedio.

## Gráfico del mes

Preferencia:

- barras;
- una barra por día;
- barras delgadas;
- 28–31 barras sin saturar;
- eje X con etiquetas espaciadas;
- tooltip con fecha, ventas y cantidad de pedidos.

Labels de ejemplo:

- 1
- 5
- 10
- 15
- 20
- 25
- 31

Rangos largos:

- agrupar por semana o mes.

## Pedidos pendientes

Lista accionable, no tabla enorme.

Ejemplo:

```text
#0154 · Carlos Martínez
2 productos · $120
Pagado $60 · Pendiente $60
Corte solicitado

[Marcar hecho]
```

## Necesita atención

Lista compacta:

```text
3 pedidos hechos llevan varios días sin entregar      Ver
2 clientes tienen saldo pendiente                     Ver
5 cotizaciones llevan +3 días abiertas                Revisar
8 clientes llevan +6 meses sin comprar                Ver
```

No usar cards gigantes.

## Actividad reciente

Compacta y automática:

- pedido creado;
- pago;
- cotización convertida;
- entregado.

## Insights de ficha de cliente

En el tab Resumen, después de la actividad reciente, mostrar un bloque
compacto con:

- una métrica visible de **Unidades compradas**;
- hasta cinco productos frecuentes, con nombre a la izquierda y
  `unidades · pedidos` alineados a la derecha;
- una nota importante con fondo amarillo suave únicamente cuando exista.

El bloque usa el mismo ancho máximo legible del contenido comercial, bordes y
radios del sistema, y no se convierte en una tarjeta gigante. Los nombres
largos deben envolver sin romper la cuadrícula. En móvil se apila en una sola
columna y los metadatos de cada producto pasan debajo del nombre, alineados a
la izquierda. Los estados de carga y error ocupan el mismo bloque y ofrecen un
reintento táctil de al menos 44 px.

## Oportunidades

Máximo pocas sugerencias.

Ejemplo:

```text
8 clientes valiosos llevan +6 meses sin comprar
[Ver clientes]
```

---

# 12. Estados visuales del pedido

## Pendiente

- normal;
- neutro/violeta suave;
- no warning;
- puede mostrar `hace X días`.

## Hecho

- success;
- si requiere recordatorio, el recordatorio aparece aparte.

## Entregado

- final;
- success/neutral.

## Corte solicitado

- badge secundario;
- no reemplaza el estado principal;
- compacto.

---

# 13. Estado de pago

Separado del pedido:

- Pendiente
- Parcial
- Pagado

Ejemplo válido:

```text
Pedido: Pendiente
Pago: Parcial
```

Saldo pendiente se muestra neutral.

No usar automáticamente “moroso”.

---

# 14. Botones

## Primario

- fondo `#240095`;
- texto blanco.

## Secundario

- blanco;
- borde neutro;
- texto oscuro/violeta.

## Amarillo

Usar como acento, no como CTA universal.

## Destructivo

Color semántico danger.

---

# 15. Tamaños de controles

Desktop:

- compactos, pero cómodos.

Móvil:

- target táctil mínimo aproximado 44 px;
- botones primarios full-width cuando convenga;
- suficiente separación.

## Selectores visuales y listboxes

Los campos con un conjunto finito de opciones usan el selector compartido de
Publiex (`Select`), no el menú desplegable nativo del navegador cuando exista
una superficie visual propia (por ejemplo, Productos, Pagos e Informes).

Reglas del control:

- el disparador visible se presenta como un `combobox` con borde, foco y
  chevron coherentes con los demás campos;
- las opciones se muestran en un `listbox` propio, con estados `hover`, activo,
  seleccionado y deshabilitado; el menú debe quedar por encima de tarjetas y
  modales sin recortarse;
- debe poder abrirse y confirmarse con ratón, teclado (flechas, Home/End,
  Enter/Espacio y Escape) y lectores de pantalla mediante ARIA;
- el área táctil mínima es de 40 px en escritorio y 44 px en móvil; las
  opciones móviles conservan también 44 px para evitar errores de selección;
- el `<select>` nativo, si se conserva para compatibilidad de formularios, se
  mantiene oculto y fuera del orden de foco: nunca deben aparecer dos
  controles visibles para el mismo campo;
- el ancho sigue la grilla del formulario, permite texto largo con elipsis y
  no provoca desplazamiento horizontal en 393 px.

---

# 16. Formularios

Nunca mostrar un formulario largo si la tarea puede completarse con menos datos.

## Creación rápida de cliente

Persona:
- Nombre obligatorio.

Empresa:
- Razón social obligatoria.

Otros campos opcionales en quick-create.

Ficha completa después.

## Pedido

Flujo visual natural:

1. cliente;
2. productos;
3. total/pago;
4. guardar.

No usar wizard rígido con “Siguiente” si solo añade clics.

---

# 17. Paneles laterales

Usar drawer/side panel para:

- resumen de cliente;
- registrar pago;
- nota;
- especificaciones;
- detalles rápidos.

No meter formularios enormes.

Si la tarea crece, abrir página completa.

---

# 18. Modales

Usar solo para:

- confirmación real;
- acción pequeña;
- destructivo/riesgo.

No encadenar modales.

---

# 19. Confirmaciones

Confirmar cuando importe:

- cierre masivo;
- restaurar backup;
- cambiar secuencia;
- destructivo;
- marcar Hecho y preguntar si enviar correo.

No confirmar:

- cada estado normal;
- guardar nota;
- filtros;
- abrir chat.

---

# 20. Nuevo pedido desktop

Estructura sugerida:

```text
Nuevo pedido

Cliente
[Buscar...] [+ Crear cliente]

Productos
[Buscar producto...]

Producto
Tamaño
Cantidad
Precio
Descuento aplicado
Total

[+ Agregar producto]
[+ Personalizado]

Resumen
Subtotal
Descuento general
IVA si aplica
Total

Pago
[Completo] [Parcial] [Sin pago]

[Guardar pedido]
```

Mantener totales visibles.

---

# 21. Selector de producto

Búsqueda primero.

Ejemplo:

```text
Hablador L
Tamaño: Carta
$10
```

Si tiene tamaños, selector simple.

Si un producto o variante tiene precio exacto `0 USD`, mostrar `Gratis` en lugar de `$0`, `0 USD`, vacío o “sin precio”. El valor persistido sigue siendo cero y puede coexistir con otras variantes pagas.

Mostrar solo especificaciones importantes.

No mostrar ficha completa en mitad de un pedido.

---

# 22. Descuento por cantidad

Visual explícito:

```text
Cantidad: 12
Precio base: $10/u
Oferta aplicada: -$0.50/u
Precio final: $9.50/u
```

Debe quedar claro que:

- es por unidad;
- es USD fijo;
- no porcentaje.

Recalcular en vivo.

---

# 23. Producto personalizado

```text
Descripción
Cantidad
Precio

[ ] Guardar como producto para futuras ventas
```

Por defecto OFF.

Si activa:

- abrir Productos con datos precargados;
- conservar pedido actual.

---

# 24. Ficha del pedido

Jerarquía:

1. número + estado;
2. cliente;
3. productos;
4. totales;
5. pagos/saldo;
6. producción;
7. notas;
8. actividad.

Acciones:

- editar productos;
- registrar pago;
- marcar hecho;
- marcar entregado;
- abrir WhatsApp;
- recibo;
- ver cliente.

---

# 25. Modificación de cantidad

Debe sentirse directa:

```text
Portateléfono
Cantidad 10 -> 15
```

Actualizar inmediatamente:

- descuento;
- total;
- saldo.

No obligar a crear otra compra.

---

# 26. Marcar Hecho

Después del click:

```text
Pedido marcado como hecho.

¿Quieres avisar al cliente por correo?
[Enviar ahora] [Ahora no]
```

Preferir confirmación contextual/toast action antes que modal grande.

---

# 27. Cotizaciones

La creación reutiliza visualmente la lógica del pedido.

Diferencias:

- título `Nueva cotización`;
- sin pago obligatorio;
- acciones de presupuesto;
- estado de cotización.

Ficha:

```text
Cotización #00004
$X
Hace 4 días

[Convertir en pedido]
[Cerrar]
```

---

# 28. Visibilidad de cotizaciones antiguas

El listado de Cotizaciones muestra por defecto las creadas en los últimos 30
días. El control `Mostrar anteriores` retira ese filtro y permite consultar el
histórico completo; el texto debe dejar claro que las anteriores se ocultan
solo de la vista y no se borran. El control conserva su estado accesible y se
combina con búsqueda, estado y la insignia `Web · Pendiente de revisión`.

En móvil la búsqueda ocupa el ancho disponible y el control queda en una línea
propia con un target mínimo de 44 px. En escritorio pueden compartir la fila de
filtros sin comprimir el campo de búsqueda.

---

# 29. Clientes

Lista compacta:

```text
Carlos Martínez
0414...
18 pedidos · $1.430
Última compra: hace 12 días
Saldo: $60
```

Evitar 12 columnas si una fila rica funciona mejor.

La lista puede abrir un panel de `Filtros avanzados` debajo de los tabs. El
panel usa chips segmentados para `Cualquier actividad`, `3 meses`, `6 meses`,
`1 año` y `Personalizada`; al elegir la última opción muestra una fecha
`Sin compras desde`. Los umbrales `Gasto mínimo (USD)` y `Pedidos mínimos` se
presentan como campos compactos, con `Aplicar filtros`, `Cancelar` y `Limpiar`.

Reglas visuales:

- el botón del panel comunica su estado con `aria-expanded` y el número de
  filtros activos aparece como badge discreto;
- los chips seleccionados usan el color de marca y `aria-pressed`, mientras
  los no seleccionados mantienen contraste y borde neutro;
- no usar el `<select>` nativo para este grupo; los controles deben seguir la
  capa visual de la aplicación;
- en escritorio los campos se distribuyen en una grilla de tres columnas sin
  estirar el panel; en móvil pasan a una sola columna y las acciones ocupan el
  ancho disponible;
- el estado vacío explica cuándo no hay coincidencias por filtros y conserva
  un reintento visible para errores.

En la lista operativa, Clientes conserva cinco grupos: Cliente, Actividad,
Comprado, Saldo y Ficha. Actividad junta el número de pedidos y la última
compra; Comprado y Saldo forman una pareja comparable y Ver queda en un pie
compacto. En ventanas estrechas se mantiene la identidad arriba, la actividad
debajo y las métricas con sus etiquetas.

---

# 30. Ficha del cliente

Cabecera:

```text
Carlos Martínez                Persona

$1.430       18          $60          08 Ago
Comprado     Pedidos     Saldo        Última compra
```

Acciones:

- Nuevo pedido;
- Cotización;
- Abrir WhatsApp;
- Enviar correo.

Tabs:

```text
Resumen
Pedidos
Cotizaciones
Pagos
Datos
Notas
```

---

## 30.1 Bandeja de Google Contacts

La revisión vive en Clientes. Ajustes solo muestra la cuenta enmascarada, el
alcance de solo lectura, el grupo comercial (si existe), la última
sincronización correcta, la próxima elegibilidad aproximada y las acciones
`Conectar/Reautorizar` y `Desconectar`. Desconectar siempre pide confirmación y
no comunica borrado de Clientes.

La bandeja separa `Nuevos`, `Coincidencias`, `Conflictos`, `Inválidos` y
`Eliminados en Google`. Cada propuesta muestra origen, valor normalizado,
Cliente candidato y resolución explícita: teléfono canónico, nombre/tipo,
correo, `whatsapp_available` y aceptar/rechazar. La acción de confirmar queda
deshabilitada mientras exista una fila seleccionada sin resolución válida.

En escritorio la propuesta puede usar una tabla rica sin comprimir nombres ni
teléfonos. En 393 px las filas pasan a tarjetas apiladas, los campos ocupan el
ancho disponible y todos los controles mantienen un objetivo mínimo de 44 px.
Los estados de carga, sin conexión, error y reautorización son visibles en la
misma superficie; una acción solo se presenta completada después de la
respuesta confirmada del Worker. No se muestran tokens, respuestas crudas ni
PII adicional.

---

# 31. Notas importantes

Mostrar de forma visible pero discreta:

```text
★ Nota importante
Texto...
```

Puede aparecer al crear pedido.

No alerta roja.

---

# 32. Productos — editor

Tomar como referencia conceptual el editor actual de la web.

Secciones:

1. información general;
2. imágenes;
3. tamaños y precios;
4. especificaciones;
5. ofertas por cantidad;
6. publicación web.

Si es largo, usar secciones/cards/acordeones bien jerarquizados.

No una pared de inputs.

---

# 33. Switch de publicación web

Debe ser obvio:

```text
Mostrar en página web   [ ON ]
```

Explicación corta:

- ON: visible públicamente;
- OFF: uso interno solamente.

No confundir con producto activo/inactivo.

---

# 34. Lista de productos

Mostrar:

- miniatura;
- nombre;
- categoría;
- precio/base;
- estado;
- visibilidad web;
- dato comercial útil.

Ejemplo:

```text
[img] Hablador L
Habladores · $4.00
Activo · Web ON
```

Acciones rápidas:

- editar;
- activar/desactivar;
- switch web.

---

# 35. Categorías

Mantener simples:

- listado;
- agregar;
- editar;
- desactivar cuando aplique.

Mismas categorías alimentan web pública.

---

# 36. Módulo Página web

Tabs:

```text
Resumen
Analíticas
Tasa de cambio
Publicación
Banners
```

## Resumen

Mostrar:

- catálogo publicado;
- tasa publicada;
- última actualización;
- métricas disponibles.

Acciones:

- actualizar tasa;
- ver analíticas;
- publicar cambios.

## Tasa

```text
Tasa actual
1 USD = X Bs

Última actualización
...

[Cambiar tasa]
```

Historial debajo.

## Publicación

Estados:

```text
✓ Publicado
↻ Publicando
! Error
○ Sin conexión
```

No mostrar stack traces.

En WEB-A1, Analíticas y Publicación real se muestran como estados explicativos.
WEB-A2a conecta Banners con una lista de tarjetas y un editor responsive para
metadatos, estado y orden. La imagen debe mostrar `Imagen pendiente` hasta que
R2 entregue una miniatura real; no usar recuadros rotos ni datos de demostración
para aparentar carga o publicación.

### Analíticas web — reglas responsive WEB-A3/WEB-A4

- El periodo se elige con controles visibles `Hoy`, `3 días`, `7 días`, `30 días`,
  `Mes actual` y `Personalizado`; `7 días` es el estado inicial. El control activo
  usa el mismo tratamiento violeta de los tabs y no un `<select>` nativo visible.
- El gráfico mantiene todos los puntos en una sola fila: ningún rango puede
  crear una segunda línea ni envolver las barras como un calendario. Cada barra
  representa un día; el eje horizontal muestra el número de día y el eje
  vertical muestra la cantidad, con marcas de máximo, mitad y cero. La leyenda
  y el título deben indicar si la serie es `Visitas` (Cloudflare confirmado) o
  `Eventos comerciales` (Turso).
- La serie actual representa eventos comerciales confirmados (clics en Agregar e
  intentos por WhatsApp). Visitas y vistas de página se muestran como `No
  disponible` hasta que Cloudflare Web Analytics entregue esos datos; no usar
  ceros o barras de tráfico inventadas.
- Cuando `traffic.status` es `ok` y existe `traffic.daily`, el panel muestra
  `Visitas por día`, conserva `traffic.daily` separado de los eventos
  comerciales y cada tooltip identifica fecha, visitas y vistas de página.
  Con `not_configured`, `unavailable` o una serie vacía, vuelve al gráfico de
  eventos comerciales y mantiene `No disponible` para las métricas técnicas.
- La fuente técnica se consulta exclusivamente desde el Worker. El estado de
  configuración, indisponibilidad o timeout se comunica con una advertencia
  breve y accionable; nunca se muestran tokens, errores internos ni PII.
- En escritorio las barras ocupan el ancho disponible. En móvil el panel nunca
  produce overflow de documento: si el rango es largo, solo el viewport interno
  del gráfico puede desplazarse horizontalmente, con foco visible y etiquetas
  accesibles por día.

### Banners — reglas responsive WEB-A2a

- Escritorio: tarjeta en tres zonas estables (placeholder de imagen, contenido,
  acciones); título/subtítulo no empujan los botones fuera del panel.
- Tablet: la tarjeta puede apilar acciones debajo del contenido sin scroll
  horizontal.
- Móvil (393 px): imagen arriba, contenido debajo y acciones en una cuadrícula
  de botones de ancho uniforme; el editor usa una sola columna y conserva los
  campos etiquetados.
- El orden se comunica con botones `Subir banner`/`Bajar banner` accesibles;
  activar/ocultar y eliminar mantienen el mismo eje visual.

---

# 37. Marketing

Vistas:

```text
Clientes para contactar
Campañas
Plantillas
```

## Clientes para contactar

Filtros tipo chips/controls:

- 3 meses;
- 6 meses;
- 1 año;
- gasto;
- cantidad de pedidos;
- personalizado.

Fila:

```text
Carlos
Última compra: hace 7 meses
Total histórico: $860
Producto frecuente: Portateléfonos

[Ver] [WhatsApp] [Correo]
```

La vista previa server-side de audiencia puede mostrarse como un bloque previo
con el título `Vista previa de audiencia`. Sus filtros se presentan como chips
combinables (inactividad, gasto y pedidos), nunca como un `<select>` nativo. Las
filas deben mantener cuatro ejes compactos en escritorio (cliente/correo,
última compra, gasto histórico y pedidos) y pasar a tarjetas de dos columnas en
móvil, con paginación visible y sin scroll horizontal.

Cuando la vista previa se use para una campaña, el editor muestra tres opciones
visibles y equivalentes: `Todos`, `Segmento` y `Selección manual`. `Segmento`
debe mostrar el resumen de filtros elegido y el número de destinatarios
congelados en el borrador; no debe mostrar un selector nativo ni permitir que el
navegador edite la lista de destinatarios resuelta por el servidor. El botón
`Usar en campaña` conserva únicamente el filtro (sin paginación) y abre el
editor con ese segmento seleccionado. En móvil, las opciones ocupan el ancho
disponible en una sola columna, el resumen se apila y el conteo permanece
legible sin desbordamiento.

## Campaña

```text
Destinatarios
[segmento...]

38 clientes

Asunto
...

Mensaje
...

[Previsualizar]
[Enviar]
```

Siempre mostrar número de destinatarios antes de envío masivo.

## Plantillas reutilizables

El panel de `Plantillas` usa una colección de tarjetas compactas dentro del
contenedor de Marketing. Cada tarjeta mantiene el mismo eje para nombre,
estado, fecha de actualización y acciones; `Usar en campaña`, `Editar`,
`Activar`/`Desactivar` y `Archivar` son botones de tamaño consistente y nunca
se sustituyen por controles nativos del navegador.

- El estado de carga, error y vacío ocupa el mismo ancho del panel y ofrece un
  único reintento visible cuando corresponde.
- `Nueva plantilla` y `Editar` abren un modal con nombre interno, asunto,
  cuerpo multilínea y switch de activación. Los campos tienen etiquetas,
  mensajes de validación y foco inicial; el cuerpo envuelve palabras largas y
  conserva saltos de línea sin desbordar.
- `Archivar` requiere confirmación explícita y explica que la plantilla dejará
  de aparecer en la lista. Las acciones destructivas usan el estilo de peligro
  compacto, alineado con las demás acciones del sistema.
- En escritorio, la tarjeta muestra detalles y acciones en una cuadrícula
  estable. En tablet y 393 px, los detalles pasan a una columna y las acciones
  se apilan o se distribuyen a ancho uniforme sin scroll horizontal; el modal
  respeta los márgenes del viewport y mantiene el pie de acciones visible.
- `Usar en campaña` solo precarga el editor; la UI no interpola marcadores ni
  promete envío. Los avisos de éxito/error usan el toast global y no desplazan
  el contenido.

## Resultados de campañas

Cada campaña puede abrir un panel/modal de `Resultados` sin abandonar el centro
de Marketing. El resumen debe separar visualmente:

- total de destinatarios;
- en cola, en proceso, enviados, con error y no preparados;
- eventos aceptados, fallos temporales y fallos permanentes;
- fecha y hora de la última actividad.

El panel usa una cuadrícula de tarjetas compactas con etiquetas explícitas,
alineación uniforme y números legibles. En escritorio se permiten tres
columnas; en tablet se reducen a dos y en 393 px se apilan a una columna. Los
eventos secundarios se presentan como una lista de pares etiqueta/valor, con
los valores alineados a la derecha y sin desbordamiento horizontal.

Durante la consulta se muestra un estado de carga accesible; ante un fallo se
muestra un mensaje breve y `Reintentar` en el mismo panel. El pie conserva
`Cerrar` visible y el modal respeta márgenes del viewport. El texto aclara que
son resultados del procesamiento local del outbox y no métricas de apertura,
respuesta o compra atribuida.

---

# 38. Informes

Navegación:

```text
Ventas
Productos
Clientes
Pagos
```

Cada categoría:

- presets;
- filtros;
- preview.

## Vista previa

Debe parecer el resultado final:

- encabezado;
- KPI;
- gráfico;
- tabla;
- filtros aplicados.

Después:

```text
[Exportar PDF]
[Exportar Excel]
[Exportar CSV]
```

Mostrar solo formatos relevantes.

## Comparación de meses

Visual preferido: barras comparativas.

```text
Agosto    ███████████  $4.850
Enero     ███████      $3.200
Febrero   █████████    $4.100
```

---

# 39. Responsive/mobile light

Principio:

**No encoger desktop. Recomponer.**

## Navegación móvil

Recomendación:

```text
Inicio
Pedidos
Cotizaciones
Clientes
Más
```

`Más`:

- Productos;
- Pagos;
- Marketing;
- Página web;
- Informes resumidos;
- Configuración si hace falta.

Puede usarse hamburger si el layout existente lo justifica.

No poner 10 items permanentes abajo.

## Dashboard móvil

```text
Ventas del mes
$4.860

Pendientes     7
Por entregar   3
Por cobrar     $430

[+ Pedido]
[+ Cotización]

Actividad reciente
```

Gráfico compacto/opcional; no dominar pantalla.

## Cotización móvil

Debe ser excelente.

Prioridades:

- cliente;
- producto;
- cantidad;
- descuento;
- total;
- preview;
- WhatsApp.

Puede usar sticky footer:

```text
Total $X         [Vista previa]
```

## Listas móviles

Usar filas/cards verticales.

No tablas anchas.

```text
#0154
Carlos Martínez
$120
Pendiente · Pago parcial

[Marcar hecho]
```

Los listados operativos adaptan su composición al ancho útil del contenedor:
usan una fila horizontal desde aproximadamente 960 px, una fila rica de dos
niveles entre 600 y 959 px y tarjetas por debajo de 600 px. En Pedidos y
Cotizaciones la tarjeta ordena número/estado, cliente, fecha/cantidad/revisión,
importes etiquetados y banda de acciones. Cliente y metadatos ocupan todo el
ancho; el siguiente paso puede ocupar una línea completa. Mantener 16 px de
padding de tarjeta, 12 px entre tarjetas y targets de al menos 44 px.

## Drawers móvil

Un drawer desktop puede convertirse en:

- bottom sheet;
- full-screen sheet;
- página temporal.

No mantener un panel lateral estrecho en móvil.

---

# 40. Accesibilidad

- contraste suficiente;
- teclado en desktop;
- foco visible;
- no comunicar estado solo por color;
- labels correctos;
- targets táctiles cómodos;
- iconos con texto/tooltip si no son obvios;
- respetar zoom.

Los menús de acciones deben enfocar la primera opción al abrir, saltar opciones
deshabilitadas, recorrer con flechas, cerrar con Escape y restaurar el foco al
disparador; los separadores y acciones destructivas conservan semántica
visible.

---

# 41. Espaciado

Usar escala consistente:

```text
4
8
12
16
24
32
48
```

No valores aleatorios por componente.

Desktop: densidad moderada, no excesivamente aireada.

Las bandas de acciones usan al menos 8 px entre controles; las tarjetas usan
12–16 px entre elementos y 16 px de padding.

---

# 42. Radios y sombras

Baseline vigente:

- radio moderado;
- no usar pills para todo;
- sombras suaves;
- bordes para separar superficies.

Evitar:

- glassmorphism;
- sombras pesadas;
- gradientes decorativos excesivos.

---

# 43. Iconografía

V1 usa `lucide-react` como librería única de iconos.

- stroke consistente;
- no mezclar estilos;
- destructivos claramente distinguibles.

Tamaños de referencia: 16–18 px en acciones de lista y encabezados, 20 px en
navegación móvil, 14–18 px en estados y badges.

---

# 44. Tabla vs lista

Tabla cuando comparar columnas sea la tarea.

Lista rica cuando el usuario deba actuar sobre elementos.

Preferencias:

- Pedidos: lista rica.
- Informes: tabla/gráfico.
- Clientes: híbrido.
- Pagos: tabla compacta.

En tablas y listas con encabezado, cada etiqueta debe compartir exactamente la
misma pista de columna que su valor: importes y acciones se alinean al extremo
derecho, mientras que cantidades conservan un eje estable entre filas. En la
lista de Pedidos, la cantidad y `línea(s)` se presentan juntas en una sola fila
en escritorio; en móvil la etiqueta queda a la izquierda y el grupo de valor
se mantiene unido a la derecha sin desbordamiento.

Pedidos y Cotizaciones usan cuatro grupos: Documento y cliente, Estado,
Importe y Acciones. En el ancho intermedio los tres primeros permanecen
alineados y Acciones ocupa un segundo nivel; en móvil se usa la tarjeta rica
indicada en esta sección, sin selector de estado en el listado. Clientes usa
cinco grupos y concentra Actividad.

---

# 45. Empty states

No dejar páginas vacías sin guía.

```text
Todavía no hay cotizaciones.

[Crear cotización]
```

No usar ilustraciones enormes.

---

# 46. Loading

La interfaz debe sentirse inmediata.

No spinner global por cada acción.

Usar:

- skeleton cuando realmente carga;
- indicador pequeño;
- optimistic UI cuando sea seguro.

Una acción de red solo puede mostrarse como completada después de recibir
confirmación del servidor. La optimistic UI se limita a cambios reversibles.

---

# 47. Sin conexión

Mostrar discreto:

```text
Sin conexión
Este cambio aún no se guardó. Recupera la conexión y vuelve a intentarlo.

[Reintentar]
```

No prometer operación offline ni sincronización posterior. Conservar en memoria
el formulario actual cuando sea seguro. Bloquear escrituras y mostrar un estado
accionable cuando una lectura operativa tampoco pueda completarse.

---

# 48. Errores

Claros y accionables.

```text
No se pudo guardar el producto.
No se aplicaron cambios. Revisa tu conexión e inténtalo nuevamente.

[Reintentar]
```

No mostrar códigos internos salvo detalle técnico.

---

# 49. Toasts

Usar para:

- guardado;
- pago registrado;
- publicación;
- backup.

No acumular.

No usar toast como único lugar de información crítica.

---

# 50. PDFs/documentos

La UI y PDFs comparten marca, pero el documento conserva su plantilla.

Referencia principal:

- `Presupuesto-00004.pdf`.

Preservar:

- composición;
- jerarquía;
- azul Publiex;
- amarillo/acento;
- logo;
- tablas;
- secciones;
- página referencial.

No rediseñar radicalmente sin aprobación.

---

# 51. Preview de presupuesto

Mostrar PDF final dentro de app.

Acciones:

```text
[Descargar PDF]
[Imprimir / PDF]
[Enviar correo]
[Abrir WhatsApp]
```

Página referencial opcional.

PDF final en formato de impresión/A4 según plantilla.

## Referencias visuales del presupuesto

- El preview ofrece un bloque opcional de `Imágenes de referencia` separado de
  las acciones principales; el contador muestra `seleccionadas/máximo` y no
  altera el total ni el snapshot comercial.
- Las portadas y demás media lista de los productos se muestran como opciones
  con miniatura, nombre, dimensiones y casilla accesible. Solo se incluyen
  imágenes con estado listo; media pendiente o retirada no aparece.
- `Adjuntar imagen` permite usar un archivo autorizado de forma temporal para
  ese PDF. El archivo no se guarda como media del catálogo, y el texto cercano
  debe aclarar esa consecuencia.
- Escritorio: opciones en una cuadrícula de dos columnas con la miniatura,
  casilla y texto en ejes estables. Móvil (393 px): una columna, botón de
  adjuntar a ancho completo y ningún scroll horizontal.
- Descargar o imprimir el presupuesto con al menos una referencia añade una
  segunda página A4 titulada `Referencias visuales`; si una URL privada falla,
  el PDF principal se conserva y se comunica el estado sin mostrar recuadros
  rotos.

## Exportación local de recibos

- El preview ofrece `Descargar PDF`, `Imprimir / PDF` y `Cerrar` en una barra
  flexible; los controles pueden envolver sin desbordar el modal.
- `Descargar PDF` comunica el estado `Generando PDF…`, se desactiva durante la
  operación y muestra un mensaje de error accesible si el navegador no puede
  iniciar la descarga.
- En móvil la barra pasa a varias filas y el recibo conserva scroll horizontal
  únicamente dentro de la tabla cuando las seis columnas A4 no caben; el resto
  del modal no crea overflow de página.
- La plantilla mantiene ejes consistentes para cantidad, precio, descuento y
  total, usa cifras tabulares y conserva la jerarquía de marca del recibo.
- La exportación local puede usar el logo de la interfaz o el fallback
  vectorial; no mostrar recuadros de imagen rotos ni contenido de demostración.

## PDFs temporales y artefactos históricos

- El preview genera el PDF desde el snapshot inmutable en memoria cuando el
  usuario pulsa `Descargar PDF` o `Imprimir / PDF`; no muestra un panel de
  documentos guardados ni una acción de persistencia.
- La URL del Blob de descarga es temporal y se revoca al terminar. El archivo
  que el usuario descarga queda bajo su control, fuera del almacenamiento de
  Publiex.
- Las rutas privadas de lectura y retirada del Worker solo sirven para
  artefactos históricos creados antes de la decisión de generación bajo
  demanda. No se construyen URLs R2 ni se muestran claves en la interfaz.

---

# 52. Estados visuales resumidos

## Producto
- Activo
- Inactivo
- Web ON
- Web OFF

## Publicación/conectividad
- Publicado
- Publicando
- Error
- Sin conexión

## Cotización
- Pendiente
- Convertida
- Cerrada

## Pedido
- Pendiente
- Hecho
- Entregado
- Corte solicitado como badge

## Pago
- Pendiente
- Parcial
- Pagado

---

# 53. No hacer

Prohibido V1:

- dark mode obligatorio;
- sidebar con demasiados subniveles;
- dashboard con 10+ KPI;
- formularios gigantes;
- modal por cada acción;
- rojo para pendiente normal;
- porcentaje en descuentos automáticos por cantidad;
- desktop/móvil con lógica distinta;
- botones solo icono si función no es obvia;
- tablas no responsive en móvil;
- skeuomorphism;
- sobreuso del amarillo;
- copiar 1:1 la UI desktop al teléfono.

---

# 54. Tokens sugeridos

```css
:root {
  --brand-blue: #240095;
  --brand-yellow: #fcc71e;
  --brand-white: #ffffff;

  --bg: #ffffff;
  --surface: #ffffff;
  --surface-subtle: #f8f9fc;

  --text-primary: #17151f;
  --text-secondary: #666272;
  --text-muted: #8b8795;

  --border: #e7e5ec;
  --border-strong: #d4d0dc;

  --radius-sm: 6px;
  --radius-md: 10px;
  --radius-lg: 14px;

  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-6: 24px;
  --space-8: 32px;
}
```

Neutros/radios son baseline ajustable tras auditar repo.

Los colores de marca no cambian sin aprobación.

---

# 55. Componentes base recomendados

- `Button`
- `IconButton`
- `Input`
- `SearchInput`
- `Select`
- `Combobox`
- `Checkbox`
- `Switch`
- `Textarea`
- `Badge`
- `Card`
- `Metric`
- `Tabs`
- `Drawer`
- `BottomSheet`
- `Modal`
- `Toast`
- `DataTable`
- `RichList`
- `EmptyState`
- `DateRangePicker`
- `MoneyInput`
- `QuantityInput`
- `ProductPicker`
- `CustomerPicker`
- `StatusBadge`
- `ServiceStatusIndicator`
- `PdfPreview`
- `ReportPreview`

No crear versiones duplicadas por módulo.

---

# 56. Reglas para modelos que crean componentes

Antes de generar:

1. revisar `SPECS.md`;
2. identificar acción principal;
3. definir desktop y mobile;
4. eliminar campos innecesarios;
5. usar tokens;
6. reutilizar componentes base;
7. no inventar reglas;
8. soportar teclado desktop;
9. soportar touch móvil;
10. contemplar loading/error/empty cuando aplique.

---

# 57. Baseline web auditada

La web actual ya fue auditada. Sus conclusiones y límites están en
`docs/spikes/current-publiex-audit.md`; no repetir la auditoría en cada tarea.
Usarla como referencia secundaria de identidad y lógica migrable, nunca como
obligación de copiar errores visuales o contratos legacy.

---

# 58. Referencias visuales

Baseline definida con:

- capturas del catálogo público;
- capturas del panel de creación de productos;
- capturas de categorías;
- `Presupuesto-00004.pdf`;
- colores oficiales:
  - `#240095`
  - `#fcc71e`
  - `#ffffff`

Idealmente guardar artefactos en:

```text
/docs/references/
```

para que cualquier modelo sin contexto de conversación pueda inspeccionarlos.

---

# 59. Criterio final de calidad UX

Una pantalla está bien diseñada si:

- el dueño entiende qué hacer sin capacitación;
- la acción principal está visible;
- tareas comunes requieren pocos pasos;
- no exige información innecesaria;
- no pierde contexto;
- móvil funciona realmente;
- datos importantes se distinguen rápido;
- la marca Publiex está presente sin saturar;
- la UI ayuda a trabajar.

# 60. Metodología de diseño

El proceso de agentes y skills vive en `AGENTS.md`. Open Design u otras
herramientas pueden ayudar a explorar y criticar, pero no son dependencias ni
fuentes de estilo. Para diseño externo usar `docs/design/`; para implementación
mandan esta guía, los componentes aprobados y la regla funcional de `SPECS.md`.

---

# 61. Motion, elevación y estados

Decisiones incorporadas el 2026-08-10 tras el refinamiento del shell con
`Impeccable` y las referencias de proceso de `open-design/plugins/_official`.

## Tokens nuevos

`apps/admin-ui/src/styles/tokens.css` define:

```css
--shadow-sm: 0 1px 2px rgba(23,21,31,.05), 0 2px 8px rgba(23,21,31,.05);
--shadow-md: 0 6px 18px rgba(23,21,31,.08), 0 14px 40px rgba(23,21,31,.08);
--shadow-lg: 0 20px 60px rgba(23,21,31,.2);
--motion-fast: 150ms;
--motion-base: 220ms;
--ease-out: cubic-bezier(0.16, 1, 0.3, 1);
```

## Reglas de motion

- La UI es Operate: la animación explica estado, feedback o continuidad; nunca
  es coreografía de carga de página ni decoración.
- Transiciones rápidas: 150 ms para feedback inmediato, 220 ms para estados
  rutinarios y overlays. Entradas más rápidas que las salidas.
- Easing de desaceleración natural `--ease-out`; no usar bounce ni elastic.
- `prefers-reduced-motion: reduce` desactiva animaciones y transiciones de forma
  global.
- Estados explícitos en todo control: hover, focus-visible, active, disabled,
  loading y empty.

## Elevación

- Un panel/card usa sombra O borde, no ambos. Los paneles del dashboard usan
  `--shadow-sm` sin borde.
- Overlays (modal, drawer, toast) usan `--shadow-lg` y entradas de
  fade/slide de 220 ms.
- La elevación cambia solo cuando la superficie es interactiva.

## Jerarquía y títulos

- Los títulos de sección llevan su propio peso; no usar kicker/eyebrow sobre
  un título (ej. "GRÁFICO DEL MES" sobre "Ventas diarias" se elimina).
- Empty states incluyen un icono en contenedor tintado, un título y una sola
  acción.
