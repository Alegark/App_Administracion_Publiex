# F4-A2c — Media de banners en R2 (corte local)

Fecha: 2026-08-30  
Entorno: local, con Turso/SQLite en memoria y store/lector R2 simulados. No se
desplegó este corte ni se modificó la web pública.

## Alcance implementado

- Contratos para construir las rutas privadas de media de banners.
- `POST /api/v1/web/banners/{banner_id}/media` protegido por Cloudflare Access,
  con `multipart/form-data`, validación de MIME real, dimensiones, tamaño,
  nombre, checksum SHA-256 e idempotencia.
- Clave R2 generada server-side bajo
  `banners/{banner_id}/{media_id}/{filename}`; Turso conserva únicamente los
  metadatos y enlaza `banners.media_id`.
- La asociación es transaccional y de una sola imagen por banner en este corte;
  una segunda carga se rechaza y el objeto recién subido se compensa/elimina.
- `GET /api/v1/web/banners/{banner_id}/media/{media_id}/content` comprueba la
  relación activa, lee R2 desde el Worker y devuelve MIME, longitud, ETag,
  `nosniff` y caché privada corta.
- La pestaña Banners sustituye el placeholder: ofrece selector accesible para
  banners sin imagen y `<img>` lazy con ALT/fallback para banners con media.

## Verificación

- Contratos: 61 pruebas aprobadas.
- Worker: 242 pruebas aprobadas; incluye autenticación, carga, persistencia,
  reejecución idempotente, compensación de una segunda carga, lectura binaria y
  404 sin consultar R2 cuando la relación no existe.
- Panel: 309 pruebas aprobadas; incluye cliente multipart sin
  `content-type: application/json`, URL de contenido y render de upload/preview.
- `pnpm.cmd check`: estructura, lint, formato, TypeScript, 61 + 10 + 17 + 309
  + 242 pruebas de workspace, 2 de inventario, build de Vite, dry-run de
  Wrangler y escaneo del bundle aprobados.
- La revisión estática confirma que el navegador no recibe credenciales ni
  claves R2. La comprobación visual remota de productos existente permanece
  documentada en `2026-08-30-f4a2-r2-live-smoke.md`.

## Límites, siguiente corte y rollback

Este corte no publica imágenes anónimas, no extrae `/catalog`, no migra archivos
de Supabase, no reemplaza una imagen ya asociada, no elimina binarios de banners
y no cambia producción. El siguiente corte de F4-A2 debe cubrir reemplazo/
eliminación coordinados, lote pequeño y migración Supabase → R2 con conteos,
bytes y SHA-256, además de la política pública independiente.

El rollback local consiste en retirar las rutas/cliente/UI de media de banners;
la migración `0025` y los metadatos existentes permanecen intactos. Un eventual
despliegue se debe hacer en staging separado y requerirá su propia evidencia y
aprobación.
