# Verificación de staging — Smoke autenticado de explotación y módulos

**Fecha de revisión:** 2026-09-01 (hora local; sesión revisada el 2026-09-02
UTC)
**Entorno:** `https://publiex-admin.publiex.workers.dev` con sesión Cloudflare
Access autenticada
**Commit desplegado:** `431ba718e4dacee3a87c80fc275bafe87a504e45`
**Versión Wrangler:** `be2c24d9-be05-43f0-8066-bc8fe9a05691`

## Módulos comprobados

- **Inicio:** métricas del mes, gráfico diario del 1 al 30, alertas, pedidos
  pendientes, actividad y acciones rápidas cargaron en estado vacío esperado.
  El selector USD/BsF cambió y volvió a USD sin errores.
- **Informes:** `Ventas`, `Productos`, `Clientes` y `Pagos` cargaron sus
  previews, filtros de período y controles `Exportar PDF`, `Exportar Excel` y
  `Exportar CSV`. No se descargaron archivos ni se afirmaron exports con datos;
  ese smoke requiere fixture y validación de contenido.
- **Marketing:** la vista previa de audiencia cargó con estado vacío; los
  segmentos `Todos`, `3 meses`, `6 meses`, `1 año` y `Personalizado` respondieron;
  los formularios `Nueva campaña` y `Nueva plantilla` abrieron y se cancelaron
  sin guardar ni enviar correo.
- **Página web:** `Resumen`, `Analíticas`, `Tasa de cambio`, `Publicación` y
  `Banners` cargaron. Resumen/Publicación mostraron `Sin conexión`, consistente
  con la publicación pública aún no conectada. El formulario `Nuevo banner` se
  abrió y canceló sin crear datos.
- **Pagos:** el listado y sus filtros cargaron en estado vacío. `Registrar pago`
  dirigió al flujo de Pedidos porque no había órdenes disponibles; no se creó
  ningún pago.
- **Configuración:** Empresa, Recordatorios, Métodos de pago, Cuentas y
  referencias, Exportes, Acceso y sesión, Documentos, Secuencias y Preferencias
  cargaron con sus valores actuales. No se guardaron cambios ni se probó el
  cierre de sesión para conservar la sesión autenticada del smoke.

## Responsive y consola

Con viewport explícito de 393×852, Inicio, Informes, Marketing, Página web y
Configuración mantuvieron sus controles principales con
`scrollWidth === clientWidth` (sin overflow). La consola del navegador terminó
sin errores ni advertencias.

## Límites

Este corte es de lectura y navegación. No se crearon campañas, plantillas,
banners, tasas, pagos, pedidos ni exports. Quedan separados los smokes de
escritura con fixtures, la configuración de Workers Logs, proveedor real de
correo, publicación/analítica pública y la validación de contenido de CSV/XLSX/PDF.
