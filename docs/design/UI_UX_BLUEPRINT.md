# UI/UX Blueprint — Publiex Administrativo y catálogo público

> Estado: especificación maestra para diseño visual y prototipado.  
> Plataforma: dos aplicaciones web/PWA coordinadas: administrativo privado y catálogo público, cada una responsive para escritorio, tablet y móvil.
> Fuentes de verdad: `SPECS.md` para reglas funcionales, `docs/STYLE.md` para identidad y UX, `ROADMAP.md` para implementación.
> Uso: entregar este archivo completo a Figma, Lovable, Base44, v0 u otra herramienta de diseño.  
> Importante: este documento describe pantallas e interacción; no sustituye contratos técnicos ni autoriza funciones fuera de V1.

---

## 1. Encargo para la herramienta de diseño

Diseñar de punta a punta **Publiex Administrativo**, una aplicación web/PWA en línea para que el dueño de Publiex Maracaibo gestione clientes, productos, cotizaciones, pedidos, pagos, documentos, marketing, la página pública, informes y configuración mientras atiende el negocio.

El resultado debe ser un sistema coherente, no una colección de pantallas independientes. Todas las vistas deben construirse a partir de las mismas plantillas, columnas, tokens y componentes. La propuesta debe incluir componentes reutilizables, variantes, estados, flujos completos y prototipos responsive.

### 1.1 Resultado obligatorio

Entregar:

- sistema visual y librería de componentes;
- arquitectura de información y navegación;
- todas las pantallas enumeradas en este documento;
- variantes de escritorio, tablet y móvil de cada patrón principal;
- estados vacío, carga, error, sin conexión, éxito, permisos y confirmación;
- flujos conectados en prototipo;
- especificaciones de espaciado, grillas, columnas, tamaños y comportamiento;
- vistas previas de presupuesto, recibo e informes;
- archivo preparado para que un equipo de desarrollo pueda implementarlo sin reinterpretar la composición.

### 1.2 Criterio central

> El dueño debe operar el sistema mientras trabaja, no sentarse a “hacer administración”.

El diseño debe reducir escritura, clics, navegación, decisiones repetitivas y confirmaciones innecesarias. Priorizar búsqueda, autocompletado, edición contextual, valores por defecto, acciones directas, jerarquía y preservación del contexto.

### 1.3 Prohibiciones

- No diseñar un ERP antiguo ni un template administrativo genérico.
- No llenar el sistema de tarjetas sin función.
- No encoger el escritorio para producir móvil.
- No usar tablas con scroll horizontal en móvil.
- No resolver cada pantalla con columnas diferentes.
- No esconder las acciones frecuentes en menús de tres puntos.
- No usar el amarillo de marca como warning universal.
- No presentar “Pendiente” como error.
- No confundir producción, pago, disponibilidad web y publicación.
- No inventar POS, caja, inventario, contabilidad, nómina, delivery o funciones de IA.

---

## 2. Producto, usuarios y contexto

### 2.1 Usuario principal

Un administrador principal de Publiex Maracaibo que atiende clientes, cotiza, registra pedidos y pagos, coordina producción, publica productos y consulta resultados. Trabaja principalmente en escritorio, pero necesita operar desde tablet o teléfono mediante la misma aplicación autenticada.

### 2.2 Trabajos principales

1. Encontrar rápidamente un cliente, pedido, cotización o producto.
2. Crear una cotización o pedido sin abandonar al cliente.
3. Cambiar cantidades, precios, descuentos y productos directamente.
4. Registrar uno o varios pagos y ver el saldo real.
5. Saber qué pedidos están pendientes, hechos o entregados.
6. Generar presupuesto, recibo o informe y compartirlo.
7. Administrar el catálogo y decidir qué se publica en la web.
8. Actualizar manualmente la tasa USD/BsF.
9. Contactar clientes y medir campañas.
10. Comprender cuándo no hay conexión y saber que una acción solo se completó
    después de ser confirmada por el servidor.

### 2.3 Principios funcionales invariables

- Dinero admite dos decimales: `$10.50` y `100.50 BsF`.
- El selector global cambia visualización USD/BsF; no reescribe históricos.
- Precio de producto exactamente cero se muestra como **Gratis**.
- Pago o saldo cero se muestra como `$0.00` o `0.00 BsF`, no como Gratis.
- Producción y pago son estados independientes.
- `Corte solicitado` es un indicador secundario y solo puede convivir con pedido pendiente.
- Un pedido puede existir sin cliente registrado; una cotización requiere datos de contacto.
- Un pedido acepta múltiples pagos, métodos y monedas.
- Un producto activo internamente puede estar oculto en la web.
- `Por encargo` no significa producto inactivo ni inventario agotado.
- Los cambios posteriores no alteran documentos históricos.

---

## 3. Dirección visual de marca

### 3.1 Personalidad

Publiex debe sentirse:

- claro, rápido y profesional;
- ligero y operativo;
- moderno sin ser decorativo;
- reconocible como Publiex;
- confiable en datos y documentos.

### 3.2 Colores obligatorios

| Rol | Color | Uso |
|---|---:|---|
| Azul Publiex | `#240095` | navegación activa, CTA primario, foco, selección y datos destacados |
| Amarillo Publiex | `#FCC71E` | acento pequeño, marca, promoción o highlight |
| Blanco | `#FFFFFF` | fondo, superficies, formularios y documentos |
| Fondo sutil | `#F8F9FC` | agrupaciones y zonas secundarias |
| Texto principal | `#17151F` | títulos y datos |
| Texto secundario | `#666272` | apoyo y metadata |
| Texto atenuado | `#8B8795` | timestamps y hints |
| Borde | `#E7E5EC` | divisores y superficies |
| Borde fuerte | `#D4D0DC` | controles y separación importante |
| Éxito | `#178A4B` | pagado, hecho, entregado y operaciones correctas |
| Warning | `#B45309` | atención real, no estados normales |
| Peligro | `#B42318` | error y acciones destructivas |
| Información | `#1D4ED8` | información contextual |

Los colores semánticos deben usar fondos suaves y texto de alto contraste. Evitar grandes bloques saturados salvo el CTA principal.

### 3.3 Tipografía

- Familia: **Plus Jakarta Sans**.
- Cifras monetarias: usar números tabulares si la herramienta permite OpenType `tabular-nums`.
- Título de página desktop: 24–28 px, semibold/bold.
- Título de página móvil: 22–24 px.
- Título de panel: 16–18 px.
- Cuerpo: 14–16 px.
- Metadata: 12–14 px, nunca menor de 12 px.
- Botones: 14–16 px, semibold.
- No usar mayúsculas sostenidas salvo encabezados cortos de tabla.

### 3.4 Espaciado, radios y elevación

- Escala: 4, 8, 12, 16, 24, 32 y 48 px.
- Padding de contenido desktop: 24–32 px.
- Padding tablet: 20–24 px.
- Padding móvil: 16 px.
- Separación vertical entre secciones: 24 px desktop, 16 px móvil.
- Radios: 6 px controles, 10 px paneles, 14 px modales grandes.
- Sombra ligera solo para distinguir superficies flotantes; tablas y paneles normales prefieren borde.
- No crear doble borde entre panel y cada fila: usar divisores internos de 1 px.

### 3.5 Logo

Usar el símbolo P y el logotipo “PUBLIEX MARACAIBO” proporcionados por el dueño. No reconstruir el logo con texto ni sustituirlo por un ícono genérico. Preparar variantes:

- símbolo solo;
- horizontal completo;
- monocromático azul;
- negativo sobre azul si hiciera falta;
- uso pequeño para documentos y navegación.

---

## 4. Sistema responsive obligatorio

### 4.1 Breakpoints de diseño

| Rango | Comportamiento |
|---|---|
| 360–479 px | móvil compacto; una columna; navegación inferior; sheets a pantalla completa |
| 480–767 px | móvil amplio; una columna con filas ricas y acciones agrupadas |
| 768–1023 px | tablet; sidebar colapsable o rail; dos columnas solo cuando ambas conservan legibilidad |
| 1024–1279 px | escritorio pequeño; sidebar; grillas compactas |
| 1280–1599 px | escritorio estándar; composición principal |
| 1600 px o más | escritorio amplio; contenido con ancho máximo, sin estirar columnas indefinidamente |

Diseñar referencias concretas en 393×852, 768×1024, 1024×768, 1366×768 y 1661×912.

### 4.2 Reglas globales de móvil

- Recomponer, no escalar.
- Ningún scroll horizontal para tabs, tablas, formularios ni filtros comunes.
- Tabs de hasta cuatro opciones se reparten en el ancho; cinco o más usan selector o menú “Más”, no una barra horizontal.
- Listas tabulares se convierten en filas ricas o tarjetas compactas con etiquetas visibles.
- Las acciones de cada registro se mantienen en una zona constante inferior o lateral.
- Botones táctiles: mínimo 44×44 px.
- La navegación inferior mide 64–72 px y respeta safe area.
- Los CTA primarios pueden ser full-width; dos secundarios se distribuyen en 2 columnas.
- Acciones de formulario importantes pueden ir en barra inferior sticky, sin tapar contenido.
- Modales medianos pasan a sheet de pantalla completa; selectores desplegados usan portal o sheet y nunca se recortan.
- El teclado no debe ocultar el campo activo ni el botón de guardar.
- El contenido debe terminar con espacio equivalente a la navegación inferior.

### 4.3 Grilla y ancho de contenido

- Desktop: sidebar 220–240 px; contenido flexible con máximo aproximado de 1440 px.
- Las páginas de listas pueden usar todo el ancho útil.
- Fichas y formularios deben usar anchos máximos por legibilidad, no estirarse por llenar la pantalla.
- Una tabla no debe distribuir columnas solo con `space-between`; definir columnas semánticas y anchos consistentes.
- Columnas monetarias y cantidades alineadas a la derecha; encabezado y dato comparten exactamente el mismo eje.
- Columna de acciones alineada al extremo derecho y centrada con sus botones.
- El mismo patrón de lista conserva las mismas proporciones en Pedidos, Cotizaciones, Pagos, Marketing y Clientes.

---

## 5. Arquitectura de navegación

### 5.1 Navegación desktop

Sidebar fija con logo arriba y estos grupos:

**Operación**

- Inicio
- Pedidos
- Cotizaciones
- Clientes

**Catálogo**

- Productos
- Categorías

**Comercial**

- Pagos
- Marketing

**Web**

- Página web

**Sistema**

- Informes
- Configuración

El item activo usa fondo violeta muy suave, icono y texto azul. No crear subárboles profundos; usar tabs dentro del módulo.

### 5.2 Navegación móvil

Barra inferior fija:

1. Inicio
2. Pedidos
3. Cotizaciones
4. Clientes
5. Más

`Más` abre un bottom sheet con Productos, Categorías, Pagos, Marketing, Página web, Informes, Configuración y Cerrar sesión.

### 5.3 Cabecera global

Desktop:

- búsqueda global a la izquierda;
- indicador de servicio/publicación;
- selector segmentado `USD | BsF`;
- botón `+ Nuevo`;
- menú de usuario si corresponde.

Móvil:

- fila 1: logo Publiex + indicador de servicio;
- fila 2: búsqueda global full-width;
- fila 3: selector de moneda compacto + botón `+ Nuevo` flexible.

El menú `+ Nuevo` ofrece Nuevo pedido, Registrar pago, Nuevo cliente, Nueva cotización y Nuevo producto.

### 5.4 Búsqueda global

Estado cerrado: input con placeholder `Buscar cliente, pedido, teléfono, RIF...`.

Estado abierto:

- overlay/panel con resultados agrupados en Clientes, Pedidos, Cotizaciones y Productos;
- cada resultado muestra identificador, nombre, contexto y acción;
- navegación completa por teclado;
- reciente cuando el input está vacío;
- sin resultados con acceso a creación pertinente;
- móvil: buscador a pantalla completa con botón Volver.

---

## 6. Plantillas maestras de pantalla

Estas plantillas deben diseñarse primero y después aplicarse a todos los módulos.

### 6.1 Plantilla A — Lista operativa

- Encabezado: título, resumen corto, CTA principal.
- Filtros/tabs inmediatamente debajo.
- Toolbar opcional: búsqueda local, filtros avanzados, selección y orden.
- Panel de lista con encabezados de columna.
- Altura objetivo de fila desktop: 56–72 px.
- Información primaria en negrita, metadata debajo.
- Acciones repetidas siempre en el mismo extremo.
- Móvil: fila rica con título, metadata agrupada en dos columnas y acciones consistentes al pie.

Usar en Pedidos, Cotizaciones, Clientes, Pagos, Marketing, Categorías y dispositivos.

### 6.2 Plantilla B — Ficha de entidad

- Volver + badges de estado.
- Encabezado con identidad y acciones globales.
- Métricas compactas, máximo cuatro por fila.
- Tabs de información.
- Zona principal con ancho legible; aside únicamente para resumen o acciones persistentes.
- Móvil: identidad primero, acciones frecuentes visibles y secundarias dentro de “Más”; métricas 2×2.

Usar en Cliente, Pedido, Cotización, Producto y Campaña.

### 6.3 Plantilla C — Creación transaccional

- Encabezado con Cancelar/Guardar.
- Columna principal para selección y edición.
- Aside sticky para resumen en desktop.
- Barra inferior sticky con total + guardar en móvil.
- No usar wizard si todo cabe en un flujo natural.

Usar en Nuevo pedido y Nueva cotización.

### 6.4 Plantilla D — Editor largo

- Navegación interna por secciones o acordeones.
- Acciones Guardar/Cancelar persistentes.
- Resumen lateral solo si agrega contexto.
- Errores por sección y resumen de errores al guardar.
- Móvil: acordeones y barra inferior sticky.

Usar en Producto, Campaña y Configuración.

### 6.5 Plantilla E — Centro analítico

- Filtros de período en una barra compacta.
- Uno a cuatro KPI.
- Gráfico principal.
- Tabla o ranking de apoyo.
- Preview/exportación.

Usar en Informes, Marketing y Analíticas web.

---

## 7. Librería de componentes obligatoria

Diseñar componentes con auto-layout, propiedades y variantes:

- Logo y BrandMark.
- Sidebar item, mobile nav item y menú “Más”.
- Button: primario, secundario, ghost, peligro, WhatsApp; tamaños 44 y 36 px.
- IconButton con tooltip en desktop y `aria-label` previsto.
- Input, textarea, búsqueda, fecha, dinero, teléfono y cantidad.
- Select custom, combobox, menú y autocomplete.
- Checkbox, radio, switch y segmented control.
- Tabs de 2, 3 y 4 opciones sin overflow.
- Badge de entidad y estado.
- ServiceStatusIndicator: disponible, publicando, error, sin conexión.
- Toast: éxito, información, warning, error y acción contextual.
- Tooltip, popover, menú contextual.
- Modal de confirmación y sheet móvil.
- Drawer lateral y bottom sheet.
- PageHeader, PanelHeader, SectionHeader y StickyActionBar.
- EmptyState, Skeleton, ErrorState y ConnectionBanner.
- Metric compacta y KPI destacado.
- RichListRow desktop/móvil.
- DataTable con columnas configuradas y transformación móvil.
- MoneyText, QuantityText y DateText con cifras tabulares.
- ProductCard compacta y ProductMedia.
- FileUpload, ImageTile, ImageReorder y estado de carga/publicación de imagen.
- Stepper de cantidad.
- Timeline/ActivityItem.
- ProgressBar de pago.
- ChartTooltip y leyenda.
- PreviewToolbar para documentos.

### 7.1 Estados de controles

Todos deben tener default, hover, pressed, focus visible, disabled, loading y error. Switch, checkbox, radio y tabs requieren estado seleccionado. Los botones peligrosos deben distinguirse sin depender solo del color.

### 7.2 Reglas de botones

- Un solo CTA primario dominante por zona.
- WhatsApp usa texto/icono verde y fondo blanco o verde suave; no compite con el CTA principal.
- Acciones secundarias relacionadas se agrupan en una grilla coherente.
- Menú de tres puntos solo para acciones poco frecuentes: convertir, cerrar, duplicar o eliminar.
- En móvil, botones de lista conservan el mismo ancho y alineación entre filas.

---

## 8. Estados transversales

### 8.1 Producción del pedido

| Estado | Tratamiento |
|---|---|
| Pendiente | neutro/violeta suave; estado normal |
| Hecho | verde suave |
| Entregado | verde o neutral final |
| Corte solicitado | badge ámbar secundario; solo junto a Pendiente |

### 8.2 Pago

| Estado | Tratamiento |
|---|---|
| Sin pago/Pendiente | neutral, no rojo |
| Parcial | azul o violeta suave |
| Pagado | verde |

### 8.3 Cotización

- Abierta: neutral/violeta.
- Convertida: verde.
- Cerrada: gris.
- Revisión por antigüedad: indicador ámbar separado del estado.

### 8.4 Publicación y conexión

- Publicado: punto verde y etiqueta discreta.
- Publicando: flechas o reloj violeta/azul.
- Error: rojo con acción Reintentar.
- Sin conexión: gris, conserva el contexto visible y bloquea escrituras.

### 8.5 Estados de contenido

Cada pantalla debe diseñar:

- cargando con skeleton que conserve la estructura;
- vacío con explicación y CTA útil;
- búsqueda sin resultados;
- error recuperable con Reintentar;
- sin conexión: conservar el formulario visible, pero no confirmar escrituras;
- guardado exitoso con toast;
- datos largos, múltiples badges y cantidades extremas;
- permisos futuros sin construir un editor de roles.

---

## 9. Inventario completo de pantallas administrativas

Cada identificador corresponde a un frame obligatorio. Las variantes móviles se identifican con el mismo código y sufijo `-M`.

### 9.1 Acceso y sesión

#### AUTH-01 — Login web

- Logo Publiex.
- Usuario o identidad del administrador si aplica.
- Contraseña, mostrar/ocultar, recordar sesión.
- Botón Iniciar sesión.
- Error de credenciales.
- Acceso a restauración/ayuda solo si está configurado.
- Desktop: panel centrado de ancho 400–440 px.
- Móvil: formulario full-width con 16 px de margen.

#### AUTH-02 — Bloqueo de aplicación

- Hora, identidad y campo de contraseña/PIN si se habilita.
- Desbloquear y Cerrar sesión.

#### AUTH-03 — Cerrar sesión / sesión expirada

- Confirmación pequeña para cierre voluntario.
- Pantalla informativa para sesión expirada con Volver a ingresar.

### 9.2 Inicio

#### DASH-01 — Dashboard

Encabezado compacto y acciones rápidas `Nuevo pedido` y `Nueva cotización`.

Contenido desktop:

1. Ventas del mes como métrica principal.
2. Por cobrar, pedidos pendientes y hechos por entregar como secundarias.
3. Gráfico de ventas diarias del mes, 28–31 barras finas y tooltip.
4. Necesita atención: hechos sin entregar, saldos, cotizaciones antiguas, clientes inactivos y errores de publicación.
5. Pedidos pendientes con cliente, productos, total, pagado, saldo, progreso, corte solicitado y Marcar hecho.
6. Actividad reciente.
7. Oportunidad comercial con acceso a clientes.

Móvil:

- ventas primero;
- tres métricas en fila o grilla compacta;
- acciones rápidas full-width o 2 columnas;
- gráfico compacto, no dominante;
- paneles apilados;
- cabecera y botones alineados;
- todas las acciones de pedidos en la misma posición.

### 9.3 Pedidos

#### ORD-01 — Lista de pedidos

- Resumen: pendientes y hechos por entregar.
- CTA Nuevo pedido.
- Tabs Pendientes, Hechos, Entregados, Todos.
- Filtro adicional Corte solicitado.
- Columnas desktop: Pedido, Cliente, Total y pago, Estado, Acciones.
- Acciones: Ver; Marcar hecho solo en pendientes.
- Móvil: identificador/fecha, cliente/productos, total/pago, badges y fila de acciones uniforme.

#### ORD-02 — Nuevo pedido

Sección Cliente:

- búsqueda por nombre/teléfono;
- resultados rápidos;
- crear cliente sin perder el pedido;
- opción Pedido sin cliente;
- cliente seleccionado con Cambiar y saldo visible;
- nota importante del cliente si existe.

Sección Productos disponibles:

- buscador;
- resultados con nombre, categoría, variante/resumen, precio y Agregar;
- producto con precio cero muestra Gratis;
- opción Producto personalizado.

Sección Productos en la orden, claramente separada:

- nombre, categoría/variante;
- selector de imagen para documento;
- cantidad con stepper y entrada directa;
- precio unitario editable;
- descuento por cantidad aplicado;
- total de línea;
- eliminar;
- reordenar si fuera útil al documento.

Resumen sticky:

- subtotal;
- descuento general fijo;
- IVA activable si aplica;
- total;
- pago Completo/Parcial/Sin pago;
- monto recibido y saldo;
- Guardar pedido.

Móvil:

- cliente, buscador de productos y seleccionados en bloques diferenciados;
- cada producto ocupa lo mínimo necesario;
- barra sticky `Total | Guardar pedido`;
- selectores de imagen y variante en sheet.

#### ORD-03 — Producto personalizado dentro del pedido

- Descripción, cantidad y precio.
- Checkbox `Guardar como producto para futuras ventas`, apagado.
- Al activarlo, explicar que el editor se abrirá después sin perder el pedido.

#### ORD-04 — Detalle de pedido

Jerarquía:

1. Volver, número, fecha, cliente y estados.
2. WhatsApp y Recibo.
3. Tabla Productos con columnas Producto, Cantidad, Precio unitario/Descuento si aplica, Total.
4. Resumen Total, Pagado y Pendiente.
5. Acciones: Marcar hecho, Registrar pago, Marcar entregado, Editar pedido, Ver cliente, Recibo.
6. Notas y actividad.

Los encabezados Cantidad y Total deben estar sobre el mismo eje que sus valores. En móvil la tabla se convierte en filas con etiquetas; no usar `× 2` sin título.

#### ORD-05 — Editar pedido existente

- Reutiliza ORD-02 con datos cargados.
- Permite editar aunque esté Hecho o Entregado.
- Cambio de cantidad muestra antes/después y recalcula descuento, total y saldo.
- Advertencia contextual sobre modificación histórica, sin bloquear.

#### ORD-06 — Marcar hecho

- Feedback inmediato de pedido marcado.
- Pregunta contextual: `¿Quieres avisar al cliente por correo?`.
- Acciones Enviar ahora y Ahora no.
- Nunca combinar estado Hecho con Corte solicitado.

#### ORD-07 — Marcar entregado con saldo

- Si hay saldo, advertir monto pendiente.
- Botones Entregar de todas formas y Cancelar.
- No bloquear al administrador.

#### ORD-08 — Registrar pago desde pedido

- Pedido, cliente y saldo como contexto no editable.
- Monto y moneda.
- Método custom: Efectivo USD, Efectivo Bs., Pago móvil, Transferencia, USDT u Otro configurado.
- Cuenta/banco cuando corresponda.
- Fecha y nota opcional.
- Selector custom visible fuera del modal y sin recortes.

#### ORD-09 — Recibo y preview

- Modal amplio desktop / pantalla completa móvil.
- Toolbar separada del documento: Descargar PDF, Imprimir, Compartir/WhatsApp, Cerrar.
- Documento con logo real, número, cliente, fecha, estado, productos, cantidad, precio, total, pagado, pendiente, tasa si aplica y pie.
- Columnas perfectamente alineadas y números tabulares.

### 9.4 Cotizaciones y presupuestos

#### QUO-01 — Lista de cotizaciones

- Resumen de abiertas y antiguas.
- CTA Nueva cotización.
- Alerta compacta de cotizaciones con +N días y botón Revisar alineado.
- Tabs Abiertas, Convertidas, Cerradas, Todas.
- Columnas Cotización, Cliente, Total, Estado, Acciones.
- Acción visible Ver; menú secundario Convertir en pedido y Cerrar.

#### QUO-02 — Nueva/editar cotización

Reutiliza el patrón ORD-02, con estas diferencias:

- requiere cliente o datos de contacto identificables;
- no incluye pago obligatorio;
- incluye forma de pago, tiempo de entrega, condiciones, IVA y observaciones de presupuesto;
- cada producto permite escoger imagen existente o del equipo para el PDF;
- CTA Vista previa y Guardar cotización.

#### QUO-03 — Detalle de cotización

- Número, cliente, fecha, edad y estado.
- Productos con columnas claras.
- Resumen y condiciones.
- Acciones principales: Convertir en pedido, Editar, Vista previa/PDF.
- Cerrar cotización como acción destructiva secundaria.
- WhatsApp, correo y Ver cliente.

#### QUO-04 — Revisar cotizaciones antiguas

- Lista seleccionable con checkbox.
- Cliente, número, total y días abierta.
- Ver una específica.
- Cerrar seleccionadas con confirmación.
- No cerrar automáticamente.

#### DOC-01 — Preview de presupuesto

Conservar la estructura de `Presupuesto-00004.pdf`:

- branding y número;
- fecha y cliente;
- moneda;
- productos agrupados por categoría;
- cantidad, descripción, unitario y total;
- forma de pago, entrega y condiciones;
- subtotal, descuentos, IVA y total;
- datos de pago y footer;
- segunda página opcional con imágenes/referencias;
- páginas adicionales cuando haya varias referencias.

Toolbar externa: Volver a editar, Descargar PDF, Imprimir / PDF, Enviar correo,
Compartir WhatsApp. El PDF se genera bajo demanda desde el snapshot inmutable;
no existe una acción para guardarlo en documentos de la aplicación.

### 9.5 Clientes

#### CUS-01 — Lista de clientes

- Resumen: total, con saldo y por contactar.
- CTA Nuevo cliente.
- Filtros Todos, Con saldo, +6 meses sin comprar, y filtros avanzados.
- Filtros avanzados en panel desplegable: chips de actividad (cualquier
  actividad, 3 meses, 6 meses, 1 año o fecha personalizada), gasto mínimo y
  pedidos mínimos; Aplicar, Cancelar y Limpiar con estado accesible.
- Sección Clientes para contactar con WhatsApp y Ver ficha.
- Lista principal desktop con columnas uniformes: Cliente, Pedidos, Comprado, Saldo, Última compra, Acciones.
- Cliente incluye tipo y teléfono.
- Montos/cantidades alineados; Ver alineado con Acciones.
- Móvil: tarjeta compacta con nombre/tipo/teléfono, métricas 2×2 y Ver full-width.

#### CUS-02 — Crear cliente rápido

- Selector Persona/Empresa.
- Persona: Nombre obligatorio.
- Empresa: Razón social obligatoria.
- Teléfono/WhatsApp y correo opcionales.
- Guardar y continuar al contexto original.
- Enlace `Completar ficha` para formulario completo.

#### CUS-03 — Ficha del cliente

Cabecera:

- avatar/inicial, nombre, teléfono y tipo;
- Nuevo pedido, Cotización, WhatsApp y Correo;
- métricas Comprado, Pedidos, Saldo, Última compra.

Tabs obligatorios:

- Resumen;
- Pedidos;
- Cotizaciones;
- Pagos;
- Datos;
- Notas.

Desktop: contenido de tab con ancho máximo legible, sin esparcir tres datos por toda la pantalla. Móvil: métricas 2×2, tabs sin scroll horizontal y acciones reorganizadas.

#### CUS-04 — Tab Resumen

- Actividad reciente.
- Encabezados claros: Pedido, Total y pago, Estado.
- Productos frecuentes, unidades compradas y nota importante cuando existan.
- Ver historial.
- El bloque de datos destacados mantiene el ancho máximo del panel: métrica de
  unidades, lista de hasta cinco productos con `unidades · pedidos` y nota
  importante en amarillo suave cuando exista.
- En móvil se apila en una columna, envuelve nombres largos y conserva estados
  de carga/error con reintento accesible.

#### CUS-05 — Tab Pedidos

- Encabezados Pedido, Total y productos, Estado si aplica, Acciones.
- Ancho máximo compacto; columnas próximas y uniformes.
- Móvil con etiquetas Pedido, Total, Productos y botón Ver.

#### CUS-06 — Tab Cotizaciones

- Número/fecha, total, estado y Ver.
- Acceso a Nueva cotización con cliente precargado.

#### CUS-07 — Tab Pagos

- Encabezados Pago, Pedido, Monto y Método.
- En móvil cada pago es un recuadro con margen entre registros y pares etiqueta/valor.
- Montos destacados; pedido identificado explícitamente.

#### CUS-08 — Tab Datos

- Persona/Empresa, nombre o razón social, documento/RIF, teléfonos, WhatsApp, correo, dirección y ciudad.
- Editar inline o modal/panel pequeño.

#### CUS-09 — Tab Notas

- Lista cronológica, autor/fecha y texto.
- Agregar nota.
- Marcar/desmarcar como importante.
- Nota importante visible sin rojo.

### 9.6 Productos y categorías

#### PRO-01 — Lista de productos

- Resumen total y visibles en web.
- CTA Nuevo producto.
- Tabs Todos, En web, Solo interno, Por encargo.
- Desktop: grilla compacta de 3–5 columnas según ancho o lista rica si mejora la operación.
- Tarjeta: miniatura real, badges, nombre, categoría, precio/base, variantes, disponibilidad y switch Mostrar en web.
- Acciones Editar y Ver alineadas.
- Las tarjetas de una fila tienen igual altura; el contenido interno no debe desplazar acciones.
- Móvil: dos columnas compactas cuando el ancho lo permita; imagen reducida, contenido esencial y acciones consistentes. Una columna solo para contenido complejo.

#### PRO-02 — Editor de producto

Editor largo dividido en:

1. Información general: nombre, categoría, slug, descripción y tiempo de entrega.
2. Imágenes.
3. Tamaños y variantes.
4. Especificaciones.
5. Ofertas por cantidad.
6. Publicación web.

Acciones Guardar, Cancelar, Ver en web y Desactivar. No mostrar una pared de inputs.

#### PRO-03 — Gestor de imágenes

- Subir desde equipo.
- Miniaturas reordenables por drag-and-drop y botones accesibles Mover antes/después.
- La posición 1 se identifica como Portada.
- Cambiar portada reordenando.
- Eliminar con confirmación.
- Alt text.
- Estado subiendo, publicado o error.
- No convertir imágenes a texto/Base64 para almacenarlas en la base.

#### PRO-04 — Variantes

- Lista ordenable.
- Agregar/editar nombre, precio, medidas, grosor, color y estado.
- `Tamaños y variantes` como etiqueta de UI.
- Precio cero permitido y representado como Gratis.
- Producto sin variantes usa precio base.

#### PRO-05 — Ofertas por cantidad

- Niveles con cantidad mínima y descuento fijo USD por unidad.
- Explicar que se aplica solo el nivel más alto, no son porcentajes ni acumulativos.
- Preview de cálculo.

#### PRO-06 — Publicación y disponibilidad

- Switch independiente Activo internamente.
- Switch independiente Mostrar en página web.
- Disponibilidad pública: Por encargo o N disponibles.
- Texto explicativo para evitar confundirlo con inventario.
- Preview de tarjeta pública.

#### CAT-01 — Categorías

- Lista con nombre, slug, productos, estado y acciones.
- Agregar, editar y desactivar.
- Reordenar si la web utiliza orden visible.
- No eliminar si rompe relaciones; usar desactivar.

### 9.7 Pagos

#### PAY-01 — Lista de pagos

- Resumen registrados hoy y total recibido.
- CTA Registrar pago.
- Filtros por período, método, moneda y pedido/cliente.
- Columnas compactas: Pago, Pedido, Cliente, Monto, Método, Acciones.
- No distribuir columnas a todo el ancho si dificulta asociación visual.
- Móvil: pares etiqueta/valor y Ver full-width.

#### PAY-02 — Registrar pago global

- Buscar pedido pendiente.
- Mostrar cliente, total, pagado y saldo.
- Monto, moneda, método, banco/cuenta, fecha y nota.
- Advertir si excede saldo y pedir confirmación.
- Guardar pago y ofrecer Generar recibo.

#### PAY-03 — Detalle de pago

- Número, fecha, pedido, cliente, monto original, moneda, tasa histórica, equivalente, método, cuenta y nota.
- Acciones Recibo, Ver pedido, Ver cliente.

### 9.8 Marketing

#### MKT-01 — Centro de marketing

Tabs: Clientes para contactar, Campañas, Plantillas.

- KPI: tasa de respuesta, tasa de compra/conversión y ganancia atribuida.
- Gráfico comparativo por campaña.
- Aclarar cómo se atribuye una compra; si no está definido, marcar dato como pendiente de configuración y no inventarlo.

#### MKT-02 — Clientes para contactar

- Filtros 3/6/12 meses, gasto, pedidos y personalizado.
- Cliente, última compra, total histórico, producto frecuente.
- Acciones Ver, WhatsApp y Correo.
- Selección múltiple para crear campaña.

#### MKT-03 — Lista de campañas

- Campaña, estado, destinatarios, actualización, resultados y acciones.
- Estados Borrador, En cola, Enviando, Enviada, Parcial y Error.
- Móvil con tarjeta compacta, no texto disperso.

#### MKT-04 — Crear/editar campaña

- Nombre.
- Segmento, selección manual o todos.
- Contador visible de destinatarios concretos.
- Canal Email; WhatsApp solo manual.
- Asunto y mensaje.
- Plantilla.
- Preview desktop/móvil del correo.
- Guardar borrador, Programar/Enviar y prueba de envío.
- Confirmación antes de envío masivo.

#### MKT-05 — Detalle y resultados de campaña

- Enviados, entregados si está disponible, errores, respondieron, compraron y ganancia atribuida.
- Funnel y gráfico temporal.
- Lista por destinatario con estado y error.
- Reintentar fallidos cuando sea seguro.

#### MKT-06 — Plantillas

- Lista, preview, crear, editar, duplicar y desactivar.
- Variables permitidas claramente visibles.

### 9.9 Página web

#### WEB-01 — Centro Página web

Tabs: Resumen, Analíticas, Tasa de cambio, Publicación, Banners.

Encabezado: Abrir sitio.

Resumen:

- tasa publicada y actualización;
- estado de publicación;
- productos totales/visibles e imágenes;
- última publicación;
- errores accionables.

Móvil: métricas de publicación en fila/grilla, no tres números apilados sin relación.

#### WEB-02 — Tasa de cambio

- Tasa actual `1 USD = X BsF`.
- Actualización manual.
- Fecha, hora y fuente.
- Confirmación antes de publicar nueva tasa.
- Historial con tasa y momento.

El selector USD/BsF permanece global en la cabecera; esta pantalla configura la tasa, no la moneda principal de la aplicación.

#### WEB-03 — Analíticas web

- Preservar métricas y eventos realmente existentes en el proyecto público.
- Filtro de rango con opciones visibles `Hoy`, `3 días`, `7 días` (predeterminado),
  `30 días`, `Mes actual` y `Personalizado` (1–31 días).
- Separar visualmente tráfico técnico de actividad comercial. Visitas y vistas
  de página solo se muestran cuando Cloudflare Web Analytics las confirma;
  mientras tanto usar `No disponible` y una explicación, nunca cero inventado.
- En el corte WEB-A3, mostrar únicamente añadidos al carrito y consultas
  iniciadas por WhatsApp, con totales en USD, serie diaria, ranking de
  productos y fuentes declaradas sin PII. Productos vistos, cotizaciones y
  compras atribuidas requieren instrumentación confirmada posterior.
- El gráfico `Actividad diaria` debe mantener una sola fila de barras: el eje
  horizontal identifica el día y el eje vertical la cantidad de eventos, con
  marcas legibles de máximo, mitad y cero. Los rangos largos no se envuelven.
- Gráfico y rankings deben conservar estado vacío, carga, error y rango sin
  overflow de documento en móvil; únicamente el viewport interno del gráfico
  puede desplazarse horizontalmente cuando sea necesario.

#### WEB-04 — Publicación

- Estado general y última ejecución.
- Automática on/off.
- Publicar cambios y Reintentar.
- Conteos de cambios pendientes/publicados/errores.
- Lista de errores entendible, detalles técnicos solo en sección Diagnóstico.
- Sin conexión no se publican ni guardan cambios; ofrecer Reintentar.

#### WEB-05 — Banners

- Lista con miniatura, título, producto/enlace, posición, estado y acciones.
- Agregar, editar, reordenar, activar/desactivar y eliminar.
- Preview desktop y móvil del banner público.

### 9.10 Informes

#### REP-01 — Centro de informes

Navegación Ventas, Productos, Clientes y Pagos. Cada opción muestra descripción, último período usado y acción Abrir informe.

#### REP-02 — Informe de ventas

- Presets Hoy, Semana, Mes, Últimos meses, Año y Personalizado.
- KPI Total vendido, Cobrado, Pendiente y Pedidos.
- Comparación de mes principal contra múltiples meses.
- Barras comparativas y tabla.
- No usar ticket promedio como KPI principal.

#### REP-03 — Informe de productos

- Más unidades, mayor facturación, menos vendidos, ventas por producto y descuentos usados.
- Filtro de categoría.

#### REP-04 — Informe de clientes

- Mayor gasto, pedidos y unidades como rankings separados.
- Nuevos, inactivos y con saldo.

#### REP-05 — Informe de pagos

- Total por método, moneda y período.
- Tabla de detalle.

#### REP-06 — Preview y exportación

- Vista igual al resultado final: branding, período, filtros, KPI, gráfico y tabla.
- Exportar PDF, XLSX o CSV solo cuando sea útil.
- Elegir ubicación y recordar carpeta configurada.

### 9.11 Configuración

Usar navegación lateral interna desktop y lista de secciones móvil.

#### SET-01 — Empresa

- Nombre comercial, RIF/documento, teléfonos, dirección, ciudad, correo y logo.
- Datos bancarios y de pago.

#### SET-02 — Documentos

- Secuencias separadas para cotización, pedido y recibo.
- Vista del próximo número.
- IVA por defecto y on/off.
- Textos, forma de pago, condiciones y tiempo de entrega predeterminados.
- Advertencia al cambiar secuencia y prevención de duplicados.

#### SET-03 — Recordatorios

- Días para pedido hecho sin entregar.
- Días para revisión de cotización.
- Meses para cliente inactivo.
- Recordatorio de correo después de marcar Hecho.

#### SET-04 — Métodos de pago

- Métodos configurables.
- Bancos/cuentas.
- USDT/plataforma.
- Activar, desactivar y ordenar.

#### SET-05 — Email e integraciones

- Estado del proveedor, configuración segura y envío de prueba.
- Estado, exportación y restauración de Turso/R2.
- WhatsApp V1 explicado como apertura/compartir manual, sin API.

#### SET-06 — Sesiones y acceso

- Ver sesiones activas y recientes.
- Revocar sesión.
- Mostrar identidad autorizada, último acceso y expiración cuando Cloudflare
  Access los exponga de forma segura.
- Cerrar la sesión actual mediante el flujo de Cloudflare Access.
- Recuperar acceso mediante procedimiento administrativo seguro.
- No mostrar red local, URL LAN, QR de emparejamiento ni pairing: no pertenecen
  a la arquitectura web online V1.

#### SET-07 — Backups

- Estado de backups/exports de Turso y manifest de R2 por entorno.
- Última copia verificada y resultado de integridad.
- Crear export/backup ahora cuando el proveedor y permisos lo permitan.
- Historial y retención configurada, sin prometer una cantidad no confirmada.
- Restaurar primero en base/branch aislada con validación y confirmación fuerte.
- Google Drive o copia local pueden ser destinos de exportación opcionales, no
  fuente operativa ni requisito V1.

#### SET-08 — Exportaciones

- Carpeta por defecto.
- Cambiar ubicación.
- Explicación de PDF/XLSX/CSV vs backup de base de datos.

#### SET-09 — Preferencias y sesión

- Inicio de sesión persistente, bloquear aplicación y cerrar sesión.
- No incluir moneda principal: el cambio USD/BsF se realiza en la cabecera.

### 9.12 Diagnóstico y conectividad

#### SYS-01 — Sin conexión

- Banner discreto `Sin conexión · no se guardarán cambios`.
- Navegación de datos ya cargados permitida; escrituras deshabilitadas.
- Mensaje explícito: no se guardarán cambios hasta recuperar la conexión.

#### SYS-02 — Centro de publicación/errores

- Resumen entendible.
- Reintentar.
- Elementos pendientes y errores.
- Detalle técnico expandible, no visible por defecto.

---

## 10. Catálogo público coordinado

El diseño también debe cubrir la web pública porque comparte marca, productos,
tasa, imágenes y banners. Es una aplicación y despliegue independiente en
`www.publiexmaracaibo.com`: no incluye shell, navegación, sesión ni componentes
del panel administrativo. El administrativo vive en
`admin.publiexmaracaibo.com` y Cloudflare Access solo protege ese origen.

### PUB-01 — Inicio del catálogo

- Header blanco con logo, búsqueda/categorías, selector USD/BsF y carrito.
- Banner administrable.
- Categorías.
- Grilla de productos.
- Tarjetas con imagen, nombre, precio/Gratis, disponibilidad y acción Ver.
- Footer con contacto y métodos de pago.
- Responsive desde 360 px.

### PUB-02 — Resultado por categoría/búsqueda

- Título/filtro activo.
- Búsqueda y chips que se adaptan sin overflow.
- Empty state.

### PUB-03 — Detalle de producto

- Galería ordenada por portada.
- Nombre, categoría, descripción, disponibilidad y tiempo de entrega.
- Selector de variante.
- Precio actualizado; Gratis cuando sea cero.
- Cantidad y oferta por cantidad visible.
- Especificaciones.
- Agregar al carrito/consultar por WhatsApp según flujo actual.

### PUB-04 — Carrito

- Productos, variante, cantidad, unitario, descuento y total.
- Editar/eliminar.
- Moneda seleccionada.
- Datos mínimos del cliente cuando hagan falta.
- Enviar pedido/consulta a WhatsApp.

### PUB-05 — Estados públicos

- Carga, producto no encontrado, sin resultados, error, imágenes faltantes y sin conexión.
- Imágenes faltantes usan placeholder de marca, no recuadros rotos.

---

## 11. Comportamientos y microinteracciones

- Transiciones 150–220 ms, suaves y funcionales.
- Hover indica clic sin desplazar el layout.
- Guardar muestra loading dentro del botón y evita doble envío.
- Los switches solo confirman el cambio después de respuesta exitosa del servidor.
- Reordenar imágenes/banners anima posición y anuncia el cambio.
- Actualizar tasa confirma valor anterior/nuevo.
- Stepper de cantidad actualiza totales inmediatamente.
- Aplicar descuento muestra el nivel usado y el precio final por unidad.
- Al marcar Hecho, el estado cambia y aparece la acción de correo.
- Respeto obligatorio de `prefers-reduced-motion`.

---

## 12. Accesibilidad y contenido

- Contraste mínimo WCAG AA.
- Foco visible en todos los controles.
- Orden de teclado lógico.
- Iconos siempre acompañados de texto o etiqueta accesible.
- No depender solo del color para estados.
- Labels persistentes; placeholder no sustituye etiqueta.
- Errores junto al campo y resumen al inicio del formulario.
- Targets táctiles mínimos de 44 px.
- Lenguaje directo en español venezolano neutral.
- Fechas relativas pueden mostrar tooltip con fecha completa.
- Moneda y unidades nunca quedan ambiguas.
- Confirmaciones explican consecuencia y objeto afectado.

### 12.1 Copia consistente

- Usar `Ver`, no alternar arbitrariamente con `Revisar` para la misma acción.
- `Revisar` se reserva para una tarea de revisión real.
- `Guardar pedido`, `Guardar cotización`, `Registrar pago` y `Actualizar tasa` describen exactamente la acción.
- `Gratis` solo para precios de catálogo/producto iguales a cero.
- Evitar términos técnicos como outbox, payload, RLS o stack trace en la UI normal.

---

## 13. Entregables esperados del programa de diseño

### 13.1 Páginas del archivo

1. `00 Cover & Instructions`
2. `01 Foundations`
3. `02 Components`
4. `03 Patterns`
5. `04 Desktop Screens`
6. `05 Tablet Screens`
7. `06 Mobile Screens`
8. `07 Documents`
9. `08 Public Catalog`
10. `09 Prototype Flows`
11. `10 Handoff & Redlines`

### 13.2 Flujos prototipados

1. Buscar cliente → abrir ficha → crear pedido → registrar pago → generar recibo.
2. Crear cotización → escoger imágenes → preview presupuesto → convertir en pedido.
3. Producto → editar variantes/imágenes → cambiar portada → publicar en web.
4. Actualizar tasa → confirmar → publicar → verificar publicación.
5. Filtrar cliente inactivo → crear campaña → preview → enviar → revisar resultados.
6. Acceso móvil autenticado → operar pedido → compartir documento por WhatsApp.
7. Crear informe → filtrar → preview → exportar.
8. Backup manual → listar copia → iniciar restauración con confirmación.

### 13.3 Nomenclatura de componentes

Usar nombres semánticos y estables, por ejemplo:

```text
Navigation/SidebarItem
Navigation/MobileItem
Action/Button/Primary
Data/RichListRow/Order
Data/TableHeader
Status/Order/Pending
Status/Publish/Error
Form/MoneyInput
Overlay/BottomSheet
Document/PreviewToolbar
```

No nombrar componentes `Frame 24`, `Card 7` o por la pantalla donde aparecieron.

---

## 14. Matriz de cobertura responsive

La herramienta debe marcar cada pantalla con estas verificaciones:

| Verificación | Desktop | Tablet | Móvil |
|---|:---:|:---:|:---:|
| Sin overflow horizontal | ✓ | ✓ | ✓ |
| Jerarquía clara en 5 segundos | ✓ | ✓ | ✓ |
| CTA principal visible | ✓ | ✓ | ✓ |
| Columnas/datos alineados | ✓ | ✓ | N/A: pares etiqueta/valor |
| Acciones repetidas en posición constante | ✓ | ✓ | ✓ |
| Targets táctiles ≥44 px | — | ✓ | ✓ |
| Navegación accesible | ✓ | ✓ | ✓ |
| Estados vacío/carga/error | ✓ | ✓ | ✓ |
| Texto largo probado | ✓ | ✓ | ✓ |
| Teclado/foco previsto | ✓ | ✓ | ✓ |

---

## 15. Checklist de aprobación antes de implementar

No pasar el diseño a código hasta confirmar:

- [ ] Existe una sola plantilla por tipo de pantalla.
- [ ] Las columnas monetarias, cantidades y acciones comparten ejes exactos.
- [ ] Pedidos, cotizaciones, clientes, pagos y marketing usan el mismo patrón de lista.
- [ ] Las fichas usan un ancho legible y no dispersan información.
- [ ] Todas las pantallas principales tienen versión 393 px.
- [ ] Ningún tab o tabla común produce scroll horizontal móvil.
- [ ] Los modales y selects abiertos no se recortan.
- [ ] Las acciones móviles están alineadas entre registros.
- [ ] Los productos móviles no quedan excesivamente altos.
- [ ] La cabecera móvil respeta proporciones y safe areas.
- [ ] `Corte solicitado` nunca aparece junto a Hecho/Entregado.
- [ ] Producción y pago se muestran separados.
- [ ] Gratis y cero monetario se usan correctamente.
- [ ] El switch Mostrar en web aparece en lista y editor de producto.
- [ ] Las imágenes pueden elegirse, reordenarse, usar como portada y eliminarse.
- [ ] Presupuesto y recibo usan el logo real y columnas alineadas.
- [ ] La tasa se configura en Página web y la moneda se cambia en la cabecera.
- [ ] WhatsApp se distingue visualmente sin dominar el CTA primario.
- [ ] La pérdida de conexión no confirma escrituras y permite reintentar sin duplicar.
- [ ] Configuración incluye sesiones, backups, documentos, pagos e integraciones.
- [ ] El catálogo público conserva la misma identidad.
- [ ] No se incorporó ninguna función fuera de V1.

---

## 16. Decisiones todavía abiertas para señalar en el diseño

Mostrar estas decisiones como anotaciones `TODO/DECISION`, no resolverlas inventando:

- plantilla final definitiva de recibo;
- proveedor final de email;
- SDK y detalle técnico de Cloudflare/Turso/R2;
- proveedor remoto definitivo de imágenes;
- eventos exactos disponibles en analíticas web;
- regla técnica exacta de atribución de campañas;
- normalización final de tiempos de entrega legacy;
- diferencias de precio legacy pendientes de confirmar para productos específicos;
- comportamiento final de roles futuros, fuera de V1.

---

## 17. Resumen para generación automática

Generar una aplicación administrativa clara, blanca, compacta y altamente consistente para Publiex Maracaibo. Usar azul `#240095`, amarillo `#FCC71E`, Plus Jakarta Sans y el logo real. Diseñar primero un sistema de componentes y cinco plantillas maestras; luego aplicar esas reglas a todas las pantallas. Priorizar operación rápida, datos alineados, acciones predecibles y formularios progresivos. Diseñar escritorio, tablet y móvil de forma específica. En móvil no usar tablas anchas ni scroll horizontal: transformar listas en filas ricas compactas con etiquetas y acciones constantes. Incluir todos los módulos, estados, documentos y flujos enumerados, sin inventar funciones fuera de V1.
