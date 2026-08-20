# F3-B.3 — Smoke autenticado de Categorías y Productos en staging

**Fecha:** 2026-08-20  
**Entorno:** staging personal, `https://publiex-admin.publiex.workers.dev/`  
**Worker:** `publiex-admin` · versión `d31d82f5-3f6c-4e6e-a2a6-08485b9551a8`  
**Base:** `publiex-admin-staging` en Turso Cloud  
**Alcance:** únicamente datos ficticios de Categorías y Productos. La web
pública, Supabase, producción y R2 no se modificaron.

## Preparación

- Access OTP completado; la UI mostró `Disponible` y `Sesión activa`.
- Los endpoints privados de Categorías y Productos inicialmente devolvían
  `503` porque la base solo tenía las migraciones `0001..0006`.
- Se aplicaron, dentro de una transacción remota de staging y usando los
  secretos locales sin imprimir sus valores, las migraciones versionadas
  `0007_customer_notes`, `0008_customer_whatsapp_available`,
  `0009_categories` y `0010_products`.
- Lectura posterior de `schema_migrations` confirmó `0001..0010`.

## Flujo verificado

### Categorías

1. Crear `F3B3 Smoke 20260820`; el slug se derivó como
   `f3b3-smoke-20260820`.
2. Recargar y volver a abrir Catálogo → Categorías; el registro persistió en
   Turso.
3. Editar el nombre a `F3B3 Smoke 20260820 Editada`; el slug se conservó.
4. Desactivar la categoría; la lista mostró `Inactiva` y ofreció `Activar`.

### Productos

1. Crear `F3B3 Producto Smoke 20260820` asociado a la categoría de smoke.
2. Usar precio base `0.00`; la tarjeta mostró `Gratis` y `Por encargo`, sin
   confundir cero con precio ausente.
3. Guardar entrega de 2–5 días calendario, descripción y keywords ficticias.
4. Recargar; el producto persistió y la búsqueda `F3B3 Producto` lo encontró.
5. Editar la descripción; el editor mostró el valor actualizado y la revisión
   optimista avanzó.
6. Desactivar el producto; la tarjeta mostró `Inactivo` y mantuvo disponible
   la edición/consulta. No se eliminó ningún registro.

## Responsive y consola

- Desktop `1440×900`: navegación, lista, editor y estados de catálogo visibles.
- Móvil `393×852`: Categorías, Productos y editor de Producto accesibles sin
  overflow horizontal; `document.documentElement.scrollWidth` y
  `document.body.scrollWidth` no superaron el ancho del viewport.
- La consola del navegador no reportó errores ni warnings durante el smoke.

## Resultado y rollback

**Resultado:** F3-B.3 aprobado para Categorías y Productos en staging. Los
registros ficticios permanecen inactivos para conservar evidencia reproducible;
no se ejecutó borrado destructivo.

Para revertir el estado funcional del fixture, basta reactivar la categoría y
el producto desde sus switches. La reversión de esquema requiere restaurar el
backup de Turso staging; no se contempla como parte de este smoke.

## Fuera de alcance

- Clientes, pedidos, cotizaciones, pagos, marketing, imágenes, banners y R2.
- Producción, la web pública actual y Supabase.
- Migración masiva o datos reales.
