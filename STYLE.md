# STYLE.md — Publiex Administrativo

> **Estado:** Guía de referencia UX/UI V1 — diseño final aún abierto  
> **Fecha:** 2026-08-10  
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
10. Si se proporciona el repositorio GitHub actual, auditar tipografía, componentes, radios, iconografía, espaciado y responsive antes de modificar esta baseline.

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

Hasta revisar el repositorio actual:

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

Estos neutros pueden ajustarse después de auditar la web actual.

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

# 28. Cotizaciones antiguas

Después del umbral:

```text
5 cotizaciones llevan +3 días abiertas
[Revisar]
```

Vista múltiple:

```text
[ ] Cliente A
[ ] Cliente B
[ ] Cliente C

[Cerrar seleccionadas]
```

Permitir abrir una antes.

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
Habladores · Desde $3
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

---

# 42. Radios y sombras

Hasta revisar la web:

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
No se guardarán cambios hasta recuperar la conexión.

[Reintentar]
```

No prometer operación offline ni sincronización posterior. Conservar en memoria
el formulario actual cuando sea seguro y bloquear únicamente las acciones que
escriben datos.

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
[Exportar PDF]
[Enviar correo]
[Abrir WhatsApp]
```

Página referencial opcional.

PDF final en formato de impresión/A4 según plantilla.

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

# 57. Repositorio GitHub pendiente

**Sí, el link del proyecto actual de Publiex es muy útil.**

Debe usarse para:

- extraer tipografía real;
- revisar colores secundarios actuales;
- inspeccionar componentes;
- espaciado;
- editor de productos;
- responsive;
- plantilla de presupuesto;
- lógica reutilizable;
- iconografía;
- analytics;
- evitar reconstruir lo que ya funciona.

Cuando se proporcione:

1. auditar primero;
2. actualizar `STYLE.md`;
3. distinguir entre:
   - identidad a conservar;
   - UI antigua que puede mejorarse;
   - lógica reutilizable;
   - componentes a reemplazar.

No copiar errores de la web solo por consistencia.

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

# 60. Referencia de workflow de diseño — Open Design

Repositorio:

```text
https://github.com/nexu-io/open-design
```

Plugins oficiales de referencia:

```text
https://github.com/nexu-io/open-design/tree/main/plugins/_official
```

## Rol dentro de Publiex

Open Design se utiliza como **referencia de proceso para diseñar, revisar y refinar componentes**, no como una librería visual obligatoria ni como fuente del diseño final.

`STYLE.md` sigue siendo la fuente de coherencia visual del proyecto.

La web actual de Publiex sigue siendo una referencia secundaria de identidad.

## Workflow recomendado para componentes nuevos

Para una pantalla/componente significativo:

```text
DISCOVER
-> DIRECTION
-> IMPLEMENT
-> CRITIQUE
-> REFINE
```

### DISCOVER

Antes de diseñar:

- leer el objetivo funcional en `SPECS.md`;
- leer la sección relevante de `STYLE.md`;
- inspeccionar componentes existentes equivalentes;
- identificar desktop/mobile behavior;
- identificar la acción principal del usuario;
- identificar restricciones de espacio/datos.

No diseñar primero y buscar la justificación después.

---

### DIRECTION

Elegir una dirección visual coherente antes de generar muchas variantes.

Definir brevemente:

- jerarquía;
- layout;
- acción principal;
- densidad;
- comportamiento responsive;
- componentes existentes a reutilizar.

Si todavía no existe un patrón aprobado, se puede proponer uno nuevo, pero debe poder reutilizarse posteriormente.

---

### IMPLEMENT

Construir el componente con:

- design tokens;
- componentes base;
- estados loading/error/empty;
- responsive real;
- accesibilidad;
- reglas funcionales de `SPECS.md`.

No añadir un nuevo lenguaje visual local a una sola pantalla.

---

### CRITIQUE

Antes de considerar el componente terminado, revisar al menos:

- claridad;
- jerarquía;
- consistencia;
- densidad;
- accesibilidad;
- responsive;
- fidelidad a la intención;
- cantidad de clics;
- campos innecesarios;
- coherencia con componentes vecinos.

La crítica debe buscar el problema de mayor impacto, no producir una lista infinita de cambios cosméticos.

---

### REFINE

Preferir el **cambio mínimo que mejora claramente el componente**.

No rediseñar toda una pantalla cuando el problema es:
- jerarquía;
- spacing;
- un CTA;
- responsive;
- accesibilidad;
- densidad.

Después del cambio:
- volver a revisar;
- parar cuando el resultado sea coherente.

---

## Workflow para refinar componentes existentes

Cuando el componente ya existe:

1. inspeccionarlo;
2. identificar el mayor problema;
3. elegir **una dirección principal de refinamiento**:
   - claridad;
   - jerarquía;
   - polish;
   - accesibilidad;
   - responsive;
   - fidelidad;
4. hacer un patch pequeño y revisable;
5. comprobar contra `STYLE.md`;
6. verificar desktop y móvil;
7. evitar introducir un lenguaje visual nuevo.

---

## No usar Open Design como

- catálogo de componentes que debamos copiar;
- obligación de instalar sus plugins;
- sustituto de `STYLE.md`;
- sustituto de revisión humana;
- justificación para rediseñar componentes aprobados;
- fuente automática de colores, tipografías o tokens de Publiex.

---

## Uso por subagentes de UI

Cuando GPT-5.6 Sol delegue un componente visual, el prompt del subagente debería incluir:

```text
1. Objetivo funcional / SPECS
2. Sección STYLE relevante
3. Componentes existentes de referencia
4. Breakpoints/estados necesarios
5. Acción principal
6. Restricciones
7. Acceptance criteria
```

Al finalizar, el subagente debe indicar:

- qué patrón reutilizó;
- qué decisiones visuales tomó;
- comportamiento desktop;
- comportamiento móvil;
- estados implementados;
- comprobaciones realizadas.

---

## Prioridad visual

En caso de conflicto:

```text
Requisito explícito del dueño
    >
SPECS.md para comportamiento
    >
STYLE.md
    >
componentes/patrones ya aprobados de Publiex
    >
Open Design como referencia de workflow
```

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
