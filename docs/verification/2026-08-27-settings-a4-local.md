# SET-A4 — Acceso y exportes de configuración local

Fecha: 2026-08-27  
Entorno: local, rama de integración  
Alcance: preferencia de exportes y presentación de la sesión administrada por
Cloudflare Access.

## Entregado

- `0021_export_settings.sql` crea el singleton `export_settings` con carpeta
  opcional, revisión optimista, fecha de actualización y actor de auditoría.
- El contrato limita `default_folder` a 512 caracteres, rechaza controles,
  revisiones inválidas y claves ajenas, incluidos campos que parezcan secretos.
- `ExportSettingsRepository` valida en servidor, actualiza dentro de una
  transacción, detecta conflictos de revisión y registra `audit_log`.
- El Worker expone `GET`/`PUT /api/v1/control/exports` detrás de Cloudflare
  Access, con respuestas uniformes para autorización, validación, conflicto,
  ausencia y disponibilidad.
- El cliente tipado y Configuración cargan/guardan la preferencia junto con las
  demás secciones. La UI explica que el navegador decide la carpeta final y no
  accede al sistema de archivos.
- Configuración muestra la identidad/rol de Access y enlaza al cierre de sesión
  same-origin `/cdn-cgi/access/logout`. No se crea una tabla `sessions`, no se
  guardan contraseñas y no se administran dispositivos desde la app.

## Fuera de alcance

- No se cambió la configuración de Cloudflare Access ni se ejecutó un logout
  remoto.
- No se modificaron Turso Cloud, R2, Supabase, staging, producción, DNS ni la
  web pública.
- La preferencia no fuerza descargas ni permite escoger carpetas desde el
  navegador; es un valor informativo para una futura integración compatible con
  el entorno.
- El smoke autenticado en staging y la administración de dispositivos en Access
  quedan pendientes de autorización y prueba separadas.

## Verificación automatizada

Comandos ejecutados el 2026-08-27:

```text
pnpm.cmd --filter @publiex/api-contract test -- --runInBand
  7 archivos / 39 pruebas aprobadas.

pnpm.cmd --filter @publiex/api-worker test -- --runInBand
  20 archivos / 170 pruebas aprobadas.

pnpm.cmd --filter @publiex/admin-ui test -- --runInBand
  41 archivos / 229 pruebas aprobadas.

pnpm.cmd check
  verify:structure: 21 rutas obligatorias presentes.
  lint: 0 errores; permanece únicamente el warning histórico de Fast Refresh
    en `apps/admin-ui/src/features/customers/CustomerDetailPage.tsx:70`.
  format:check: correcto.
  typecheck: 5 paquetes correctos.
  test: 465 pruebas aprobadas en 50 archivos.
  build: Vite y Wrangler dry-run correctos; 35 archivos de assets,
    413.99 KiB total / 65.08 KiB gzip.
  scan:bundle: 3 archivos sin marcadores de secretos.

git diff --check
  sin errores.
```

Las pruebas del Worker aplican todas las migraciones en SQLite en memoria y
usan un JWT de Access sintético. Esto verifica el contrato y la frontera de
autorización, pero no demuestra conectividad con Turso remoto ni un smoke
autenticado de staging.

## Decisión relacionada

La frontera de sesiones se documenta en
`docs/decisions/0003-access-session-boundary.md` y sustituye, para V1 online,
la interpretación local de tablas de sesiones/dispositivos que permanece en la
especificación conceptual.

## Resultado y rollback

SET-A4 queda cerrado únicamente en local. Antes de aplicar la migración en otro
entorno, el rollback consiste en no consumir el endpoint de exportes y retirar
`0021_export_settings.sql` del lote pendiente; no se ejecutó ninguna migración
remota ni se eliminaron datos.
