# F8-A9b — parche de dependencia `fflate`

Fecha: 2026-09-04
Alcance: corrección local de la dependencia de exportes XLSX. No se
modificaron datos, secretos, despliegues ni servicios externos.

## Cambio

- `apps/admin-ui/package.json`: `fflate` pasa de `0.8.2` a `0.8.3`.
- `pnpm-lock.yaml`: se actualiza el resolvedor y la integridad de la misma
  versión, sin actualizar otras dependencias.

La versión corregida evita el aviso
[GHSA-px8p-9vwx-vf98](https://github.com/advisories/GHSA-px8p-9vwx-vf98)
relacionado con `unzipSync` y ZIP64 malformado.

## Verificación

- `pnpm.cmd audit --prod --audit-level=high`: `No known vulnerabilities found`.
- `pnpm.cmd check`: correcto; estructura, lint, formato, typecheck, 785
  pruebas, inventario, build Vite, Wrangler dry-run y escaneo del bundle.
- `git diff --check`: correcto.
- El exportador XLSX conserva sus pruebas de generación y lectura con la
  versión actualizada; no cambia el contrato ni el contenido de los reportes.

## Rollback y límites

El rollback mecánico es volver al commit anterior, que restaura `fflate@0.8.2`;
no se recomienda mantenerlo por el aviso de seguridad. Este corte no resuelve
los gates de rate limiting, HSTS/cookies, alertas de consumo ni configuración
de Cloudflare por entorno.
