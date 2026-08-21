# Verificación F4/PRO-03 — banners y R2 en staging

**Fecha:** 2026-08-21
**Entorno:** `staging` de la cuenta personal
**Worker:** `publiex-admin.publiex.workers.dev`
**Versión desplegada:** `0808f862-d3ad-46a4-8b01-ab30d900f2c8`
**Base:** `publiex-admin-staging`
**Bucket:** `publiex-admin-staging-private`

## Alcance

Este corte conecta el panel **Página web → Banners** con el contrato y las
rutas protegidas del Worker. Incluye alta, edición, activación, producto
asociado, posición, carga de imagen, portada, reordenamiento y eliminación
recuperable. La carga sigue mediada por el Worker: el navegador nunca recibe
credenciales de Turso ni de R2.

La migración `0011` conserva en Turso solo metadatos (`media_objects`,
`banner_media`, `banners` y `product_media`); el binario se guarda en R2. No se
usa Base64 como formato persistente.

## Verificación local

- `pnpm.cmd check`: aprobado.
- Estructura: 21 rutas requeridas presentes.
- Lint: 0 errores; permanece únicamente el warning histórico de Fast Refresh
  en `CustomerDetailPage.tsx:63`.
- Formato y typecheck: aprobados.
- Tests: 5 paquetes, **182 pruebas aprobadas** (17 contrato, 4 dominio,
  17 UI, 87 admin-ui y 57 Worker).
- Build: UI y Worker compilados; Wrangler dry-run reconoce
  `env.MEDIA_BUCKET` → `publiex-admin-staging-private`.
- `pnpm.cmd scan:bundle`: aprobado, sin marcadores de secretos en los tres
  archivos del bundle.

## Fixture autenticado

Se creó en staging un único banner ficticio, sin producto asociado:

- Título: `F4 Banner Smoke 20260820`.
- Estado: activo, posición `0` (la UI lo muestra como Posición 1).
- Banner ID: `1502ad92-ccf5-4c8b-9567-56034cdeaf11`.
- Archivo subido desde el equipo: `Mesa de trabajo 3.png`.
- Media ID: `5591882b-6d1f-4518-8ee8-7d27857f61fe`.
- Clave R2 registrada: `banners/1502ad92-ccf5-4c8b-9567-56034cdeaf11/5591882b-6d1f-4518-8ee8-7d27857f61fe/Mesa-de-trabajo-3.png`.
- Tamaño local y registrado en Turso: `39.381` bytes.
- SHA-256 local y registrado en Turso:
  `db64c6e4cdbe553751473d8a982bf440948874aedb64898b2d13328f2de434d2`.
- Estado de media: `ready`; asociación de banner: `is_cover = 1`, orden `0`.

La imagen se recargó desde staging después del despliegue y el navegador la
decodificó desde `/api/v1/media/5591882b-6d1f-4518-8ee8-7d27857f61fe` con
`complete = true`, dimensiones naturales `1863 × 2215` y visibilidad efectiva.
Esto confirma el recorrido Worker → binding R2 → navegador.

La API administrativa de inventario R2 y `wrangler r2 object get --remote`
devuelven el error Cloudflare `10042` (“Please enable R2 through the Cloudflare
Dashboard”) para esta cuenta. Por eso el inventario directo del bucket queda
como limitación documentada; no se afirma una descarga independiente del
objeto. El tamaño y SHA-256 sí están comprobados contra el origen y el registro
persistido por el Worker, y la lectura real del objeto se comprobó mediante la
ruta protegida.

## Responsive

- **393×852:** el banner no genera scroll horizontal (`scrollWidth = 378`),
  mantiene miniatura y contenido en la primera fila, y las acciones ocupan una
  segunda fila completa (`282 px`) con objetivos táctiles consistentes.
- **1440×900:** la fila conserva las columnas de miniatura, contenido, estado y
  acciones (`56px 503.516px 120px 352.469px`), con las acciones alineadas al
  extremo derecho y sin overflow.
- El viewport temporal se restauró a su tamaño normal al terminar la prueba.

## Límites y siguiente paso

- No se hizo migración masiva ni optimización/transcodificación; ambas quedan
  fuera de este gate.
- El manifest reproducible de objetos y el reporte de faltantes siguen
  pendientes. Para generarlos en otra cuenta habrá que habilitar el permiso R2
  de inventario o ejecutar un script con credenciales de esa cuenta, siempre en
  un entorno separado y con aprobación específica.
- La tasa, publicación y analítica siguen con sus límites ya documentados; este
  corte solo cierra el CRUD de banners y su media.

## Rollback

1. Revertir el Worker de staging a la versión anterior mediante Wrangler.
2. No borrar las tablas `0011`; las eliminaciones son lógicas y conservan la
   posibilidad de recuperación.
3. Retirar el binding o eliminar el fixture requiere una aprobación separada.
4. La web pública, Supabase y producción empresarial permanecen intactos.
