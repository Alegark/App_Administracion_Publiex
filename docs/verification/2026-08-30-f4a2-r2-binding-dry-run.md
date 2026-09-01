# F4-A2 — Binding R2 de staging: configuración y dry-run

Fecha: 2026-08-30  
Alcance: configuración local del Worker administrativo. No se desplegó el
Worker ni se escribieron objetos en R2.

## Cambio aprobado

`apps/api-worker/wrangler.jsonc` declara el bucket privado existente
`publiex-admin-staging-private` mediante el binding `MEDIA_BUCKET` y establece
`MEDIA_BUCKET_SCOPE=staging-private`. Wrangler regeneró
`apps/api-worker/worker-configuration.d.ts` con `MEDIA_BUCKET: R2Bucket`.

## Verificación local

- `pnpm.cmd check` pasó completo: estructura, lint, formato, TypeScript, tests,
  build, dry-run de Wrangler y escaneo de bundle.
- El dry-run de Wrangler mostró los bindings esperados:

```text
env.MEDIA_BUCKET (publiex-admin-staging-private) R2 Bucket
env.ASSETS Assets
env.MEDIA_BUCKET_SCOPE ("staging-private") Environment Variable
```

## Estado posterior

El Worker de staging se publicó después con aprobación separada y la respuesta
autenticada de `/api/v1/health` fue `200`. También pasó un roundtrip directo de
R2 con una imagen sintética (put/get/hash/delete); el objeto temporal y su
archivo local se eliminaron. Ese resultado no sustituye el smoke de carga
multipart mediada por el Worker: el selector de archivos del navegador
integrado no pudo completar esa interacción, por lo que la escritura de
`media_objects`/`product_media` en Turso, la compensación y la idempotencia
operativa siguen pendientes. Ver
`docs/verification/2026-08-30-f4a2-r2-live-smoke.md`.
