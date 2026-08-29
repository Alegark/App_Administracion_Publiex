# STG-A1 — Smoke autenticado de staging

Fecha: 2026-08-29  
Entorno: `https://publiex-admin.publiex.workers.dev` con sesión Cloudflare Access autenticada  
Tipo: lectura y navegación; sin escrituras, uploads ni cambios de configuración

## Resultado

El smoke autenticado pasó en la sesión del navegador. La interfaz mostró
`Disponible` y `Sesión activa` y cargó sin errores de consola las rutas y
secciones comprobadas:

- Pedidos, Cotizaciones, Clientes, Productos/Categorías y Pagos.
- Marketing (audiencia, campañas y plantillas).
- Informes (período, categorías y exportaciones disponibles).
- Configuración (empresa, recordatorios, métodos, documentos y secuencias).
- Página web (Resumen, Analíticas, Tasa de cambio, Publicación y Banners).
- Catálogo público `/catalog` (shell, búsqueda, moneda, carrito, categorías y
  estado vacío de productos).

Los estados vacíos son esperados porque `publiex-admin-staging-v2` no contiene
datos de negocio. La carga de `/catalog` conserva los placeholders previstos
mientras R2 no esté integrado.

## Límites

- No se crearon clientes, productos, pedidos, pagos, campañas ni banners.
- No se probaron escrituras, persistencia, subida a R2, envío de correo ni
  publicación de contenido.
- Esta evidencia valida navegación y estructura accesible; una revisión visual
  manual detallada por viewport queda para el corte responsive correspondiente.

## Siguiente corte

Preparar F4-A2/R2 staging, manteniendo separadas la base v2 de staging y la
base anterior de rollback.
