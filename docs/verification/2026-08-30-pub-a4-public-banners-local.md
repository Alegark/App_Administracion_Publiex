# Verificación local PUB-A4 — Banners públicos

**Fecha:** 2026-08-30<br>
**Entorno:** local, rama `codex/f3a-clientes-core`<br>
**Alcance:** contrato, Worker/API y consumo de banners en `/catalog`.

## Resultado

PUB-A4 queda cerrado localmente. El Worker ofrece `GET
/api/v1/catalog/banners` como ruta anónima de solo lectura. La respuesta solo
contiene los campos públicos `id`, `title`, `subtitle`, `product_slug`,
`product_name`, `link_url`, `position` e `image_url`. Los banners eliminados o
inactivos no salen; los banners vinculados requieren producto activo, visible en
la web y categoría activa. Los enlaces inseguros se rechazan y las URLs de
imagen siguen en `null` hasta integrar R2.

`/catalog` consume la ruta y muestra los banners en el carrusel. El CTA navega
al detalle del producto o abre una ruta HTTPS/relativa segura. Ante error,
respuesta vacía o un Worker anterior sin la ruta, la UI conserva el carrusel de
marca y portadas públicas existentes.

## Verificaciones ejecutadas

- `pnpm.cmd --filter @publiex/api-contract test -- src/catalog-validators.test.ts` — 60 tests aprobados.
- `pnpm.cmd --filter @publiex/api-worker exec vitest run src/catalog-repository.test.ts src/index.test.ts` — 52 tests aprobados.
- `pnpm.cmd --filter @publiex/admin-ui exec vitest run src/features/public-catalog/public-catalog-api.test.ts src/features/public-catalog/PublicCatalogApp.test.tsx` — 5 tests aprobados.
- `pnpm.cmd lint` — aprobado.
- `pnpm.cmd format:check` — aprobado.
- TypeScript de `@publiex/api-contract`, `@publiex/api-worker` y `@publiex/admin-ui` — aprobado.
- Builds de contrato, Worker (Wrangler dry-run) y admin UI — aprobados.
- `git diff --check` — aprobado.

La batería completa de 613 pruebas y sus gates generales ya estaba aprobada en
la revisión local del 2026-08-29; este corte añade las pruebas focales indicadas
arriba.

## Límites y rollback

No se crearon buckets, bindings, objetos R2, URLs firmadas, secretos,
migraciones remotas, despliegues ni cambios en la web actual. El error R2
`10042` (R2 no habilitado en la cuenta) permanece documentado y no se reintentó
como mutación.

El rollback local consiste en revertir el commit de PUB-A4, que agrupa cambios
en `packages/api-contract`, `apps/api-worker`, `apps/admin-ui` y esta
documentación; la ruta PUB-A1 y el carrusel anterior permanecen disponibles.
