# F8-A9 — auditoría local de seguridad y salud del código

Fecha: 2026-09-04
Alcance: `main` después del merge de WEB-A4; solo lectura local. No se
modificaron datos, secretos, despliegues ni configuración de Cloudflare/Turso/R2.

## Checks reproducibles

- `pnpm.cmd check`: correcto; estructura (21 rutas), lint, formato, typecheck,
  70 pruebas de contratos, 10 de dominio, 22 de UI, 366 de `admin-ui`, 312
  del Worker, 5 del inventario, build Vite/Wrangler y escaneo del bundle.
- `pnpm.cmd audit --prod --audit-level=high`: detecta una vulnerabilidad
  moderada en `fflate@0.8.2`; no hay hallazgos high/critical.
- `pnpm.cmd audit --prod --json`: el aviso es
  [GHSA-px8p-9vwx-vf98](https://github.com/advisories/GHSA-px8p-9vwx-vf98),
  `unzipSync` puede entrar en bucle con ZIP64 malformado; la versión corregida
  es `>=0.8.3`.
- `scripts/scan-browser-bundle.mjs`: correcto; no detectó marcadores de
  secretos en los tres archivos del bundle.

## Controles comprobados

- Access se valida en el Worker (`apps/api-worker/src/access-auth.ts:123`):
  header de Access, `RS256`, expiración, tipo `app`, issuer, audiencia, sujeto,
  correo, JWKS y firma. La identidad se obtiene del token, no de un ID enviado
  por la UI.
- Las rutas privadas llaman a `verifyAccessRequest` antes de leer o mutar
  (`apps/api-worker/src/index.ts:847` y usos equivalentes). Las respuestas
  privadas no incluyen tokens ni claves R2.
- Las mutaciones aplican guardia de origen configurable y fallan cerradas ante
  un `Origin` inválido (`apps/api-worker/src/request-security.ts:28`). Las
  respuestas JSON agregan `nosniff`, `no-referrer` y CSP sin `frame-src`
  (`apps/api-worker/src/request-security.ts:3`).
- Las cargas mediadas limitan el tamaño a 5 MiB, validan MIME/dimensiones y
  calculan SHA-256 antes de persistir metadatos (`apps/api-worker/src/media-upload.ts:2`,
  `:325`).
- El SQL de los repositorios usa argumentos separados; los identificadores de
  tablas/columnas son constantes del código. Los validadores de contrato
  rechazan claves extra antes de que la UI consuma respuestas.
- La analítica técnica usa un token de Cloudflare solo del lado Worker
  (`apps/api-worker/src/index.ts:561`, `:1052`); el contrato del navegador no lo
  recibe. Los eventos comerciales no guardan PII innecesaria.

## Hallazgos

### [medium] `fflate@0.8.2` vulnerable en la dependencia de exportes

Archivo: `apps/admin-ui/package.json:17` y `pnpm-lock.yaml`.
Evidencia: `pnpm.cmd audit --prod --json` reporta GHSA-px8p-9vwx-vf98.
Impacto: una entrada ZIP64 malformada podría bloquear `unzipSync`; el código
de producción genera XLSX con `zipSync`, mientras `unzipSync` aparece en las
pruebas, pero el paquete forma parte del bundle del navegador.
Corrección mínima: actualizar a `fflate >=0.8.3`, regenerar el lockfile y
repetir `pnpm check`; requiere un corte de dependencias aprobado.
Confianza: alta.

### [needs-evidence] Rate limiting operativo

El repositorio valida entradas, limita paginación y acota cargas, pero no
implementa un contador distribuido de solicitudes. El rate limiting debe
configurarse y medirse en Cloudflare por entorno (Access/WAF/Rules), con límites
específicos para mutaciones, cargas y endpoints públicos. No se probó fuerza
bruta ni tráfico contra staging.
Confianza: alta.

### [needs-evidence] Cookies, HSTS y alertas de consumo

La sesión pertenece a Cloudflare Access y los encabezados de dominio son una
configuración de despliegue; el código local no puede demostrar `Secure`,
`HttpOnly`, `SameSite`, HSTS, retención de logs, límites gratuitos ni alertas.
Verificar en staging y repetir antes de producción, sin copiar secretos.
Confianza: alta.

### [note] Bundle principal grande

El build reporta `index-Di9OFBDy.js` de 669.10 kB minificado (182.01 kB gzip).
Es una advertencia de rendimiento, no una vulnerabilidad demostrada. No se
propone dividir el bundle sin una medición de carga y una decisión de alcance.
Confianza: alta.

## Decisión y límites

No se necesita refactor en el alcance revisado. La actualización de `fflate`
queda como corrección mínima pendiente; no se aplicó automáticamente para
respetar el flujo de aprobación de dependencias. F8-A9 no queda cerrado para
staging/producción hasta demostrar rate limiting, cookies/HSTS, alertas y
rotación de secretos en cada entorno. Esta auditoría no prueba explotación,
penetración, configuración real de Cloudflare ni seguridad absoluta.
