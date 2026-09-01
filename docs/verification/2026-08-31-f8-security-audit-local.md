# Auditoría local F8 — autenticación, autorización, límites y PII

**Fecha:** 2026-08-31  
**Entorno:** árbol local de integración  
**Alcance:** revisión del Worker y de los artefactos del navegador, sin
mutaciones remotas, sin datos reales y sin cambios de infraestructura.

## Resultado

El corte local cubre los controles que pueden probarse sin depender de
Cloudflare. No se cierra F8 completo: el rate limiting operativo, HSTS,
alertas/retención de logs y el smoke autenticado de los servicios remotos
requieren configuración y verificación externas.

## Controles comprobados

### Autenticación y autorización

- `verifyAccessRequest` exige configuración de equipo y `aud`, el header
  `cf-access-jwt-assertion`, JWT `RS256`, `type=app`, `iss` de Cloudflare
  Access, expiración vigente, `sub`, `email` y firma contra JWKS.
- La caché de JWKS es temporal (5 minutos) y los fallos de descarga o firma
  terminan en identidad ausente; las rutas devuelven `401` sin consultar
  repositorios privados.
- La revisión estática de `apps/api-worker/src/index.ts` confirmó una
  comprobación de Access antes de la lógica privada de sesión, control,
  dashboard, informes, website/configuración, productos, marketing, pedidos,
  pagos, cotizaciones, categorías y clientes.
- El catálogo público es la excepción intencional: solo expone rutas `GET`
  allowlisted de lectura y no habilita mutaciones ni acceso directo a Turso/R2.
- V1 mantiene un único rol `owner_admin`, coherente con `SPECS.md`; no se
  inventa una tabla de usuarios ni una autorización paralela fuera de Access.

### Origen, CSRF y cabeceras

- `isMutationOriginAllowed` permite integraciones servidor-servidor sin
  `Origin`, normaliza el origen configurado y rechaza `null`, orígenes
  malformados, credenciales embebidas y orígenes cruzados para `POST`, `PUT`,
  `PATCH` y `DELETE` bajo `/api/`.
- Las respuestas JSON incluyen `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: no-referrer`, `Cache-Control: no-store` y CSP mínima sin
  fuentes ejecutables. Las respuestas binarias privadas reutilizan las
  cabeceras de seguridad y `Cache-Control: private`.
- No se añade CORS permisivo: el administrativo usa mismo origen por diseño.
  HSTS debe configurarse en la zona/origen Cloudflare durante el hardening
  externo; no se afirma como activo por este corte local.

### Validación, secretos y PII

- Las cargas de media se limitan a 5 MiB, MIME allowlisted, firma de formato,
  dimensiones, nombre de archivo, identificador y texto alternativo antes de
  escribir R2/Turso.
- `.gitignore` excluye `.env`, `.dev.vars` y `.wrangler`; las plantillas solo
  contienen placeholders. `git check-ignore -v .env apps/api-worker/.dev.vars`
  confirmó que los secretos locales no se versionan.
- `pnpm.cmd scan:bundle` pasó: tres archivos del bundle del navegador sin
  marcadores de secretos. El frontend no importa credenciales de Turso/R2.
- La observabilidad de pagos usa un evento allowlisted con `request_id`,
  `order_id` y resto en VES; no serializa cuerpos, headers, tokens, correos ni
  direcciones. Las respuestas públicas de consentimiento eliminan los
  destinatarios y la prueba de clientes evita filtrar dirección.

### Fallos y recuperación

- La ausencia de configuración o una excepción del ejecutor Turso se traduce
  en `503 SERVICE_UNAVAILABLE` y no confirma un guardado inexistente.
- Si la metadata de un upload falla después del `put` en R2, la compensación
  intenta borrar el objeto, elimina sus filas de metadata y permite reintentar
  la misma clave de idempotencia.
- Si el `DELETE` de R2 falla después del commit, Turso conserva el tombstone
  `delete_failed`; un reintento idempotente vuelve a intentar el borrado y deja
  el estado listo para reconciliación.
- Estos casos se cubrieron con stores y ejecutores inyectados; no equivalen a
  una caída real de Cloudflare o Turso en staging.

## Pruebas ejecutadas

1. `pnpm.cmd --filter @publiex/api-worker test src/access-auth.test.ts src/request-security.test.ts src/observability.test.ts --pool=threads`
   — 3 archivos, 16 pruebas aprobadas.
2. `pnpm.cmd --filter @publiex/api-worker test src/index.test.ts src/media-upload.test.ts src/payment-routes.test.ts --pool=threads`
   — 3 archivos, 73 pruebas aprobadas (errores 503, compensación y reintentos).
3. `pnpm.cmd verify:structure` — 21 rutas requeridas presentes.
4. `pnpm.cmd scan:bundle` — bundle sin marcadores de secretos.

El primer intento de Vitest dentro del aislamiento devolvió `spawn EPERM`; la
misma orden se repitió con el permiso de ejecución necesario y pasó. No es un
fallo del código.

## Revisión remota de solo lectura

La sesión autenticada de staging se volvió a consultar el 2026-08-31 sin
capturas ni mutaciones. La raíz mostró `Disponible`, `Sesión activa`, `USD`,
`BsF`, `Nuevo` y las métricas del dashboard. En el viewport activo el
documento midió 736 px de ancho y `scrollWidth=736`, por lo que no presentó
overflow horizontal. Esta comprobación no sustituye el smoke remoto de
mutaciones ni autoriza escribir datos ficticios.

## Gaps y gates externos

- **Rate limiting:** no hay binding `RATE_LIMIT` ni regla versionada en
  `wrangler.jsonc`. Debe configurarse en Cloudflare para mutaciones sensibles,
  uploads y el futuro proveedor de correo; después se necesita smoke con
  `429`, `Retry-After` y rollback. No se simula como memoria local porque no
  representaría el límite distribuido del Worker.
- **HSTS y alertas:** requieren política de zona/Worker, retención y alertas de
  Workers Logs; no pueden certificarse desde el árbol local.
- **Proveedor de correo (MKT-A4d):** falta secreto/binding por entorno,
  reintentos, rebotes, rate limit y envío controlado en staging.
- **F4-A2 y migración:** falta el roundtrip de mutación remoto de Turso/R2,
  reconciliación, conteos/checksums y lote Supabase → Turso/R2.

## Rollback

Este corte es documental y no cambia código, datos, secretos ni servicios. Se
revierte eliminando esta nota y su referencia del `ROADMAP.md`; los controles
locales existentes permanecen intactos.
