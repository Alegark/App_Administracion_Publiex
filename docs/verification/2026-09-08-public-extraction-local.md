# DEP-A3 / PUB-A5 — extracción pública integrada y smoke local

Fecha: 2026-09-08 (UTC)

## Alcance

La workspace pública quedó extraída del legado y publicada en la rama baseline
`agent/publish-catalog-updates` de `Alegark/CatalogoPubliex`. El merge del PR
`#7` produjo el SHA `1d9d4379961ece828d1906fff7641aaa0525cca5` e integra los
cuatro commits de adaptación del storefront, Worker público y limpieza del
repositorio. Los PR intermedios y sus ramas ya integradas se cerraron/eliminaron;
la rama `main` histórica y Supabase/Vercel se conservan como rollback.

La workspace pública contiene únicamente `@publiex/public-web` y
`@publiex/public-worker`, conserva `artifacts/catalogo`, assets del storefront
y el Worker de lecturas públicas. No contiene UI administrativa, API privada,
migraciones, datos de negocio, runtime de Replit ni servidor Vercel.

## Verificación local del SHA integrado

Ejecutado desde la raíz de `CatalogoPubliex`:

```text
pnpm run check:boundary   PASS (30 módulos de entrada)
pnpm run typecheck        PASS
pnpm run test             PASS (15 storefront + 4 Worker)
pnpm run build            PASS
wrangler deploy --dry-run PASS (23 assets; ASSETS, APP_ORIGIN, PUBLIC_MEDIA_MODE)
```

El build conserva únicamente los avisos conocidos de sourcemap de Tooltip y
del chunk principal mayor de 500 kB; no son fallos de compilación.

## Smoke HTTP y UI de staging existente

El Worker `publiex-web-staging` respondió en el deployment que ya estaba activo
antes de este corte (versión `287dce32-4f4a-4399-ae6c-4809d551b9ad`, origen
`Secret Change`). Por tanto, estas comprobaciones no se presentan como prueba
de que el nuevo SHA ya esté promovido:

| Método | Ruta | Estado | Resultado |
|---|---|---:|---|
| GET | `/api/v1/catalog/categories` | 200 | lista vacía sanitizada |
| GET | `/api/v1/catalog/products` | 200 | `products=[]`, `total=0` |
| GET | `/api/v1/catalog/products/no-existe` | 404 | producto inexistente |
| GET | `/api/v1/catalog/exchange-rate` | 200 | `rate=null` explícito |
| GET | `/api/v1/catalog/banners` | 200 | lista vacía sanitizada |
| GET | `/api/v1/private` | 404 | no hay ruta privada pública |
| POST | `/api/v1/catalog/categories` | 405 | mutación rechazada |

El shell devolvió `200`, `Cache-Control: no-store`, `X-Content-Type-Options:
nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` y CSP restrictiva.
La revisión visual comprobó promociones, búsqueda, selector USD/Bs, estado
vacío, cookies y carrito vacío. En `393×852`, el documento midió `378px` de
ancho y `scrollWidth=378px`, sin overflow horizontal ni errores/avisos de
consola; el smoke no escribió datos de negocio.

## Gate pendiente y límites

La promoción del SHA integrado con `wrangler deploy` queda pendiente de una
autorización explícita de despliegue. La validación de permisos no permite
inferirla de un merge Git. Este corte no cambia Vercel, DNS, Access, Turso, R2,
secretos ni producción, y no inicia la migración de imágenes ni el cutover.

## Rollback

Mientras el nuevo SHA no se promueva, el rollback operativo es mantener la
versión activa `287dce32-4f4a-4399-ae6c-4809d551b9ad`, la web actual en Vercel/
Supabase y `/catalog` administrativo. Tras una promoción, se conserva esa
versión como rollback inmediato de Wrangler.
