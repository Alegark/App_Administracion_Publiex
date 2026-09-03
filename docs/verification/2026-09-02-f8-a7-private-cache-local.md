# F8-A7 — Política de caché segura para lecturas privadas

Fecha: 2026-09-02
Entorno: local, SQLite efímera y fixtures, sin escrituras remotas

## Objetivo

Evitar que las respuestas autenticadas del Worker administrativo queden
almacenadas por intermediarios compartidos, sin quitar la caché privada útil de
los binarios históricos de imágenes y PDF.

## Cobertura

- La matriz de JSON privados cubre éxito `200`, identidad ausente `401`, query
  inválida `400` y servicio no disponible `503`. Todas conservan
  `Cache-Control: no-store`, `CDN-Cache-Control: no-store`, tipo JSON y las
  cabeceras de seguridad; no contienen `public` ni `s-maxage`.
- Las lecturas autenticadas de imágenes de producto y banner, y de PDF histórico,
  conservan `Cache-Control: private, max-age=300` para el navegador y declaran
  `CDN-Cache-Control: no-store`, sin directivas de caché compartida.
- Las respuestas `204` de archivo mantienen `Cache-Control: no-store` y ahora
  también `CDN-Cache-Control: no-store`.
- El cambio se limita a la política transversal de cabeceras. No se cambiaron
  contratos de datos, TTL de rutas públicas, migraciones, secretos, R2 ni
  despliegues.

## Cambios

- `JSON_HEADERS` añade `CDN-Cache-Control: no-store` para que los errores y
  éxitos serializados compartan la misma protección de borde.
- Las respuestas binarias privadas de media/PDF declaran explícitamente que el
  navegador puede reutilizarlas durante cinco minutos, pero el CDN no debe
  almacenarlas.
- Las respuestas vacías `204` de archivado aplican la misma directiva de borde.

## Verificación

La prueba focal pasó:

```text
pnpm exec vitest run apps/api-worker/src/index.test.ts -t F8-A7
1 prueba aprobada
```

La verificación completa `pnpm check` pasó con 763 pruebas del workspace y 1 del
manifest (764 comprobaciones), estructura, lint, formato, TypeScript, builds,
Wrangler dry-run y escaneo del bundle. El dry-run solo mostró el aviso conocido
de `EROFS` al intentar escribir el log local; no hizo escrituras remotas.

## Alcance y rollback

No se tocaron CatalogoPubliex, Vercel, producción, staging, Gmail, R2 ni
secretos. El rollback es revertir el commit del corte; no hay migraciones ni
datos externos que restaurar.
