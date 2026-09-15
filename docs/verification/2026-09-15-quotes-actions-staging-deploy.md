# Cotizaciones — registro de despliegue en staging — 2026-09-15

## Publicación

- Entorno: staging de la cuenta `f999898998ad98b3625d53cf11a91d0d`.
- Worker: `publiex-admin` en
  `https://publiex-admin.publiex.workers.dev`.
- Código fuente: `main` en el SHA exacto
  `320f9e484010329215515901b48918a61741b6d4`, que incluye el PR #80 de
  acciones de cotizaciones.
- Versión final del Worker: `d4d1fa4b-3cb6-4045-8e43-20cbe97b4049`.
- Registro de despliegue de Wrangler:
  `2a1aab06-7c96-4ef6-be99-5fcef065159c`.
- Comando: `wrangler deploy --config wrangler.jsonc --keep-vars`.
- Se conservaron las variables existentes, el binding R2
  `publiex-admin-staging-private` y el cron `*/5 * * * *`.

La primera versión de esta promoción (`3e9994e5-1081-46c6-82b2-b7e57d40eb01`)
se sustituyó después de detectar que el `dist` local había sido generado antes
del último cambio del editor. Se reconstruyó el frontend desde el SHA indicado,
se ejecutó otro dry-run y se promovió la versión final registrada arriba.

## Verificación

- `pnpm --filter @publiex/admin-ui build`: correcto.
- Wrangler dry-run: 35 assets leídos, mismos bindings de staging y sin escritura
  remota.
- `GET /api/v1/health`: HTTP `200`, `service: publiex-admin`, `status: ok` y
  `Cache-Control: no-store`.
- En una sesión autenticada nueva del navegador, el listado de Cotizaciones
  muestra `Origen: Web` sin la insignia `Web · Pendiente de revisión`.
- El menú de una cotización ofrece únicamente `Ver`, `Editar` y `Cerrar`.
- El detalle conserva `Pendiente de revisión`.
- La pantalla `Editar cotización` muestra `Cambiar número` junto a sus acciones;
  el listado no lo ofrece.

## Alcance y rollback

La publicación fue únicamente a staging. No se tocaron producción, DNS, Turso,
migraciones remotas, secretos ni R2 fuera del binding ya existente. El SHA
integrado ya contenía el código de contactos, pero este despliegue no aplicó la
migración `0044_google_contacts` ni activó credenciales OAuth; este registro no
es un smoke de ese corte.

El rollback del Worker consiste en volver a promover la versión staging anterior
compatible (`815a9f98-4175-4728-a5de-5a6c7b070e27`), sin borrar datos ni artefactos.
