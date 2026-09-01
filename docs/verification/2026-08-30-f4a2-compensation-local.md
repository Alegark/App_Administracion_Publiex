# F4-A2d — Compensación e idempotencia ante fallo controlado (corte local)

Fecha: 2026-08-30  
Entorno: local, con Turso/SQLite en memoria y un store R2 inyectado. No se
escribió en staging, producción ni en la web pública.

## Alcance

- Se añadió un fault injector de pruebas que conserva las transacciones del
  executor y falla de forma determinista al insertar `media_objects`.
- La ruta de carga de imágenes de productos devuelve `503 SERVICE_UNAVAILABLE`
  si Turso falla después de que el objeto fue escrito y solicita revisar la
  compensación sin filtrar detalles internos.
- La ruta de carga de imágenes de banners aplica la misma garantía.
- En ambos recursos se comprobó que el objeto recién escrito se elimina, que
  la transacción no deja `media_objects`, relaciones ni enlace de banner, y que
  la clave de idempotencia no queda marcada como completada.
- Al recuperar la persistencia, repetir la misma solicitud con la misma clave
  permite un único reintento válido y termina con la clave en estado
  `completed`; no se duplica la metadata.

## Verificación

- `pnpm.cmd --filter @publiex/api-worker test -- --pool=threads -t
  "compensa una carga de (producto|banner)"`: las 244 pruebas del Worker
  quedaron aprobadas.
- La consulta posterior al fallo confirmó cero filas huérfanas para el objeto,
  cero relaciones y cero claves de idempotencia completadas antes del reintento.
- La segunda solicitud confirmó que el objeto compensado no se reutiliza, el
  nuevo objeto queda enlazado una sola vez y la clave termina `completed`.
- La compensación fallida (error del `delete`) sigue cubierta por
  `apps/api-worker/src/media-upload.test.ts` mediante
  `MediaUploadCompensationError`.

## Límites, siguiente corte y rollback

Este corte prueba el orden y el manejo de errores en el Worker, pero no
simula una caída real de Turso Cloud ni sustituye un smoke autenticado en
staging. Siguen pendientes el reemplazo/eliminación coordinados, el lote y la
migración Supabase → R2 con conteos, bytes y SHA-256, además de la política de
entrega pública y el despliegue separado.

El rollback local consiste en retirar el helper de fallo y los dos casos de
prueba; no requiere migraciones ni cambia datos persistentes.
