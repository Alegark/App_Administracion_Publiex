# Verificación F4-A2a — preparación local de carga mediada de imágenes

Fecha: 2026-08-28  
Entorno: árbol local de integración; sin cambios en staging, producción, R2 ni
la web pública

## Alcance verificado

- El Worker acepta una carga `multipart/form-data` autenticada en
  `POST /api/v1/products/:id/media` cuando se inyecta un `MediaObjectStore` de
  prueba. El navegador no conoce credenciales ni accede directamente a R2.
- La política rechaza archivos vacíos o mayores de 5 MiB, MIME no permitido,
  contenido cuyo encabezado no coincide con el MIME declarado, nombres con
  traversal/control characters y dimensiones que no se puedan leer.
- Se reconocen PNG, GIF, JPEG, WebP y AVIF; se persisten bytes, dimensiones,
  MIME, nombre original y SHA-256. La clave se genera en el servidor bajo
  `products/{product_id}/{media_id}/{filename}`.
- El objeto se escribe antes que la metadata de Turso. Si la persistencia
  falla, se intenta borrar el objeto; un fallo de esa compensación se expone
  como error explícito para revisión operativa.
- La operación usa `Idempotency-Key` UUID: una repetición devuelve la lista
  vigente sin volver a escribir el objeto. La prueba usa SQLite en memoria y un
  store falso, no un bucket real.
- El entorno sin store configurado responde `503`; un POST que no sea multipart
  conserva `405`. La interfaz de Productos sigue mostrando que la selección de
  archivos se habilitará al conectar R2.

## Archivos principales

- `apps/api-worker/src/media-upload.ts`
- `apps/api-worker/src/media-upload.test.ts`
- `apps/api-worker/src/index.ts`
- `apps/api-worker/src/index.test.ts`
- `apps/api-worker/src/product-media-repository.ts`

## Verificación automática

Pruebas focales:

```text
pnpm.cmd --filter @publiex/api-worker test -- --run src/media-upload.test.ts
pnpm.cmd --filter @publiex/api-worker test -- --run src/index.test.ts
```

Resultado focal: 27 archivos y 213 pruebas del Worker aprobadas. Las pruebas
cubren detección de dimensiones, checksum, límites, MIME falsificado, nombres
seguros, persistencia, compensación, autenticación, idempotencia y respuesta
sin configuración de store.

Pipeline integrado:

```text
pnpm.cmd check
```

Resultado:

- estructura: 21 rutas requeridas presentes;
- lint: 0 errores y 1 warning preexistente de Fast Refresh en
  `CustomerDetailPage.tsx`;
- formato y TypeScript: aprobados;
- pruebas: 51 contrato + 10 dominio + 17 UI + 269 Admin UI + 213 Worker =
  **560 aprobadas**;
- build de Vite y Wrangler `--dry-run`: aprobados;
- escaneo del bundle: 3 archivos sin marcadores de secretos.

## Límites, seguridad y siguiente paso

Este subcorte no crea ni configura un bucket R2, binding Wrangler, dominio,
URL firmada, secreto, migración remota o proveedor de almacenamiento. Tampoco
activa un selector de archivos en la UI ni procesa banners: deja una interfaz
de store inyectable para que el siguiente corte pueda conectar el binding con
una decisión por entorno.

La compensación solo puede confirmar el borrado mediante el adaptador inyectado;
la reconciliación de objetos huérfanos, límites de rate limiting, observabilidad
y smoke autenticado con un lote real quedan pendientes de F4-A2 y requieren
aprobación separada para infraestructura R2.

No se modificó la web pública, no se aplicaron cambios online y no se hizo
commit, push ni despliegue.
