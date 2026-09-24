# Staging — despliegue de cortes de hardening y correcciones — 2026-09-24

## Publicación

- Entorno: staging de la cuenta `f999898998ad98b3625d53cf11a91d0d`
  (`Dagarcia2@urbe.edu.ve's Account`).
- Worker: `publiex-admin` en
  `https://publiex-admin.publiex.workers.dev`.
- Código fuente: `main` en el SHA exacto
  `83d7c8e5c2511170d0813f1ec1cbada5d490fcbf`, que incluye los PR #84, #85, #86,
  #87 y #88.
- Versión anterior (rollback): `d4d1fa4b-3cb6-4045-8e43-20cbe97b4049`
  (despliegue del 2026-09-15, quotes actions).
- Versión nueva del Worker: `228c65cf-bb52-4891-8a73-3ad97d2bb693`.
- Registro de despliegue de Wrangler: creado
  `2026-09-24T11:36:25.825Z`.
- Comando: `wrangler deploy --config wrangler.jsonc --keep-vars`.
- Se conservaron las variables existentes, el binding R2
  `publiex-admin-staging-private` y el cron `*/5 * * * *`.

## Migraciones remotas

- Lectura solo lectura de `schema_migrations` en
  `publiex-admin-staging-v2`: versiones `0001`–`0043` aplicadas; **no** hay
  `0044_google_contacts`.
- El SHA desplegado conserva el archivo `0044_google_contacts.sql` en el repo,
  pero este despliegue **no** aplicó migraciones remotas ni creó recursos.
- El cron de Google Contacts permanece gateado por
  `GOOGLE_CONTACTS_SYNC_ENABLED`; sin flag y sin `0044` no toca tablas
  inexistentes (mismo patrón que el despliegue del 2026-09-15).
- No hay migraciones en el SHA posteriores a `0044`.

## Verificación (solo lectura)

- `pnpm --filter @publiex/admin-ui build`: correcto (dist alineado al SHA).
- Wrangler dry-run: 39 assets leídos, bindings de staging intactos, sin
  escritura remota previa al deploy.
- `GET /api/v1/health`: HTTP `200`, `service: publiex-admin`, `status: ok`,
  `Cache-Control: no-store`.
- Shell estático `GET /`: HTTP `200`, HTML del administrativo con asset
  `index-f2YMLxpB.js` del build del SHA.
- Rutas protegidas sin sesión: `GET /api/v1/quotes`, `/api/v1/customers`,
  `/api/v1/orders`, `/api/v1/dashboard` → HTTP `401`.
- Auth: `GET /auth/login` → HTTP `302` a Auth0
  (`dev-bvlki5dejei2jvht.us.auth0.com/authorize`, PKCE S256).
- Públicos allowlisted: `GET /api/v1/catalog/exchange-rate`,
  `/api/v1/catalog/products`, `/api/v1/catalog/categories`,
  `/api/v1/catalog/banners` → HTTP `200`.
- `wrangler tail` breve durante el smoke: respuestas `200`/`401` esperadas;
  sin errores de aplicación nuevos en el muestreo.

## Compatibilidad analytics (CatalogoPubliex)

Revisión de solo lectura sobre `Alegark/CatalogoPubliex` en la baseline
`agent/publish-catalog-updates` (`gh api`, sin clonar):

- `artifacts/catalogo/src/lib/analytics.ts` deja `trackCommerceEvent` como
  no-op (`return false`); el POST comercial público **no se envía** en el
  corte publicado de la web.
- Los call sites de `ProductCard` / `ProductDetail` pasan
  `sizeName: selectedVariant.name` / `selectedSize.name` (nombre exacto de la
  variante del catálogo).
- El tipo del cliente usa el campo camelCase `sizeName`, no `variant_name`.
  Una versión histórica sí hacía `POST /api/analytics/events` con el cuerpo
  camelCase hacia la API legacy; la baseline vigente no publica ese camino.
- Conclusión: hoy no hay impacto operativo en staging por el endurecimiento
  de `variant_name` en el Worker. Si se reactivara el cliente contra el
  contrato admin, haría falta mapear `sizeName` → `variant_name`; el **valor**
  ya proviene del nombre exacto de variante.

## Alcance y rollback

La publicación fue únicamente a staging. No se tocaron producción, DNS, Turso
(escritura), migraciones remotas, secretos, R2 fuera del binding ya existente,
Supabase ni la web pública.

Rollback del Worker (si hiciera falta):

```text
pnpm exec wrangler rollback d4d1fa4b-3cb6-4045-8e43-20cbe97b4049 --config wrangler.jsonc
```

No se ejecutó rollback: el smoke de solo lectura pasó.

## Segunda publicación (PR #48 — gate Auth0)

Tras integrar en `main` el PR #48 (`gh pr merge 48 --merge --delete-branch`).

### Publicación

- Entorno: staging de la cuenta `f999898998ad98b3625d53cf11a91d0d`
  (`Dagarcia2@urbe.edu.ve's Account`); `wrangler whoami` confirmó esa cuenta.
- Worker: `publiex-admin` en
  `https://publiex-admin.publiex.workers.dev`.
- Código fuente: `main` en el SHA exacto
  `6ce1b87c7488983f404fdaf90858dca85579fdcc` (merge del PR #48 sobre el
  bundle #84–#88).
- Versión anterior (rollback): `228c65cf-bb52-4891-8a73-3ad97d2bb693`
  (SHA `83d7c8e5c2511170d0813f1ec1cbada5d490fcbf`, primera publicación de
  este registro).
- Versión nueva del Worker: `7d63ddc4-578d-4229-a4c5-d75adb771daa`.
- Comando: `pnpm exec wrangler deploy --config wrangler.jsonc --keep-vars`
  desde `apps/api-worker`, tras `pnpm --filter @publiex/admin-ui build`.
- Se conservaron variables, binding R2 `publiex-admin-staging-private` y cron
  `*/5 * * * *`. Sin migraciones remotas, secretos ni vars nuevas.

### Verificación (solo lectura)

- `GET /api/v1/health`: HTTP `200`.
- `GET /`: HTTP `200` (HTML del shell administrativo).
- `GET /api/v1/quotes` sin sesión: HTTP `401`.
- `GET /api/v1/catalog/exchange-rate`: HTTP `200`.
- `GET /healthz`: HTTP `404` (Static Assets enruta la ruta al Worker vía
  `run_worker_first`; el Worker no define `/healthz` → `Not Found`). No se
  trata como fallo del administrativo mientras `/api/v1/health` responda `200`.

### Rollback

No se ejecutó rollback. Si hiciera falta volver a la versión previa a este
despliegue:

```text
pnpm exec wrangler rollback 228c65cf-bb52-4891-8a73-3ad97d2bb693 --config wrangler.jsonc
```
