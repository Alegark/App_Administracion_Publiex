# SET-A1 — Configuración funcional local

Fecha: 2026-08-27  
Entorno: local, rama de integración  
Alcance: `apps/admin-ui`, cliente del endpoint privado de configuración y
contrato de respuestas

## Entregado

- `SettingsPage` carga `company.name` y `preferences.backup_enabled` desde
  `/api/v1/control/settings` sin fixtures.
- Una clave inexistente usa el default de UI únicamente para esa clave:
  `Publiex Maracaibo` y backup activado. Los valores persistidos se conservan
  al recargar.
- El formulario controla nombre comercial y backup, con estados de carga,
  error/reintento, guardado, éxito y guardado parcial.
- El cliente valida forma, revisión, `request_id` y coincidencia de clave; los
  errores `401`, `404`, `409` y `503` se traducen a mensajes accionables.
- Se retiraron los switches de servidor LAN y sincronización local, que no
  pertenecen a la arquitectura online V1. No se añadió moneda principal.
- La vista conserva layout responsive: acciones en dos columnas en móvil,
  campos apilados y mensajes accesibles con `role`/`aria-live`.

## Verificación

```text
pnpm.cmd check
```

Resultado: correcto.

- estructura: 21 paths requeridos;
- lint: 0 errores, con el único warning preexistente de Fast Refresh en
  `CustomerDetailPage.tsx:70`;
- formato y typecheck: correctos;
- tests: 32 contrato + 10 dominio + 17 UI + 220 Admin UI + 158 Worker = 437;
- build Vite, Wrangler dry-run y escaneo de bundle: correctos;
- smoke HTTP local: `GET /` devuelve `200` con título `Publiex Administrativo`,
  `GET /api/v1/health` devuelve `200` y una lectura de configuración sin
  credencial devuelve `401 UNAUTHORIZED`.

No se afirma smoke autenticado de navegador ni despliegue de staging. No se
tocaron R2, Turso remoto, staging, producción, Supabase ni la web pública.

## Archivos principales

- `apps/admin-ui/src/features/settings/SettingsPage.tsx`
- `apps/admin-ui/src/features/settings/settings-api.ts`
- `apps/admin-ui/src/features/settings/settings-state.ts`
- `apps/admin-ui/src/features/settings/settings-api.test.ts`
- `apps/admin-ui/src/features/settings/SettingsPage.test.tsx`
- `apps/admin-ui/src/features/settings/settings.css`
