# Verificación local — MKT-A5 plantillas reutilizables

**Fecha:** 2026-08-28  
**Entorno:** checkout local, Admin UI + Worker con executor Turso de pruebas  
**Alcance:** contrato, migración, repositorio, rutas privadas, cliente API y panel responsive de plantillas de correo.

## Resultado

El corte queda verificado localmente. `email_templates` se crea mediante la
migración aditiva `0026_email_templates.sql`. El Worker permite listar, crear,
editar, activar/desactivar y archivar lógicamente plantillas; las mutaciones
requieren `Idempotency-Key`, edición/archivo requieren `If-Match`, devuelven
`ETag`, registran auditoría y conservan la revisión optimista. Las listas
ocultan filas archivadas y ordenan activas primero.

El panel de Marketing reemplaza el estado ausente por una sección de Plantillas
con tarjetas, estados de carga/error/vacío, editor de alta/edición, confirmación
de archivo y acción `Usar en campaña`. Esta última solo precarga el borrador de
campaña; no interpola marcadores, no ejecuta HTML y no envía correo.

## Evidencia automática

- `pnpm.cmd verify:structure` — 21 rutas requeridas presentes.
- `pnpm.cmd lint` — 0 errores; permanece el warning previo de Fast Refresh en
  `CustomerDetailPage.tsx`.
- `pnpm.cmd format:check` — correcto.
- `pnpm.cmd typecheck` — correcto en los cinco paquetes con comprobación.
- `pnpm.cmd test` — **580 pruebas aprobadas**: 57 contrato, 10 dominio, 17 UI,
  277 Admin UI y 219 Worker.
- `pnpm.cmd build` — Admin UI y Worker compilan; Wrangler `--dry-run` lee 35
  archivos. Vite conserva el warning informativo de chunk >500 kB.
- `pnpm.cmd scan:bundle` — 3 archivos del bundle sin marcadores de secretos.
- `git diff --check` — sin errores de whitespace.

## Evidencia de navegador local

Con la aplicación en `http://127.0.0.1:5173/` se abrió Marketing y el editor de
`Nueva plantilla` sin autenticación, sin enviar datos ni ejecutar mutaciones:

- 1440×900: modal de 640 px de ancho, formulario de 606 px y `bodyOverflow=false`.
- 393×852: modal dentro del viewport (`369×760`, margen lateral 12 px),
  formulario de 320 px y `bodyOverflow=false`.
- El DOM expone etiquetas para nombre, asunto, cuerpo y switch de activación;
  no aparecen `<select>` nativos en esta superficie.
- No se registraron errores ni advertencias en la consola del navegador.

La sesión local sin Access/Turso muestra los estados de error esperados para
audiencia, campañas y plantillas; las pruebas de happy-dom cubren tarjetas,
editor, cancelación, confirmación de archivo y estado vacío.

## Fuera de alcance y rollback

No se modificaron staging, producción, Cloudflare, Turso remoto, R2, Supabase,
credenciales ni la web pública. No se envían correos ni se configura proveedor.
El rollback local consiste en retirar la migración `0026`, el repositorio/rutas,
el cliente/panel y sus pruebas; no hay datos remotos que revertir en este corte.
