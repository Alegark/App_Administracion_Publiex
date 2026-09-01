# QA Walkthrough — 2026-08-15

> Prueba manual ejecutada como usuario sobre el prototipo React del
> administrativo (`apps/admin-ui`) en el dev server local
> (`http://127.0.0.1:5173/`), en viewport de escritorio y móvil (393x852).
> El objetivo es inventariar lo que funciona, lo que falta y lo que debe
> corregirse antes de pasar el trabajo a un agente de implementación.

> Regla de lectura: `funciona` en este documento describe comportamiento visual
> del prototipo salvo que se indique expresamente Worker/Turso/R2. Los datos son
> fixtures y los cambios locales no prueban persistencia después de recargar.

## Alcance y método

- Se recorrieron los 9 módulos del menú: Inicio, Pedidos, Cotizaciones,
  Clientes, Productos, Pagos, Marketing, Página web, Informes y Configuración.
- Se probaron los flujos de creación (Nuevo pedido, Nueva cotización), las
  fichas de cliente, el detalle de pedido, el modal de recibo, el modal de
  registrar pago, el menú "+ Nuevo" y la navegación móvil con el drawer "Más".
- Se comprobó ausencia de scroll horizontal en móvil (393 px) en Pedidos,
  Cotizaciones, Clientes, Pagos y Productos.
- Consola del navegador sin errores; solo mensajes de Vite y React DevTools.

## 1. Lo que funciona (verificado)

### Navegación y shell

- Sidebar de escritorio con los grupos Operación, Catálogo, Comercial, Web y
  Sistema; item activo resaltado.
- Barra móvil inferior: Inicio, Pedidos, Cotizaciones, Clientes y Más.
- Drawer "Más" con acceso a Productos, Pagos, Marketing, Página web, Informes
  y Configuración.
- Selector de moneda USD/BsF funcional en la cabecera: `$95.00` se muestra
  como `9.547,50 BsF` al cambiar a BsF (usa la tasa 100,50).

### Inicio (dashboard)

- Ventas del mes, Por cobrar, Pedidos pendientes y Hechos por entregar.
- Gráfico "Ventas diarias · Agosto" con ejes.
- Panel "Necesita atención" con 4 alertas.
- Panel "Pedidos pendientes" con progreso de pago y acciones.
- "Actividad reciente".
- "Ver todos" navega a la lista de pedidos.

### Pedidos

- Lista con tabs Pendientes/Hechos/Entregados/Todos.
- Detalle de pedido con tabla Producto/Cantidad/Total, Resumen y acciones.
- "Marcar hecho" cambia el estado y muestra toast.
- Modal "Registrar pago" con pedido, cliente, saldo, monto y método
  (Efectivo, Transferencia, Pago móvil, Tarjeta, Otro).
- Modal "Recibo" con logo real (`logo-publiex.png`), tabla y totales.
- "Corte solicitado" solo se muestra cuando el pedido está pendiente.

### Cotizaciones

- Lista con tabs Abiertas/Convertidas/Cerradas/Todas y alerta de antigüedad.
- Detalle con productos, resumen y acciones Convertir en pedido / Cerrar.
- La conversión y cierre actualizan el estado y muestran toast.
- "Nueva cotización" reutiliza el flujo de nuevo pedido en modo cotización.

### Clientes

- Lista con resumen (clientes, con saldo, por contactar), tabs de filtro y
  tabla con CLIENTE/PEDIDOS/COMPRADO/SALDO/ÚLTIMA COMPRA/ACCIONES.
- Sección "Clientes para contactar" con acciones WhatsApp y Ver ficha.
- Ficha de cliente con métricas y tabs Resumen, Pedidos, Pagos, Datos, Notas.

### Productos

- 36 productos cargados, resumen "visibles en web", tabs
  Todos/En web/Solo interno/Por encargo.
- Switch "Mostrar en web" por tarjeta (estado local).
- Precios con 2 decimales y "Gratis" para precio 0 (el componente de precio
  lo soporta; los datos actuales no muestran un producto en 0 en la vista).

### Pagos y Marketing

- Pagos: lista con PAGO/PEDIDO/CLIENTE/MONTO/MÉTODO/ACCIONES.
- Marketing: lista de campañas con estado, destinatarios y KPIs
  (Respondieron 46%, Compraron 23%, Ganancia atribuida $340.00).

### Página web

- Tasa de cambio `1 USD = 100,50 BsF` con estado de actualización.
- Publicación con conteos Productos 36, Visibles 35, Imágenes 59.
- Lista de banners con posición.

### Responsive

- Sin overflow horizontal en 393 px en los módulos probados.
- Tabs de pedidos y cotizaciones se reparten en el ancho móvil.

## 2. Apartados faltantes (según UI_UX_BLUEPRINT y ROADMAP)

### Críticos para operar

- **Crear cliente (CUS-02):** "Nuevo cliente" del menú "+ Nuevo" solo navega a
  la lista; no abre formulario.
- **Editor de producto (PRO-02):** "Nuevo producto", "Editar" y "Ver" en las
  tarjetas de producto no hacen nada (sin onClick).
- **Gestor de imágenes de producto (PRO-03):** no existe subir/reordenar/
  portada/eliminar imágenes.
- **Variantes (PRO-04) y ofertas por cantidad (PRO-05):** no existen.
- **Publicación web del producto (PRO-06):** solo existe el switch; faltan
  switches independientes activo/web, disponibilidad y preview.
- **Categorías (CAT-01):** el módulo no está en el menú (el blueprint lo
  incluye bajo Catálogo).
- **Registrar pago global (PAY-02):** el menú "+ Nuevo > Registrar pago" solo
  navega a Pagos; no abre el modal. El modal solo se abre desde el detalle de
  pedido.
- **Detalle de pago (PAY-03):** el botón "Ver" de la lista de pagos no hace
  nada.
- **Informes (REP-01 a REP-06):** los 4 botones "Ver informe" están
  deshabilitados; no hay informes de ventas, productos, clientes ni pagos.
- **Configuración (SET-01 a SET-09):** solo existen Empresa (nombre
  comercial) y 3 switches (Backup, Servidor LAN, Sincronización web). Faltan
  Documentos/IVa/secuencias, Recordatorios, Métodos de pago, Email e
  integraciones, Sesiones y acceso, Backups, Exportaciones.

### Marketing

- **MKT-02 (Clientes para contactar)** como pestaña del centro de marketing.
- **MKT-04 (Crear/editar campaña):** "Nueva campaña" no abre nada.
- **MKT-05 (Detalle y resultados):** "Ver" de campaña no hace nada.
- **MKT-06 (Plantillas):** no existe.

### Página web

- **WEB-02 (Tasa):** "Actualizar" no abre nada; no hay historial de tasa.
- **WEB-03 (Analíticas web):** no existe pestaña.
- **WEB-04 (Publicación):** "Configurar publicación" no hace nada; no hay
  automatización ni listado de errores.
- **WEB-05 (Banners):** "Agregar banner" y "Editar" no hacen nada; no hay
  reordenar/activar/preview.

### Acceso y sesión

- **AUTH-01 (Login):** staging sí está protegido externamente por Cloudflare
  Access OTP. En ejecución local no existe login ni bloqueo: la app muestra
  "Sesión no validada" pero deja operar el prototipo.
- **AUTH-02/AUTH-03 (bloqueo y cierre de sesión):** no existen; el drawer
  "Más" no tiene "Cerrar sesión".

### Búsqueda global

- El campo "Buscar cliente, pedido, teléfono, RIF..." acepta texto pero no
  muestra resultados ni navega. La búsqueda de clientes/productos solo
  funciona dentro de los flujos de nuevo pedido/cotización.

### Otros faltantes

- Ficha de cliente: no tiene tab "Cotizaciones" (CUS-06).
- Lista de pedidos: no tiene filtro "Corte solicitado".
- Cotización: el botón "PDF" solo muestra toast "demo local"; no genera
  presupuesto.
- Dashboard móvil: los CTA "Nuevo pedido" / "Nueva cotización" existen; el
  resto del contenido queda debajo (esperado).

## 3. Problemas UX/UI detectados en la prueba

1. **Botones muertos:** hay múltiples controles visibles que no responden
   (Editar/Ver producto, Ver pago, Nueva campaña, Actualizar tasa, Agregar
   banner, Configurar publicación, Ver informe). Genera desconfianza.
2. **Tabs de productos en móvil:** "Solo interno" y "Por encargo" se parten en
   dos líneas ("Solo / interno", "Por / encargo") dentro de los tabs; se ve
   roto y desproporcionado en 393 px.
3. **Estados duplicados en cabecera móvil:** "Sesión no validada" y "Sin
   conexión" se muestran dos veces (fila de marca y fila de acciones).
4. **Menú "+ Nuevo" incompleto:** tres de cinco acciones no abren el flujo
   esperado (ver sección 2).
5. **Falta estado vacío/loading:** los paneles cargan datos mock sin skeleton;
   al no existir conexión real no se distingue "cargando" de "vacío".
6. **Configuración contiene opciones obsoletas:** "Servidor LAN" y
   "Sincronización web" contradicen la arquitectura online aprobada
   (Workers + Turso + R2).
7. **Tasa no editable desde Página web** aunque la decisión vigente la ubica
   ahí (selector de moneda global queda solo como display).

## 4. Errores de consola

- Ninguno. Solo logs de Vite (`[vite] connecting/connected`) y el aviso de
  React DevTools.

## 5. Prioridades recomendadas para el siguiente agente

El orden ejecutable está en `ROADMAP.md`, sección **Secuencia inmediata después
del QA**. Antes de abordar estos P0 debe cerrarse el gate de autenticación y el
acceso Turso exclusivo desde Worker. Ninguna prioridad visual autoriza por sí
sola aprovisionar servicios, desplegar o modificar producción.

### P0 — Flujos que debe operar el dueño

- Crear cliente rápido (CUS-02) y conectar "Nuevo cliente" del menú "+ Nuevo".
- Editor de producto completo (PRO-02 a PRO-06) y conectar tarjetas.
- Registrar pago global (PAY-02) y detalle de pago (PAY-03).
- "Actualizar" tasa (WEB-02) y "Configurar publicación" (WEB-04).

### P1 — Completar módulos existentes

- Marketing: crear/editar campaña, detalle con resultados, plantillas y tab de
  clientes para contactar (MKT-02 a MKT-06).
- Banners: crear/editar/reordenar/preview (WEB-05).
- Informes: implementar ventas, productos, clientes y pagos (REP-01 a REP-06).
- Configuración: Documentos, Recordatorios, Métodos de pago, Sesiones,
  Backups, Exportaciones (SET-02 a SET-09).

### P2 — Cierre de UX y responsive

- Búsqueda global funcional con resultados agrupados.
- Login/sesión (AUTH-01 a AUTH-03) y "Cerrar sesión" en el drawer móvil.
- Corregir tabs de productos en móvil (sin partir palabras).
- Quitar duplicado de estados en cabecera móvil.
- Eliminar opciones obsoletas de Configuración (LAN/sync local).
- Añadir estados vacío/carga/error en los paneles de datos.

## 6. Notas de decisión pendientes (TODO/DECISION)

- Confirmar si el tab "Cotizaciones" debe añadirse a la ficha de cliente.
- Confirmar el flujo final del botón "PDF" de cotización (generar presupuesto
  real o abrir WhatsApp con texto).
- Confirmar si "Nuevo producto" debe abrir editor en la misma página o modal.
