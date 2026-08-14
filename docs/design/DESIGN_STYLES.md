# Estilos de diseño para editores externos — Publiex

> Propósito: permitir que distintos programas y editores propongan su propia dirección visual para Publiex, sin copiar el prototipo local ni quedar condicionados por una metodología de diseño específica.  
> Alcance: identidad, apariencia, composición, responsive, interacción visual y criterios de evaluación.  
> Pantallas y funciones: `UI_UX_BLUEPRINT.md`.  
> Orden de producción: `DESIGN_GENERATION_PLAN.md`.  
> Reglas funcionales que no pueden cambiarse: `SPECS.md`.

---

## 1. Instrucción principal para el editor

Diseña una identidad de interfaz completa, coherente y original para **Publiex Administrativo** y su catálogo público. No copies la composición del prototipo local. Utiliza los requisitos funcionales y de marca como límites, pero decide con criterio propio cómo deben verse las superficies, la jerarquía, los componentes, las listas, las fichas, los formularios y los documentos.

El resultado debe sentirse creado como un solo producto y no como una suma de pantallas independientes.

Antes de diseñar todo el proyecto, presenta **tres direcciones visuales realmente diferentes** utilizando el mismo contenido de muestra. Cada dirección debe demostrar:

- un fragmento del shell y la navegación;
- una lista con datos operativos;
- una ficha o panel de resumen;
- un formulario;
- una tarjeta de producto;
- la misma composición adaptada a móvil;
- una explicación corta de sus ventajas, riesgos y reglas visuales.

Las tres propuestas no deben ser simples cambios de color. Deben diferenciarse en composición, densidad, jerarquía, tratamiento de superficies, navegación y manera de organizar los datos.

No desarrollar las 70 pantallas hasta que una dirección sea seleccionada.

---

## 2. Elementos de marca que deben conservarse

### 2.1 Nombre y logo

- Nombre: **Publiex**.
- Identificación extendida: **Publiex Maracaibo**.
- Usar el logo real proporcionado por el dueño.
- Preparar el logo horizontal, símbolo P, versión monocromática y versión negativa cuando sea necesaria.
- No reconstruir el logo con texto, figuras genéricas ni íconos de librería.

### 2.2 Colores de marca

| Elemento | Valor | Condición |
|---|---:|---|
| Azul Publiex | `#240095` | color primario reconocible |
| Amarillo Publiex | `#FCC71E` | acento de marca, no warning universal |
| Blanco | `#FFFFFF` | superficie principal y documentos |

El editor puede proponer su propia escala de neutros y tratamientos semánticos siempre que:

- mantenga legibilidad y contraste AA;
- no cambie el azul ni el amarillo oficiales;
- no convierta toda la aplicación en una gran superficie azul;
- separe colores de marca de colores de estado;
- documente cada color como token reutilizable.

### 2.3 Tipografía

- Familia principal: **Plus Jakarta Sans**.
- Puede explorar pesos, tamaños, altura de línea y tratamiento de cifras.
- Usar números tabulares para dinero, cantidades y columnas cuando sea posible.
- No incorporar otra familia tipográfica sin justificar una necesidad real y obtener aprobación.

---

## 3. Libertad creativa permitida

El editor puede decidir:

- estructura visual del dashboard;
- forma y densidad de navegación;
- proporción de sidebar, header y contenido;
- uso de paneles, divisores, fondos, bordes y elevación;
- sistema de grillas;
- apariencia de botones, inputs, tabs, badges y tablas;
- modo de agrupar datos relacionados;
- jerarquía de fichas y formularios;
- tratamiento de gráficos y métricas;
- composición de documentos;
- adaptación específica a móvil y tablet;
- microinteracciones y transiciones funcionales;
- personalidad de iconos, siempre que sean claros y consistentes.

La propuesta puede ser más expresiva, más sobria, más compacta o más editorial, pero debe seguir siendo una herramienta operativa rápida.

---

## 4. Límites que el diseño no puede alterar

- La interfaz web/PWA debe funcionar en escritorio, tablet y navegador móvil.
- Debe ser excelente desde 360 px de ancho.
- No se permiten tablas anchas con scroll horizontal en flujos habituales de móvil.
- Producción y pago son estados independientes.
- `Pendiente` es un estado normal, no un error.
- `Corte solicitado` es secundario y solo puede acompañar un pedido pendiente.
- Precio de producto exactamente cero se muestra como `Gratis`.
- Montos de pago o saldo iguales a cero siguen mostrándose como dinero.
- `Activo`, `Mostrar en web` y `Disponibilidad pública` son controles diferentes.
- La tasa se configura en Página web; USD/BsF se cambia desde la cabecera global.
- WhatsApp se distingue visualmente sin reemplazar el CTA principal.
- La pérdida de conexión debe ser comprensible y nunca confirmar cambios que el
  servidor no haya guardado.
- Los formularios deben conservar datos en progreso y regresar al contexto original.
- No añadir POS, inventario, contabilidad, nómina, delivery, chatbot o funciones de IA.

---

## 5. Cualidades que debe transmitir el producto

El diseño debe sentirse:

- rápido;
- claro;
- confiable;
- profesional;
- preciso con los datos;
- moderno;
- ligero;
- propio de Publiex;
- cómodo durante jornadas reales de trabajo.

No debe sentirse:

- como un ERP antiguo;
- como un template administrativo genérico;
- como un dashboard financiero saturado;
- como una página promocional;
- como una colección de tarjetas enormes;
- como una versión desktop encogida en el teléfono;
- rígido, vacío o excesivamente disperso.

---

## 6. Reglas de composición

### 6.1 Jerarquía

- Cada pantalla tiene un propósito y un CTA principal claramente reconocible.
- El título, contexto, filtros, contenido y acciones siguen un orden constante.
- Los datos relacionados deben verse juntos.
- Las acciones de un registro deben mantenerse en una posición predecible.
- La información secundaria no debe competir con el dato principal.
- Evitar grandes espacios vacíos usados únicamente para llenar la pantalla.

### 6.2 Alineación

- Los encabezados de columnas comparten exactamente el eje de sus valores.
- Cantidades y montos se alinean a la derecha.
- Acciones se alinean de manera uniforme entre filas.
- No utilizar distribución libre para simular tablas.
- Definir anchos o proporciones semánticas para cada tipo de columna.
- Las fichas pueden usar un ancho máximo menor que la pantalla para mantener asociación visual.

### 6.3 Densidad

- Desktop debe ser compacto y legible.
- Las filas operativas deben permitir escanear varios registros sin sentirse comprimidas.
- Móvil debe mostrar solo lo necesario inicialmente y revelar detalles bajo demanda.
- Una tarjeta no debe crecer porque un texto o badge apareció en una fila específica.
- Acciones y pies de tarjeta deben compartir una línea base consistente.

### 6.4 Superficies

El editor puede explorar bordes, bloques tonales, elevación ligera o composiciones más planas. Debe documentar una regla única para:

- fondo de aplicación;
- superficie primaria;
- superficie secundaria;
- elemento seleccionado;
- elemento flotante;
- documento;
- estado interactivo.

No usar sombras distintas arbitrariamente en cada pantalla.

---

## 7. Responsive obligatorio

### 7.1 Viewports que deben diseñarse

- `360 × 800` — móvil compacto.
- `393 × 852` — móvil principal.
- `768 × 1024` — tablet.
- `1024 × 768` — escritorio/tablet horizontal de control.
- `1366 × 768` — escritorio mínimo.
- `1661 × 912` — escritorio principal.

### 7.2 Reglas de móvil

- Recomponer el contenido en lugar de reducirlo proporcionalmente.
- Targets táctiles mínimos de 44 px.
- Navegación inferior con Inicio, Pedidos, Cotizaciones, Clientes y Más.
- Botones primarios full-width cuando ayuden a completar la tarea.
- Dos acciones secundarias pueden organizarse en dos columnas.
- Listas tabulares se transforman en filas ricas o tarjetas compactas con etiquetas.
- Tabs comunes deben repartirse o transformarse; no crear barras de desplazamiento horizontal.
- Modales medianos se convierten en sheet o pantalla completa.
- Menús y selects deben salir del contenedor y verse completos.
- Formularios importantes pueden usar barra sticky con total y Guardar.
- La navegación inferior nunca tapa contenido.
- El teclado móvil no tapa el campo activo ni la acción final.
- Respetar safe areas.

### 7.3 Reglas de tablet

- No asumir que tablet es desktop reducido.
- Sidebar puede convertirse en rail o panel colapsable.
- Dos columnas solo si ambas conservan legibilidad.
- Acciones secundarias pueden agruparse en menú, manteniendo visibles las frecuentes.
- Tablas deben conservar columnas esenciales y transformar metadata secundaria.

### 7.4 Reglas de escritorio amplio

- No estirar contenido indefinidamente.
- Listas pueden usar ancho amplio; fichas y formularios deben conservar límites legibles.
- La separación entre columnas no debe crecer por llenar espacio.
- Sidebars de resumen permanecen próximas al contenido que explican.

---

## 8. Sistema de componentes esperado

El editor debe proponer su propio lenguaje para estos componentes, manteniendo consistencia:

- shell, sidebar, bottom navigation y header;
- búsqueda global y resultados;
- menú Nuevo y menú Más;
- botones primario, secundario, ghost, peligro y WhatsApp;
- inputs, textarea, money input, quantity input y búsqueda;
- select custom, combobox, checkbox, radio, switch y segmented control;
- tabs;
- badges y estados;
- indicador de servicio/publicación;
- toast, tooltip, menú, popover;
- modal, drawer, bottom sheet y pantalla completa móvil;
- page header y section header;
- tarjetas, paneles y métricas;
- listas ricas y tablas;
- tarjeta de producto;
- imagen, uploader y reordenamiento;
- stepper de cantidad;
- timeline y actividad;
- progreso de pago;
- gráficos y tooltips;
- toolbar de documentos.

Cada componente debe incluir estados default, hover, pressed, focus visible, disabled, loading, error y seleccionado cuando corresponda.

---

## 9. Datos y estados para probar las propuestas

Las tres direcciones iniciales deben usar exactamente el mismo contenido para poder compararlas.

### 9.1 Datos normales

- Cliente: `Carlos Martínez`.
- Pedido: `#0154`.
- Total: `$120.00`.
- Pagado: `$60.00`.
- Pendiente: `$60.00`.
- Productos: `2`.
- Estado: `Pendiente`.
- Indicador: `Corte solicitado`.

### 9.2 Datos extremos

- Cliente: `Comercializadora de Publicidad y Exhibidores del Zulia`.
- Producto: `Hablador de Pared Atornillado Personalizado para Exhibición`.
- Monto: `$123,456.78`.
- Equivalente: `12,407,839.39 BsF`.
- Cantidad: `1,250`.
- Hasta seis badges/estados.
- Lista con 100 elementos.

### 9.3 Estados mínimos

- normal;
- hover/focus;
- loading;
- vacío;
- sin resultados;
- error;
- sin conexión;
- publicación en curso;
- éxito;
- contenido largo;
- selector abierto;
- modal/sheet abierto.

---

## 10. Muestra que debe presentar cada editor

Antes de seleccionar una dirección, cada editor debe entregar para cada propuesta:

1. `Foundations mini-board` con color, tipografía, espaciado, superficies y iconos.
2. Shell desktop de 1366 px.
3. Shell móvil de 393 px.
4. Fragmento del Dashboard.
5. Lista de pedidos con columnas y acciones.
6. Detalle de pedido con productos, resumen y acciones.
7. Inicio de un formulario de Nuevo pedido.
8. Tarjeta de producto con switch web.
9. Modal o sheet de Registrar pago con selector abierto.
10. Fragmento de recibo con logo y columnas.
11. Estados vacío, error y sin conexión.
12. Nota de dirección de máximo 250 palabras.

No pedir pantallas adicionales en esta fase. Primero comparar y elegir el lenguaje visual.

---

## 11. Cómo evaluar las propuestas

Puntuar de 1 a 5:

| Criterio | Peso |
|---|---:|
| Claridad y velocidad operativa | 20% |
| Consistencia de componentes | 15% |
| Alineación y asociación de datos | 15% |
| Calidad responsive móvil | 20% |
| Personalidad Publiex | 10% |
| Accesibilidad | 10% |
| Capacidad de escalar a 70 pantallas | 10% |

### Preguntas de decisión

- ¿Se entiende el propósito de cada pantalla en cinco segundos?
- ¿Los datos asociados se leen como un grupo?
- ¿Las acciones frecuentes son predecibles?
- ¿El móvil parece diseñado específicamente?
- ¿El sistema puede repetirse sin inventar una nueva composición?
- ¿Se reconoce Publiex sin depender de llenar todo de azul?
- ¿El diseño funciona con datos largos?
- ¿Sería cómodo usarlo durante todo el día?

No elegir una propuesta únicamente por verse llamativa en una captura.

---

## 12. Entrega después de seleccionar una dirección

Una vez aprobada una propuesta:

1. Convertir sus decisiones en variables y componentes formales.
2. Completar las cinco plantillas maestras.
3. Usar `DESIGN_GENERATION_PLAN.md` para producir todos los lotes.
4. Mantener `UI_UX_BLUEPRINT.md` como inventario de pantallas y funciones.
5. No combinar elementos de propuestas descartadas salvo decisión explícita.
6. Documentar cualquier cambio durable en este archivo o en el handoff final.

---

## 13. Prompt neutral para otros editores

> Propón tres direcciones visuales diferentes para Publiex Administrativo. No copies la composición del prototipo actual y no generes todavía todas las pantallas. Conserva el logo real, azul `#240095`, amarillo `#FCC71E` y Plus Jakarta Sans. El producto es una aplicación web/PWA operativa, responsive para escritorio, tablet y móvil. Lee `DESIGN_STYLES.md` para la libertad y los límites visuales; consulta `UI_UX_BLUEPRINT.md` para funciones y responsive. Las propuestas deben diferenciarse en composición, densidad, jerarquía, superficies y navegación, no solo en colores. Usa exactamente los mismos datos de prueba en las tres. Entrega para cada dirección foundations, shell desktop/móvil, dashboard, lista y detalle de pedido, formulario, tarjeta de producto, registrar pago, fragmento de recibo y estados globales. Explica ventajas y riesgos. Detente para selección antes de desarrollar el proyecto completo.

---

## 14. Checklist de neutralidad y calidad

- [ ] El archivo no obliga a seguir una metodología de diseño externa.
- [ ] El editor conserva libertad compositiva real.
- [ ] Las tres propuestas son materialmente distintas.
- [ ] No se copió el prototipo local.
- [ ] No se modificaron reglas funcionales.
- [ ] Marca y accesibilidad se conservaron.
- [ ] Desktop y móvil se diseñaron juntos.
- [ ] Se probaron datos extremos.
- [ ] La dirección puede escalar a 70 pantallas.
- [ ] La selección ocurre antes de la producción completa.
