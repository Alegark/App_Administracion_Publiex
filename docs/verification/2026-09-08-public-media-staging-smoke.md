# DEP-A4 — Smoke de media pública en staging

**Fecha:** 2026-09-08 (UTC)  
**Baseline pública:** `agent/publish-catalog-updates`  
**PR:** `Alegark/CatalogoPubliex#8`  
**SHA integrado y desplegado:** `8cf75cec46896ef5a5b64dd2800b8f20f6f886e9`  
**Worker:** `publiex-web-staging`  
**Versión Wrangler:** `224fdd93-055b-49ae-8273-6b010a5d47e8`  
**Rollback conservado:** `287dce32-4f4a-4399-ae6c-4809d551b9ad`

## Alcance

Este corte añade el proxy público de lectura para productos y banners sobre un
bucket R2 privado compartido. No cambia Vercel, DNS, producción, Supabase,
Turso, Access ni datos de negocio. La base de staging permanece sanitizada y
no tiene productos o banners públicos, por lo que no se ejecutó una migración
de inventario.

## Configuración verificada

`wrangler r2 bucket info publiex-admin-staging-private` confirmó el bucket
privado en `ENAM`, con `object_count=5` y `bucket_size=730 kB`. El dry-run del
Worker reconoció:

- `env.MEDIA_BUCKET` → `publiex-admin-staging-private`;
- `env.ASSETS` → 23 archivos, 82.95 KiB / 18.42 KiB gzip;
- `PUBLIC_MEDIA_MODE=r2` y `PUBLIC_MEDIA_SCOPE=staging-private`.

## Pipeline local

Desde `Alegark/CatalogoPubliex` pasó `pnpm run check`:

- boundary: 30 módulos públicos, sin entradas administrativas;
- typecheck de storefront y Worker;
- 15 pruebas del storefront y 6 del Worker;
- build Vite y dry-run Wrangler.

El build conserva únicamente los avisos conocidos de sourcemap de Tooltip y
del chunk principal mayor de 500 kB; no son fallos.

## Smoke HTTP contra la versión exacta

| Solicitud | Resultado | Evidencia |
|---|---:|---|
| `GET /` | `200` | shell público, CSP, `nosniff`, sin Access |
| `GET /api/v1/catalog/categories` | `200` | `categories=[]`, respuesta allowlisted |
| `GET /api/v1/catalog/products` | `200` | `products=[]`, paginación válida |
| `GET /api/v1/catalog/banners` | `200` | `banners=[]` |
| `GET /api/v1/catalog/exchange-rate` | `200` | `rate=null` |
| `GET /api/v1/catalog/media/products/no-existe/no-existe` | `404` | no enumera ni expone R2 |
| `POST /api/v1/catalog/media/products/no-existe/no-existe` | `405` | solo lectura |
| `GET .../media/...?...` | `400` | parámetros no allowlisted |
| `GET /api/v1/private` | `404` | no contiene API administrativa |

Las pruebas focales del Worker cubren además un producto y un banner
sintéticos: vínculo Turso, lectura R2, MIME allowlisted, `ETag`, respuesta
`304`, `404` y `503` sin binding. El smoke remoto no puede demostrar un `200`
de imagen real mientras la base sanitizada no tenga una relación pública
`product_media`/`banners`; eso queda para el lote de datos de DEP-A4.

La revisión responsive de escritorio y `393×852` del storefront pertenece al
corte de extracción y sigue siendo aplicable: este corte no modifica
componentes, estilos ni assets, solo el contrato/API del Worker y su binding.

## Rollback y siguiente gate

El rollback operativo es volver a `287dce32-4f4a-4399-ae6c-4809d551b9ad`; la
web actual en Vercel/Supabase permanece intacta. El siguiente gate es ejecutar
un lote sintético o pequeño autorizado con manifest, conteos, bytes y
SHA-256; después se podrá evaluar la migración masiva y el cutover de dominio.
