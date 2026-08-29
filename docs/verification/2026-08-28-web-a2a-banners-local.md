# Verificación local — WEB-A2a Banners

Fecha: 2026-08-28  
Entorno: rama de integración local; Vite `127.0.0.1:5173` y Worker Wrangler
local `127.0.0.1:8787`  
Alcance: metadata privada de banners, sin R2 ni publicación pública.

## Resultado

El corte añade una migración aditiva `0025_website_banners.sql`, contratos
estrictos en `@publiex/api-contract`, `BannerRepository` transaccional y rutas
privadas del Worker para listar, crear, editar, activar/ocultar, eliminar
lógicamente y reordenar banners. Las mutaciones exigen idempotencia; editar y
eliminar usan revisión optimista; las operaciones dejan auditoría. Los enlaces
solo aceptan rutas internas o HTTPS y las referencias de producto/medio se
comprueban server-side.

La pestaña Banners de Página web ya no es un estado explicativo: ofrece tarjetas
ordenadas, estado Activo/Oculto, destino, posición, editor de alta/edición,
acciones accesibles y estados responsive. La imagen se presenta como
`Imagen pendiente` hasta el corte online de R2; no se guardó Base64, no se creó
binding/bucket, no se generaron URLs firmadas y no se tocó la web pública.

## Comprobaciones

- Contratos focales: 3/3 tests.
- Worker/API focal: 41/41 tests; la suite completa del Worker: 214 tests.
- Admin UI focal: 6/6 tests; la suite completa de Admin UI: 269 tests.
- Pipeline `pnpm.cmd check`: verde; suites completas: 54 contratos, 10 dominio,
  17 UI, 269 Admin UI y 214 Worker (564 tests); estructura, lint, formato,
  typecheck, builds Vite/Wrangler dry-run y escaneo de bundle aprobados.
- Lint conserva únicamente el warning preexistente de Fast Refresh en
  `CustomerDetailPage.tsx`.
- El navegador local cargó el shell en `http://127.0.0.1:5173/` sin errores de
  consola; la API quedó protegida y mostró el estado esperado de sesión no
  validada. La superficie autenticada de Banners se cubre con las pruebas de
  UI y queda pendiente de smoke autenticado, que requiere una sesión autorizada.

## Fuera de alcance y siguiente paso

R2 real, carga multipart desde la UI, miniaturas/URLs firmadas, publicación del
banner y despliegue a staging/producción no forman parte de este corte. El
siguiente paso condicionado es integrar el adaptador R2 con recursos separados
de staging, verificar checksums/bytes y ejecutar un smoke controlado antes de
habilitar archivos reales.

## Rollback

El corte es aditivo. Para volver a la versión anterior se retira la ruta/UI de
Banners en una reversión de código y se conserva la tabla `banners` sin exponerla;
no se eliminan datos ni recursos remotos. La migración no se aplica a staging o
producción hasta una aprobación y un despliegue separado.
