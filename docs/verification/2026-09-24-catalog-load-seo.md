# Catálogo público — carga y cabecera SEO — 2026-09-24

## Código

- Pull request: [#92](https://github.com/Alegark/App_Administracion_Publiex/pull/92),
  integrado en `main` sin squash.
- SHA del código desplegado:
  `317ad048c3ddf9ce5061b71938e7335fa41d0a64`.
- Esta nota es posterior a ese SHA. No cambia el Worker ni los assets.

`/catalog` entra por `catalog-main.tsx`. El panel administrativo queda en
`admin-main.tsx`. El entry compartido solo elige la ruta.

En esa entrada las fuentes son Plus Jakarta Sans latino 400, 600 y 800. El CSS
del catálogo ya no pide peso 900. El logo y el banner principal declaran tamaño
y `fetchpriority="high"`. El resto de las imágenes usa `loading="lazy"` y
`decoding="async"`. Las tarjetas usan `content-visibility: auto`.

La cabecera del documento la escribe el módulo del catálogo: título,
descripción, canónico, Open Graph y JSON-LD (`ItemList` en el listado,
`Product` en la ficha). El listado tiene un `<h1>` estable. Un clic con Ctrl,
Cmd o botón central no intercepta el enlace del producto.

`index.html` del administrativo conserva el título «Publiex Administrativo».
No hay prerender, sitemap ni cambio de `Cache-Control` en la API. Producción
no se tocó.

## Verificación local

- `vitest` en `src/features/public-catalog`: 4 archivos, 13 tests.
- `vite build` de `apps/admin-ui`: el entry `index-AIrb5s1t.js` importa
  `catalog-main` o `admin-main` según la ruta. `admin-main` pesa 490 KB;
  `catalog-main` más `PublicCatalogApp` quedan aparte.
- Preview `http://127.0.0.1:4174/catalog`: título «Catálogo de acrílico |
  Publiex Maracaibo», descripción, canónico `/catalog`, Open Graph e
  `ItemList`. Recursos: `index-AIrb5s1t.js`, `catalog-main`, `PublicCatalogApp`
  y fuentes latinas 400 y 800. No se pidió `admin-main`, vietnamita ni latino
  extendido. La lista de productos falló en ese preview porque no había Worker
  detrás; la cabecera sí se aplicó.

## Publicación en staging

- Entorno: cuenta `f999898998ad98b3625d53cf11a91d0d`
  (`Dagarcia2@urbe.edu.ve's Account`).
- Worker: `publiex-admin` en
  `https://publiex-admin.publiex.workers.dev`.
- Comando, desde `apps/api-worker`:
  `wrangler deploy --config wrangler.jsonc --keep-vars`.
- Assets leídos: 44. Subidos en este despliegue: 12. El resto ya estaba.
- Versión nueva: `3c9dad88-0799-4d53-983b-56cd30c2fc6c`.
- Rollback: versión `7d63ddc4-578d-4229-a4c5-d75adb771daa`, SHA
  `6ce1b87c7488983f404fdaf90858dca85579fdcc`.
- Se conservaron el binding R2 `publiex-admin-staging-private`,
  `MEDIA_BUCKET_SCOPE=staging-private` y el cron `*/5 * * * *`.
- Sin migraciones remotas, secretos nuevos ni cambios de producción.

## Smoke de staging

- `GET /catalog` → HTTP 200 y el shell referencia `index-AIrb5s1t.js`.
- `GET /api/v1/health` → HTTP 200, `service: publiex-admin`, `status: ok`.

## Rollback

Revertir el commit `317ad04` y volver a desplegar ese árbol restaura el entry
único. Para el Worker ya publicado, la versión de rollback indicada arriba
recupera el staging anterior sin migraciones que deshacer.
