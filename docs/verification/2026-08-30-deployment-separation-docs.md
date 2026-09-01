# Verificación documental — despliegues público y administrativo

> Fecha: 2026-08-30  
> Alcance: coherencia documental del plan de despliegue separado.  
> No implica despliegue, creación de recursos, cambio de DNS ni modificación de
> secretos.

## Resultado

La decisión `docs/decisions/0011-separated-public-admin-deployments.md` queda
reflejada de forma consistente en `AGENTS.md`, `SPECS.md`, `README.md`,
`ROADMAP.md`, `docs/decisions/0002-online-cloudflare-turso-r2.md`, el spike de
plataforma y los documentos de diseño.

Se verificó que los documentos distinguen explícitamente:

- la web pública en `Alegark/CatalogoPubliex`, con `www` y un Worker público
  anónimo limitado a `GET /api/v1/catalog/*`;
- el administrativo en este repositorio, con `admin` y un Worker protegido por
  Cloudflare Access;
- el mismo origen dentro de cada aplicación, sin compartir bundle, sesión,
  credenciales, pipeline ni política de acceso;
- `/catalog` como superficie transitoria que debe extraerse/adaptarse antes del
  cutover, y `/admin` legacy como rollback hasta la aprobación de retiro.

## Comprobaciones ejecutadas

- `git diff --check`: sin errores; Git solo advierte la conversión CRLF/LF de un
  documento de verificación ya modificado.
- `pnpm.cmd format:check`: correcto.
- `pnpm.cmd verify:structure`: correcto, 21 rutas requeridas presentes.
- Las rutas citadas por el ADR y el plan existen en el árbol de trabajo.
- `pnpm.cmd check` ejecutado fuera del aislamiento: correcto. Pasaron 61
  pruebas de contratos, 10 de dominio, 17 de UI, 304 de Admin UI, 240 del
  Worker y 2 del manifest; también typecheck, build, Wrangler dry-run y
  escaneo del bundle. El warning de Fast Refresh de `CustomerDetailPage.tsx`
  quedó resuelto al mover `createArchiveRunner` a
  `apps/admin-ui/src/features/customers/customer-archive.ts`; lint terminó sin
  warnings.

## Fuera de alcance

Este corte no toca la web pública, el repositorio externo, Cloudflare, Turso,
R2, DNS, Access, GitHub, commits ni despliegues. R2 continúa bloqueado por el
estado externo documentado en `ROADMAP.md` (Cloudflare `10042`).

## Siguiente gate

El siguiente trabajo técnico sigue siendo externo al corte documental:

1. habilitar R2 y aprobar el lote pequeño para `publiex-admin-staging`;
2. preparar `publiex-web-staging` desde `CatalogoPubliex`;
3. ejecutar los smokes independientes y conservar rollback antes de cualquier
   cutover empresarial.

Cada paso requiere su propia autorización operativa; no se inicia desde este
   documento.
