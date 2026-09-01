# Preflight R2 — cuenta de staging

Fecha: 2026-08-30  
Alcance inicial: consultas read-only del estado de R2. La sección de estado
posterior registra el despliegue y el smoke aprobado que se ejecutaron después.

## Resultado

La primera consulta, antes de que el dueño habilitara R2, devolvió el error
Cloudflare `10042` al ejecutar:

```text
apps/api-worker/node_modules/.bin/wrangler.cmd r2 bucket list
```

Después de habilitar R2 desde el Dashboard, se repitió la consulta y Wrangler
respondió correctamente con el bucket existente:

```text
name:           publiex-admin-staging-private
creation_date:  2026-08-20T21:35:03.056Z
```

La cuenta ya no está bloqueada por R2. El binding `MEDIA_BUCKET` y el alcance
`staging-private` quedaron declarados y validados en el dry-run local.

## Estado posterior del corte

Con aprobación operativa se publicó el Worker y se ejecutó el roundtrip directo
de una imagen sintética en R2: put/get/hash/delete con bytes y SHA-256 iguales.
La carga multipart mediada por el Worker y sus metadatos Turso siguen pendientes
porque el selector de archivos del navegador integrado no pudo completar la
interacción. El detalle y la limpieza están en
`docs/verification/2026-08-30-f4a2-r2-live-smoke.md`.

## Límites y siguiente acción

Las consultas iniciales no leyeron datos de negocio ni objetos y no expusieron
secretos. El smoke posterior usó solo un objeto sintético identificado y lo
eliminó después; no se modificaron objetos existentes ni producción.
La configuración y el dry-run están documentados en
`docs/verification/2026-08-30-f4a2-r2-binding-dry-run.md`.
