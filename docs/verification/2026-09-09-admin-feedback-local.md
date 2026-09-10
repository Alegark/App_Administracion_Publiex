# Verificación local — feedback integral del administrativo

**Fecha:** 2026-09-09

**Corte:** `codex/admin-feedback-polish`

**Alcance:** implementación local de los 14 comentarios de revisión del
administrativo. No se desplegó staging o producción ni se escribieron Turso,
R2, Cloudflare, Auth0, Supabase o secretos remotos.

## Cambios verificados

- Cotizaciones ya no muestran listas completas: clientes y productos se
  consultan como sugerencias después de escribir, y las variantes se eligen
  en un selector compacto.
- Productos usan palabras clave como chips reutilizables con sugerencias
  server-side; el editor acepta imágenes antes de guardar y las asocia después
  de crear el producto, conservando pendientes si una carga falla.
- Marketing distribuye los filtros y acciones sin huecos; los tabs comunes
  ocultan la barra de desplazamiento innecesaria sin quitar el desplazamiento
  táctil cuando el contenido realmente desborda.
- Página web mantiene la tasa manual, muestra publicación como estado
  informativo mientras el proceso automático no está conectado, permite elegir
  un producto como destino del banner y elimina el control redundante de
  retirar solo su media.
- Analíticas registran vistas de producto, agregados al carrito e intención de
  contacto por WhatsApp sin PII; el panel muestra vistas, agregados,
  WhatsApp, productos y fuentes. La migración `0034_analytics_product_views.sql`
  es solo local y requiere aprobación separada para aplicarse remotamente.
- Informes filtran por métodos de pago con etiquetas amigables, incluyen el
  filtro en CSV/PDF y conservan métodos inactivos para consultar históricos.
  Configuración permite crear, renombrar, ordenar y activar/desactivar métodos
  sin editar cuentas ni credenciales; cada alta recibe un código interno seguro
  generado por el cliente.
- El exporte PDF sigue siendo un Blob A4 paginado en memoria y no usa
  impresión del navegador, red ni persistencia de documentos.

## Verificación automatizada

- `pnpm check` pasó completo mediante el wrapper local de pnpm: estructura,
  ESLint, Prettier, TypeScript, **816 tests**, inventario, builds, Wrangler
  dry-run y escaneo del bundle.
- Los 816 tests se distribuyeron en 75 de `api-contract`, 10 de `domain`, 22
  de `ui`, 381 de `admin-ui` y 328 del Worker; el inventario pasó sus 8 casos.
- `git diff --check` no reportó espacios problemáticos. El build produjo los
  assets locales y el dry-run solo inspeccionó esos assets.

## Revisión visual local

Se montaron temporalmente los componentes reales con datos sintéticos en un
viewport de **687×552 px** y se retiró la fixture al terminar. Se comprobó que:

- Productos conserva tarjetas utilizables y tabs sin barras visibles.
- Cotizaciones empieza vacía, muestra sugerencias al teclear y deja una sola
  caja de selección para tipo/tamaño.
- El editor de Productos ofrece selección múltiple de imágenes y chips de
  palabras clave antes de guardar.
- Configuración apila correctamente las filas de métodos y muestra solo
  `Activo`/`Inactivo` junto al switch.
- Informes al seleccionar `Pagos` muestran métodos amigables y el filtro antes
  de `Exportar PDF`.
- Página web muestra las métricas comerciales, el selector de producto del
  banner y el estado explicativo de publicación.
- Marketing mantiene filtros y acciones alineados y preparados para envolver
  en anchos estrechos.

## Rollback

El corte es local y reversible con `git revert` del commit correspondiente. No
requiere cambios ni restauración de servicios externos.
