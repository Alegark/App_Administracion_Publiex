# Plan de generación del proyecto visual — Publiex

> Propósito: construir en una aplicación de diseño el proyecto visual completo de Publiex, incluyendo sistema de componentes, pantallas, estados, responsive y prototipos, antes de trasladarlo al repositorio de desarrollo.  
> Especificación detallada: `docs/design/UI_UX_BLUEPRINT.md`.  
> Reglas funcionales: `SPECS.md`.  
> Identidad y UX: `docs/STYLE.md`.
> Este archivo ordena el trabajo; no duplica la descripción completa de cada pantalla.

---

## 1. Objetivo

Crear y aprobar externamente todo el proyecto visual de Publiex Administrativo
y el catálogo público coordinado como **dos aplicaciones independientes**. El
administrativo y la web comparten marca y contratos, pero no shell, autenticación,
origen, bundle ni pipeline. La aplicación de diseño debe entregar un sistema
coherente, navegable y responsive que luego pueda implementarse como React
web/PWA sin volver a decidir composiciones, alineaciones o jerarquías pantalla
por pantalla.

El diseño debe realizarse por lotes pequeños. Ningún lote nuevo comienza hasta que el anterior cumple su gate de aprobación. La herramienta no debe generar las 70 pantallas simultáneamente porque eso suele producir componentes inconsistentes, omisiones y responsive improvisado.

### 1.1 Resultado final

- Proyecto visual completo, no solo un UI Kit.
- Componentes reutilizables con variantes.
- 70 pantallas base identificadas en el blueprint.
- Versiones móviles obligatorias de todos los patrones y flujos prioritarios.
- Frames tablet de patrones representativos.
- Prototipos conectados de los flujos principales.
- Estados vacío, loading, error, sin conexión, confirmación y éxito.
- Documentos: presupuesto, recibo e informes.
- Handoff con medidas, tokens, comportamiento y assets exportables.

### 1.2 Modo de trabajo

La interfaz administrativa funciona en modo **Operate**: la prioridad es terminar tareas con rapidez, leer el estado del negocio y reducir errores. La expresión de marca vive en el logo, color, tipografía, precisión del layout y pequeños acentos; nunca debe ocultar datos o acciones.

---

## 2. Archivos que debe recibir la aplicación de diseño

Entregar juntos:

1. `docs/design/UI_UX_BLUEPRINT.md` — inventario y especificación visual completa.
2. `docs/design/DESIGN_GENERATION_PLAN.md` — orden de producción y validación.
3. `docs/STYLE.md` — identidad, tokens y reglas UX.
4. `SPECS.md` — consulta funcional cuando una interacción sea ambigua.
5. Logo Publiex horizontal y símbolo P en formatos de alta calidad.
6. `Presupuesto-00004.pdf` como referencia documental.
7. Capturas de la web pública actual únicamente como continuidad de marca.
8. Datos de muestra del catálogo sin credenciales ni información privada real.

La herramienta debe tratar el prototipo local actual como referencia de contenido y anti-ejemplo de inconsistencias, no como composición que deba copiarse.

---

## 3. Reglas de ejecución para la herramienta

### 3.1 Antes de generar una pantalla

1. Leer su identificador en `UI_UX_BLUEPRINT.md`.
2. Identificar la plantilla maestra aplicable.
3. Reutilizar componentes y variables ya aprobados.
4. Definir primero desktop y móvil en paralelo.
5. Probar datos cortos, normales y largos.
6. Incluir estados relevantes.
7. Conectar las acciones principales en el prototipo.

### 3.2 Prohibiciones de ejecución

- No crear un componente nuevo si uno aprobado cubre la función.
- No cambiar tokens o navegación dentro de un lote de pantallas.
- No usar `space-between` para simular columnas tabulares.
- No resolver móvil con scroll horizontal.
- No ocultar acciones frecuentes en menús.
- No producir pantallas sin contenido realista.
- No avanzar con observaciones críticas abiertas.
- No exportar código hasta aprobar el proyecto visual.

### 3.3 Viewports obligatorios

- Móvil principal: `393 × 852`.
- Móvil compacto de control: `360 × 800`.
- Tablet representativa: `768 × 1024`.
- Escritorio mínimo: `1366 × 768`.
- Escritorio principal: `1661 × 912`.

Cuando una pantalla tenga tabla, panel lateral, modal, selector o documento, validar también `1024 × 768`.

---

## 4. Estructura del archivo de diseño

Crear estas páginas en este orden:

| Página | Contenido |
|---|---|
| `00_Cover` | objetivo, fuentes, estado y responsables |
| `01_Foundations` | marca, color, tipografía, grilla, espaciado y motion |
| `02_Components` | componentes y variantes |
| `03_Patterns` | plantillas maestras responsive |
| `04_Desktop_Admin` | pantallas administrativas desktop |
| `05_Tablet_Admin` | adaptaciones tablet representativas |
| `06_Mobile_Admin` | pantallas administrativas móvil |
| `07_Documents` | presupuesto, recibo e informes |
| `08_Public_Catalog` | catálogo público responsive |
| `09_States` | loading, vacío, error, sin conexión y confirmaciones |
| `10_Prototype` | flujos conectados |
| `11_Handoff` | redlines, assets y correspondencia con desarrollo |

### 4.1 Nomenclatura de frames

```text
[ID] / [Viewport] / [Estado]
```

Ejemplos:

```text
ORD-02 / Desktop-1661 / Default
ORD-02-M / Mobile-393 / Product-Selected
PAY-02-M / Mobile-393 / Method-Open
WEB-04 / Desktop-1366 / Publish-Error
```

### 4.2 Nomenclatura de componentes

```text
Navigation/SidebarItem
Action/Button/Primary
Data/RichRow/Order
Status/Publish/Error
Form/Input/Money
Overlay/Sheet/FullScreen
Document/PreviewToolbar
```

Prohibido usar nombres como `Frame 25`, `Card Copy 4` o componentes ligados a una única pantalla cuando sean reutilizables.

---

## 5. Gates de aprobación generales

Cada lote se entrega con desktop y móvil juntos. Revisar en máximo dos rondas:

### Ronda 1 — Revisión estructural

- jerarquía;
- alineación;
- densidad;
- ubicación de acciones;
- transformación responsive;
- cobertura funcional;
- reutilización de componentes.

Se agrupan todas las correcciones y se ejecutan en un solo pase.

### Ronda 2 — Confirmación

- comprobar que se resolvió el lote;
- registrar pendientes no críticos;
- congelar los componentes aprobados;
- autorizar el siguiente lote.

Después de la segunda ronda no seguir puliendo indefinidamente. Los problemas sistémicos vuelven al lote de componentes; los detalles propios se registran en handoff.

### Gate universal

Un lote se aprueba solo si:

- no existe overflow horizontal móvil;
- todas las columnas comparten ejes con sus encabezados;
- las acciones repetidas ocupan posiciones constantes;
- el CTA principal se identifica en menos de cinco segundos;
- el contenido largo no rompe el layout;
- los componentes usados ya pertenecen al sistema o se incorporan formalmente;
- existen estados relevante y feedback;
- la versión móvil es una recomposición real;
- se mantiene el significado correcto de estados y dinero.

---

## 6. Lote 0 — Preparación y cobertura

### Objetivo

Configurar el proyecto de diseño, cargar fuentes y assets, y crear una matriz visible de las 70 pantallas.

### Trabajo

- Crear páginas del archivo.
- Importar logo y Plus Jakarta Sans.
- Copiar los 70 identificadores del blueprint a un tablero de cobertura.
- Crear columnas `Pendiente`, `En diseño`, `Revisión`, `Aprobado` y `Handoff`.
- Marcar vínculos entre desktop y móvil.
- Crear leyenda de decisiones `TODO/DECISION`.

### Entregable

Tablero de cobertura y estructura vacía del archivo.

### Gate 0

- Los 70 identificadores están presentes una sola vez.
- No hay módulos omitidos.
- Assets de marca disponibles.
- No se ha diseñado ninguna pantalla antes de fijar fundamentos.

---

## 7. Lote 1 — Fundamentos visuales

### Objetivo

Definir la única base visual permitida para todo el proyecto.

### Trabajo

- Variables de color según el blueprint.
- Tipografía y escala de texto.
- Escala de espaciado.
- Radios, bordes y elevación.
- Grillas desktop, tablet y móvil.
- Iconografía.
- Motion 150–220 ms y reduced motion.
- Estilos de cifras monetarias.
- Reglas de densidad para listas y formularios.

### Frames de prueba

Crear una hoja de prueba con:

- título y cabecera;
- formulario;
- lista tabular;
- tarjeta de producto;
- panel de métricas;
- modal;
- sheet móvil;
- presupuesto/recibo pequeño.

### Gate 1

- Marca Publiex reconocible sin saturar de azul.
- Plus Jakarta Sans aplicada.
- Contraste AA.
- Espaciado y grillas con valores definidos.
- Cifras y columnas monetarias alineables.
- Aprobación explícita antes del UI Kit.

---

## 8. Lote 2 — Componentes y estados

### Objetivo

Construir el UI Kit completo antes de componer módulos.

### Componentes obligatorios

- navegación desktop/móvil;
- cabecera global y búsqueda;
- botones, icon buttons y WhatsApp;
- campos, textarea, money input y quantity input;
- select/combobox custom, checkbox, radio, switch y segmented control;
- tabs sin overflow;
- badges y estados;
- indicador de servicio/publicación;
- toast, tooltip, popover y menú;
- modal, drawer y bottom sheet;
- encabezados, paneles y barras sticky;
- métricas y KPI;
- rich rows y data table;
- tarjeta de producto;
- carga/gestión de imágenes;
- stepper de cantidad;
- timeline, progreso de pago y chart tooltip;
- preview toolbar.

### Estados obligatorios

Default, hover, pressed, focus, disabled, loading, error, seleccionado y reduced motion cuando aplique.

### Stress test

Probar:

- nombre de cliente de 45 caracteres;
- nombre de producto de 60 caracteres;
- monto `$123,456.78` y equivalente BsF;
- seis badges;
- botón de dos líneas;
- lista con 1, 10 y 100 elementos;
- selector abierto dentro de modal y sheet.

### Gate 2

- No hay componentes duplicados.
- Targets táctiles de 44 px.
- Selectores no se recortan.
- Tabs móviles no generan scroll.
- Rich rows y tablas tienen reglas de columnas.
- Componentes congelados para composición.

---

## 9. Lote 3 — Plantillas maestras y shell

### Objetivo

Resolver una sola vez la estructura que heredarán todos los módulos.

### Plantillas

1. Lista operativa.
2. Ficha de entidad.
3. Creación transaccional.
4. Editor largo.
5. Centro analítico.

### Shell

- sidebar desktop;
- navegación inferior móvil;
- header global;
- búsqueda abierta/cerrada;
- selector USD/BsF;
- menú `+ Nuevo`;
- menú Más;
- banner sin conexión;
- estados de publicación/servicio.

### Frames incluidos

- AUTH-01, AUTH-02 y AUTH-03.
- Shell vacío en los cinco viewports.
- Búsqueda global con resultados, vacío y error.
- Menú Nuevo y Más abiertos.

### Gate 3

- Navegación funciona a 360, 393, 768, 1024, 1366 y 1661 px.
- El shell no cambia entre módulos.
- Todas las plantillas tienen versión desktop y móvil.
- Las columnas y acciones están documentadas.

---

## 10. Lote 4 — Inicio y pedidos

### Objetivo

Diseñar el flujo operativo más frecuente y usarlo como prueba real del sistema.

### Pantallas

- DASH-01.
- ORD-01 a ORD-09.

### Estados prioritarios

- Dashboard normal, sin datos y sin conexión.
- Pedido pendiente, hecho y entregado.
- Corte solicitado solo con pendiente.
- Pedido sin cliente.
- Producto Gratis.
- Pago completo, parcial y sin pago.
- Selector de método abierto.
- Recibo desktop y móvil.
- Entrega con saldo.

### Prototipo

Dashboard → Nuevo pedido → seleccionar/crear cliente → agregar productos → cambiar cantidad/precio → pago parcial → guardar → detalle → registrar pago → recibo.

### Gate 4

- El pedido se completa sin perder contexto.
- Productos disponibles y productos seleccionados se distinguen claramente.
- Cantidad, precio y total están alineados.
- El resumen permanece accesible.
- Las acciones del detalle tienen jerarquía, no aglomeración.
- Móvil permite completar el flujo con una mano y sin overflow.

---

## 11. Lote 5 — Cotizaciones y documentos

### Pantallas

- QUO-01 a QUO-04.
- DOC-01.

### Estados prioritarios

- abierta, convertida y cerrada;
- revisión por antigüedad;
- selección múltiple;
- imágenes existentes y del equipo;
- presupuesto de una y varias páginas;
- PDF/WhatsApp/correo.

### Prototipo

Nueva cotización → seleccionar cliente → productos e imágenes → condiciones → preview → guardar → convertir en pedido.

### Gate 5

- El flujo reutiliza patrones de pedido sin mezclar pago.
- Ver, Convertir y Cerrar tienen jerarquía correcta.
- La alerta de revisión es compacta.
- Presupuesto conserva identidad y columnas alineadas.
- Segunda página de imágenes funciona en móvil y desktop.

---

## 12. Lote 6 — Clientes

### Pantallas

- CUS-01 a CUS-09.

### Estados prioritarios

- persona/empresa;
- con/sin saldo;
- cliente inactivo;
- ficha con y sin actividad;
- nota importante;
- tabs con 0, 1 y múltiples registros.

### Prototipo

Lista → filtrar inactivo → WhatsApp → ficha → tab Pedidos/Pagos → crear pedido con cliente precargado.

### Gate 6

- Lista desktop usa columnas uniformes.
- Ficha no esparce datos por todo el ancho.
- Tabs caben sin scroll horizontal.
- Pagos móviles usan recuadros separados y etiquetas.
- Acciones mantienen el mismo orden y tamaño.

---

## 13. Lote 7 — Productos y categorías

### Pantallas

- PRO-01 a PRO-06.
- CAT-01.

### Estados prioritarios

- web on/off;
- activo/inactivo;
- por encargo/disponible;
- cero = Gratis;
- sin variantes, una y once variantes;
- una y cinco imágenes;
- imagen cargando/error de publicación;
- ofertas por cantidad.

### Prototipo

Productos → filtrar En web → editar → reordenar imágenes/cambiar portada → editar variante gratis → preview → publicar.

### Gate 7

- Tarjetas iguales en altura.
- Móvil evita tarjetas excesivamente altas.
- Switch Mostrar en web es visible y distinto de Activo.
- Portada, orden y eliminación de imágenes son claros.
- No existe lenguaje de inventario.
- Editor largo conserva acciones y contexto.

---

## 14. Lote 8 — Pagos

### Pantallas

- PAY-01 a PAY-03.

### Estados prioritarios

- distintas monedas;
- varios métodos;
- múltiples pagos en un pedido;
- pago mayor al saldo;
- selector custom abierto;
- pago sin cliente registrado.

### Prototipo

Pagos → Registrar → buscar pedido → método/moneda → guardar → detalle → recibo.

### Gate 8

- Columnas compactas y asociables.
- Móvil usa pares etiqueta/valor.
- Monto y saldo no son ambiguos.
- Selector no se recorta.
- Tasa histórica visible cuando corresponde.

---

## 15. Lote 9 — Marketing

### Pantallas

- MKT-01 a MKT-06.

### Estados prioritarios

- borrador, cola, envío, enviada, parcial y error;
- segmento vacío y con muchos destinatarios;
- resultados sin datos y completos;
- atribución pendiente.

### Prototipo

Clientes para contactar → seleccionar segmento → crear campaña → preview → confirmar envío → resultados.

### Gate 9

- Tasa de respuesta, conversión y ganancia se distinguen.
- Datos no están dispersos.
- Destinatarios concretos se muestran antes de enviar.
- No se inventa atribución ni capacidades de IA.
- Móvil conserva edición utilizable.

---

## 16. Lote 10 — Página web y catálogo público

### Pantallas administrativas

- WEB-01 a WEB-05.

### Pantallas públicas

- PUB-01 a PUB-05.

### Estados prioritarios

- publicado, publicando, error y sin conexión;
- tasa actual/historial;
- publicación parcial;
- banner activo/inactivo;
- producto Gratis;
- imagen faltante;
- carrito vacío/completo.

### Prototipos

1. Administrativo: actualizar tasa → confirmar → publicar → verificar estado.
2. Administrativo: crear/reordenar banner → preview móvil/desktop.
3. Público: inicio → categoría → producto/variante → carrito → WhatsApp.

### Gate 10

- Resumen web móvil agrupa métricas visualmente.
- Tasa configurada y selector de moneda global no se confunden.
- Errores de publicación son entendibles.
- Catálogo conserva la marca.
- No aparecen credenciales ni panel administrativo público.

---

## 17. Lote 11 — Informes

### Pantallas

- REP-01 a REP-06.

### Estados prioritarios

- períodos y comparación múltiple;
- sin datos;
- muchas filas;
- preview PDF/XLSX/CSV;
- filtros aplicados.

### Prototipo

Centro → Ventas → período/comparaciones → preview → exportar.

### Gate 11

- KPI tienen jerarquía.
- Gráficos no dominan ni pierden legibilidad móvil.
- Filtros aplicados aparecen en preview.
- Solo se ofrecen formatos relevantes.
- No se incluye ticket promedio ni análisis excluidos.

---

## 18. Lote 12 — Configuración, sesiones y backups

### Pantallas

- SET-01 a SET-09.
- SYS-01 y SYS-02.

### Estados prioritarios

- integración conectada/desconectada/error;
- sesiones activas y revocación;
- identidad Access, expiración, cierre y sesión revocada;
- backup en progreso/éxito/error;
- restauración con confirmación;
- sin conexión y publicación en curso.

### Prototipos

1. Configuración → ver sesiones → revisar acceso → revocar/cerrar sesión.
2. Backups Turso/R2 → crear/exportar → listar → restaurar aislado → validar → confirmar.
3. Email → configurar → envío de prueba.

### Gate 12

- Configuración no es una pared de formularios.
- Navegación interna funciona en móvil.
- Acciones peligrosas tienen confirmación clara.
- Moneda principal no aparece en Configuración.
- Credenciales nunca se representan como texto expuesto.
- No aparecen servidor LAN, QR de pairing, SQLite operativo ni sync local.

---

## 19. Lote 13 — Estados globales y hardening

### Objetivo

Probar el sistema completo en condiciones reales y extremas.

### Matriz de estados

Para cada plantilla maestra, diseñar:

- loading;
- vacío;
- búsqueda sin resultados;
- error recuperable;
- sin conexión;
- guardado;
- contenido largo;
- permiso futuro restringido;
- 200% de zoom conceptual;
- reduced motion.

### Pruebas responsive

- 360×800;
- 393×852;
- 768×1024;
- 1024×768;
- 1366×768;
- 1661×912;
- texto aumentado;
- teclado móvil visible;
- safe areas.

### Gate 13

- Cero scroll horizontal inesperado.
- Cero selectores/modales recortados.
- Cero acciones superpuestas por navegación inferior.
- Cero columnas sin etiqueta en móvil.
- Cero cambio semántico de estados.
- Todos los hallazgos se resuelven en un pase agrupado y una confirmación.

---

## 20. Lote 14 — Prototipo integral

Conectar estos flujos en la página `10_Prototype`:

1. Buscar cliente → ficha → pedido → pago → recibo.
2. Cotización → imágenes → presupuesto → pedido.
3. Producto → imágenes/variantes → publicación web.
4. Tasa → publicación → catálogo público.
5. Cliente inactivo → campaña → resultados.
6. Móvil autenticado → pedido → WhatsApp.
7. Informe → filtros → preview → exportación.
8. Backup → restauración.

### Gate 14

- No hay frames huérfanos en flujos críticos.
- Atrás/Cancelar regresan al contexto correcto.
- Los estados de éxito llevan a una siguiente acción razonable.
- Desktop y móvil comparten lógica, no composición idéntica.

---

## 21. Lote 15 — Handoff hacia desarrollo

### 21.1 Congelar el diseño

- Marcar versión aprobada.
- Bloquear Foundations y Components.
- Identificar frames finales.
- Separar exploraciones descartadas.
- Completar tablero de cobertura.

### 21.2 Entregar

- Enlace/archivo fuente del proyecto de diseño.
- Biblioteca de componentes.
- Variables/tokens exportables.
- Assets SVG/PNG/WebP.
- Logo en variantes aprobadas.
- Iconos propios si existen.
- Redlines de patrones principales.
- Especificación de breakpoints.
- Prototipos.
- Lista de TODO/DECISION no resueltos.
- Tabla de correspondencia frame → componente/ruta futura.

### 21.3 Tabla de correspondencia mínima

| Diseño | Implementación futura |
|---|---|
| Foundations/Color | `apps/admin-ui/src/styles/tokens.css` |
| Foundations/Layout | estilos globales y shell |
| Components | `packages/ui` |
| Dashboard | `apps/admin-ui/src/features/dashboard` |
| Pedidos | `apps/admin-ui/src/features/orders` |
| Cotizaciones | `apps/admin-ui/src/features/quotes` |
| Clientes | `apps/admin-ui/src/features/customers` |
| Productos | `apps/admin-ui/src/features/products` |
| Pagos | `apps/admin-ui/src/features/payments` |
| Marketing | `apps/admin-ui/src/features/marketing` |
| Página web | `apps/admin-ui/src/features/web` |
| Informes | `apps/admin-ui/src/features/reports` |
| Configuración | `apps/admin-ui/src/features/settings` |
| Catálogo público | repositorio `Alegark/CatalogoPubliex`; `/catalog` en `admin-ui` es transitorio |

No copiar código exportado directamente sobre el repositorio. Primero comparar estructura, accesibilidad, dependencias y compatibilidad con React web/PWA. El diseño aprobado es la autoridad visual; la arquitectura del repositorio sigue siendo la autoridad técnica.

### Gate 15

- 70/70 pantallas base cubiertas.
- Flujos críticos navegables.
- Responsive aprobado.
- Componentes y tokens documentados.
- Assets disponibles.
- TODOs explícitos.
- No quedan decisiones visuales importantes para improvisar durante implementación.

---

## 22. Tablero de seguimiento

Usar esta estructura para cada lote:

| Campo | Contenido |
|---|---|
| Lote | número y nombre |
| Responsable | diseñador/herramienta |
| Estado | pendiente, diseño, revisión, aprobado, handoff |
| Frames | identificadores incluidos |
| Desktop | pendiente/aprobado |
| Móvil | pendiente/aprobado |
| Tablet | pendiente/aprobado/no aplica |
| Estados | cobertura |
| Ronda | 0, 1 o 2 |
| Hallazgos críticos | lista corta |
| Decisiones | enlaces/anotaciones |
| Fecha de aprobación | fecha |

No usar comentarios sueltos como único registro. Los hallazgos críticos deben convertirse en tareas visibles del lote.

---

## 23. Checklist final del proyecto visual

### Cobertura

- [ ] 70 pantallas base del blueprint.
- [ ] Variantes móviles de todos los patrones y flujos prioritarios.
- [ ] Tablet representativa.
- [ ] Estados globales.
- [ ] Documentos.
- [ ] Catálogo público.

### Consistencia

- [ ] Un shell.
- [ ] Cinco plantillas maestras.
- [ ] Un UI Kit sin duplicados.
- [ ] Columnas definidas, no separación improvisada.
- [ ] Acciones constantes.
- [ ] Tipografía, color y espaciado centralizados.

### Responsive

- [ ] 360 y 393 px sin overflow.
- [ ] Tabs sin barras horizontales.
- [ ] Listas móviles con etiquetas.
- [ ] Modales/selectores completos.
- [ ] Barra inferior sin tapar contenido.
- [ ] Controles táctiles de 44 px.

### Semántica

- [ ] Gratis solo para precios de producto cero.
- [ ] Montos cero siguen siendo dinero.
- [ ] Pendiente no es error.
- [ ] Corte solicitado solo con Pendiente.
- [ ] Producción y pago independientes.
- [ ] Activo, visible web y disponibilidad son conceptos separados.
- [ ] Tasa en Página web; USD/BsF en cabecera.

### Handoff

- [ ] Componentes y variables publicados.
- [ ] Assets exportables.
- [ ] Prototipos conectados.
- [ ] Redlines y breakpoints.
- [ ] Frames finales identificados.
- [ ] TODO/DECISION visibles.
- [ ] Tabla diseño → implementación.

---

## 24. Prompt inicial para la aplicación de diseño

Usar este texto al iniciar el proyecto:

> Construye el proyecto visual completo de Publiex Administrativo y su catálogo público coordinado. Lee primero `UI_UX_BLUEPRINT.md` y usa `DESIGN_GENERATION_PLAN.md` como orden obligatorio de producción. No generes todas las pantallas a la vez. Empieza únicamente por el Lote 0 y detente en su gate de aprobación. El producto es una aplicación web/PWA operativa, responsive para escritorio, tablet y móvil. Debe usar el logo Publiex, azul `#240095`, amarillo `#FCC71E` y Plus Jakarta Sans. La interfaz debe ser clara, blanca, compacta, alineada y consistente. Móvil debe recomponerse sin tablas anchas ni scroll horizontal. No inventes funciones fuera de V1 ni cambies reglas de negocio. Conserva los identificadores de pantalla y reutiliza componentes aprobados.

### Prompt para continuar un lote

> Continúa únicamente con el Lote [N] de `DESIGN_GENERATION_PLAN.md`. Usa Foundations, Components y Patterns ya aprobados sin crear alternativas paralelas. Produce juntos desktop y móvil, incluye los estados indicados y conecta el prototipo del lote. Al terminar, entrega una lista de frames, componentes reutilizados, componentes nuevos justificados, decisiones abiertas y comprobación del gate. No avances al siguiente lote.

### Prompt para revisión

> Revisa el Lote [N] contra su gate, `UI_UX_BLUEPRINT.md` y los viewports obligatorios. Reporta en una sola lista los problemas de jerarquía, alineación, densidad, responsive, estados, accesibilidad y cobertura. Corrige todos los hallazgos materiales en un solo pase y presenta una confirmación final. No rediseñes Foundations ni Components aprobados salvo que el defecto sea sistémico y esté documentado.
