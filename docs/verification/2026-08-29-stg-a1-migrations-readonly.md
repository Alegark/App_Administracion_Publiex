# STG-A1 — Revalidación de migraciones en staging v2

Fecha: 2026-08-29
Entorno: Turso `publiex-admin-staging-v2`
Tipo: consulta remota de solo lectura; sin cambios de código, Worker, R2,
Supabase ni producción.

## Resultado

La consulta de `schema_migrations` devolvió las versiones `0001` a `0026`,
cada una con checksum registrado y fecha de aplicación del 2026-08-29. La
revalidación de tablas confirmó que el esquema de staging v2 ya contiene las
entidades de catálogo, clientes, pedidos, pagos, marketing, configuración,
banners, medios y auditoría previstas por el lote actual.

La consulta de conteos devolvió cero filas de negocio en las tablas revisadas:

| Tabla | Filas |
| --- | ---: |
| `categories` | 0 |
| `products` | 0 |
| `banners` | 0 |
| `media_objects` | 0 |
| `product_media` | 0 |
| `customers` | 0 |
| `orders` | 0 |
| `payments` | 0 |

No se leyeron datos personales ni objetos binarios. Los nombres de tablas y
versiones se usaron únicamente para validar el gate de migración.

## Preflight R2 (solo lectura)

El 2026-08-29 a las 23:24 (-04:00) se ejecutó `wrangler r2 bucket list` con
la cuenta de staging. Cloudflare respondió con el error `10042` y solicitó
habilitar R2 desde el Dashboard. No se creó ni modificó ningún bucket, binding,
secreto u objeto. F4-A2 continúa bloqueado hasta que R2 esté habilitado en la
cuenta.

## Qué queda pendiente

- Smoke autenticado del Worker y del panel en escritorio y móvil contra esta
  base vacía.
- Confirmar que el Worker publicado apunta a la base v2 y no a la base anterior.
- Aprovisionar y probar R2 staging en un corte independiente (F4-A2), con lote
  pequeño, checksum y rollback.
- No se deben cargar datos reales ni hacer cutover mientras no exista un smoke
  aprobado y un plan de rollback comprobado.

## Rollback

La base `publiex-admin-staging` anterior se conserva como rollback. Esta
revalidación no alteró ninguna base ni ejecutó migraciones adicionales.
