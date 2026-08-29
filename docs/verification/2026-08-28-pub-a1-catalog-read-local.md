# Verificación local — PUB-A1 catálogo público de solo lectura

Fecha: 2026-08-28  
Entorno: rama de integración local; Worker ejecutado con SQLite en memoria para
las pruebas. La web pública actual y staging no fueron modificados.

## Resultado

El corte prepara la primera superficie de lectura del catálogo público sin
conectar todavía la aplicación pública. `@publiex/api-contract` define
respuestas estrictas y límites para:

- `GET /api/v1/catalog/categories` — categorías activas.
- `GET /api/v1/catalog/products` — productos activos y visibles en web, con
  búsqueda opcional por texto/categoría y paginación limitada.
- `GET /api/v1/catalog/products/:slug` — detalle del producto publicado,
  variantes activas, ofertas activas y metadatos de medios listos.
- `GET /api/v1/catalog/exchange-rate` — tasa vigente en unidades menores de
  VES/BsF por USD.

El Worker es el único que consulta Turso y aplica la allowlist. Las rutas son
públicas porque no usan Cloudflare Access, pero no exponen revisiones, claves
R2, keywords, campos de auditoría, datos administrativos ni credenciales. Los
productos se filtran por `is_active`, `is_web_visible` y categoría activa; las
relaciones se filtran por su estado activo. Las URLs de imágenes permanecen en
`null` hasta que exista una política de entrega R2 controlada.

## Comprobaciones

- Contrato focal: 2/2 tests.
- Worker focal (repositorio y rutas): 50/50 tests.
- Pipeline `pnpm.cmd check`: verde; suites completas: 60 contratos, 10 dominio,
  17 UI, 280 Admin UI y 226 Worker (593 tests).
- `verify:structure`, lint, formato, typecheck, builds Vite/Wrangler dry-run y
  escaneo del bundle aprobados.
- Lint conserva únicamente el warning preexistente de Fast Refresh en
  `apps/admin-ui/src/features/customers/CustomerDetailPage.tsx`.
- Las pruebas verifican 400 para parámetros no permitidos o inválidos, 404 para
  un slug inexistente y 503 cuando no hay executor Turso. No se hizo smoke de
  navegador porque este corte no cambia ninguna UI ni la web pública.

## Fuera de alcance y siguiente paso

No se integra la web pública, carrito, banners visibles, imágenes binarias,
URLs firmadas, binding/bucket R2, staging, producción ni migración de datos.
El siguiente corte de infraestructura deberá conectar R2 con recursos
separados, devolver URLs controladas y verificar un lote pequeño antes de
habilitar medios reales. La UI pública se implementará después contra este
contrato y seguirá conviviendo con la web actual hasta un cutover aprobado.

## Rollback

El corte es aditivo y local. Para revertirlo se retiran las rutas, repositorio y
contratos de catálogo público en una reversión de código; no se eliminan tablas,
datos ni recursos remotos. Como no hubo despliegue, staging y producción
permanecen sin cambios.
