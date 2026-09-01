# F4-A2e — Ciclo de vida de media (corte local)

Fecha: 2026-08-31  
Entorno: local, con Turso/SQLite en memoria y un store R2 inyectado. No se
escribió en staging, producción ni en la web pública.

## Alcance

Este corte completa el reemplazo y la retirada coordinada de imágenes ya
asociadas, sin exponer claves internas de R2:

- La eliminación de media de productos mantiene la relación y el objeto como
  `pending_delete` dentro de la transacción, y solo intenta el `DELETE` de R2
  después del commit.
- El banner admite reemplazo atómico con `PUT /api/v1/web/banners/{id}/media`,
  `If-Match` e idempotencia. La imagen anterior se marca para eliminar en la
  misma transacción y se limpia después del commit.
- El banner admite retirar su media con
  `DELETE /api/v1/web/banners/{id}/media/{media_id}`. La revisión optimista y la
  clave UUID evitan retirar una imagen que cambió mientras el formulario estaba
  abierto.
- El borrado lógico del banner también deja su media en `pending_delete` y
  coordina la limpieza posterior.
- Si R2 falla, la API devuelve `503` después de confirmar la mutación de Turso,
  marca `delete_failed` y permite reintentar con la misma clave de idempotencia.
  Un `DELETE` de R2 repetido es seguro; la clave de objeto solo se usa dentro
  del Worker.
- Sin binding de R2, la metadata queda pendiente (`deferred`) para el proceso
  de limpieza posterior; el navegador nunca elimina objetos directamente.
- Las respuestas guardadas por idempotencia antes de F4-A2e se normalizan al
  repetir una petición después del despliegue: replays antiguos de banners y
  de media de productos conservan su forma pública y no intentan limpiar un
  objeto que ya no tiene un tombstone asociado.

## Verificación

- `pnpm.cmd --filter @publiex/api-worker test -- --pool=threads -t
  "coordina la eliminación|reemplaza y retira media"`: las 246 pruebas del
  Worker quedaron aprobadas.
- `pnpm.cmd --filter @publiex/admin-ui test -- --pool=threads -t
  "reemplazar|imagen del banner"`: las 311 pruebas de admin-ui quedaron
  aprobadas.
- `pnpm.cmd check`: estructura, ESLint, Prettier, TypeScript, 61 pruebas de
  contrato, 10 de dominio, 17 de UI, 311 de admin-ui, 246 del Worker, 2 del
  manifest de inventario, builds, Wrangler dry-run y escaneo del bundle
  aprobados (645 pruebas del workspace y 2 del manifest; 647 en total).
- `git diff --check` no reportó errores de contenido; el aviso existente de
  normalización CRLF/LF en una evidencia histórica permanece sin cambios
  funcionales.

## Límites, siguiente corte y rollback

El corte es local. No verifica todavía una caída real de Turso Cloud/R2 en
staging, un job durable de reconciliación, el lote Supabase → R2, la política
anónima de imágenes para la web pública ni el cutover de los dos Workers.
Tampoco cambia la web pública ni crea recursos externos.

El rollback local consiste en revertir las rutas de reemplazo/retirada, el
coordinador `media-cleanup.ts`, sus llamadas en el Worker y los controles de la
UI; no requiere una migración destructiva porque reutiliza los estados ya
existentes de `media_objects`.
