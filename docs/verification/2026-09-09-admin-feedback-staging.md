# Verificación staging — despliegue del feedback administrativo

**Fecha:** 2026-09-09 (America/Caracas; 2026-09-10 UTC)

**Commit:** `1eb6b5b` (`feat(admin): polish catalog workflows and reporting`)

**Worker:** `publiex-admin` · versión `edd7e682-25e4-47ea-9fd7-eb1099e3a4bf`

## Alcance y despliegue

- Se reconstruyó `apps/admin-ui` desde `main` y el dry-run de Wrangler leyó 35
  assets (3 nuevos o modificados).
- Wrangler autenticó la cuenta staging
  `f999898998ad98b3625d53cf11a91d0d` y publicó con `--keep-vars` en
  `https://publiex-admin.publiex.workers.dev`.
- No se modificaron producción, la web pública, secretos, bindings ni datos.
- La migración `0034_analytics_product_views.sql` no se aplicó; el código que
  registra vistas de producto requiere ese paso remoto aprobado antes de
  producir eventos `product_view` en Turso.

## Smoke remoto

- `GET /api/v1/health` respondió `200` con `service: publiex-admin`,
  `status: ok`, `Cache-Control: no-store` y cabeceras de seguridad.
- Una sesión autenticada cargó correctamente Productos (39 productos),
  Cotizaciones nuevas, Configuración (métodos con etiquetas amigables),
  Informes (ventas y exportes) y Página web (tasa, pestañas y resumen).
- La web pública `https://publiex-web-staging.publiex.workers.dev/` siguió
  cargando catálogo, promociones, búsqueda, categorías, carrito y botón de
  contacto; no depende del despliegue administrativo.
- Wrangler confirmó la versión publicada en `versions list`; el cron
  `*/5 * * * *` y el bucket `publiex-admin-staging-private` permanecen activos.

## Pendientes posteriores al deploy

- Aplicar `0034` únicamente tras aprobación de migración remota y repetir el
  smoke de analíticas de vistas/agregados/WhatsApp.
- Completar el gate residual de Auth0 Free (contraseña incorrecta,
  state/nonce, expiración, fallos de Auth0/Turso, auditoría, límites y
  accesibilidad responsive) antes de considerar cerrado el acceso.
- Mantener separados el adaptador público de micrómetros, el cutover de la web
  pública y cualquier despliegue de producción.

## Rollback

La versión previa verificada del Worker es
`3f9bb6fa-6faf-461a-ab18-3abb551928b4`; puede restaurarse con el flujo de
rollback de Wrangler si el smoke posterior detecta una regresión. La web
pública y Supabase permanecen como rollback independiente.
