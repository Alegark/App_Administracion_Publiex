# F4-A2 — preparación local de lote R2

## Alcance

El 2026-09-03 se verificó la preparación local de un lote pequeño para la
migración futura de media desde el inventario legado. Este corte no descarga ni
sube binarios, no llama a Cloudflare y no escribe Turso. No modifica staging,
producción, DNS, secretos ni buckets.

Se añadió `scripts/export-inventory/create-batch-plan.mjs`, que exige un mapping
revisado explícitamente, checksum SHA-256, tamaño disponible en el inventario,
claves R2 relativas y seguras bajo `products/` o `banners/`, y un scope cuyo
nombre indique staging. Ordena las fuentes de forma determinista y limita cada
lote a 25 operaciones. La salida declara `mode: "plan-only"`,
`writes_remote: false` y `requires_operational_approval: true`.

## Verificación ejecutada

- `pnpm.cmd check` terminó con código 0: estructura, lint, formato, TypeScript,
  pruebas del workspace, pruebas de inventario, build, Wrangler dry-run y
  escaneo del bundle quedaron aprobados.
- `pnpm.cmd test:inventory` pasó los cinco casos de manifest y batch plan.
- Prettier (`package.json`, script, pruebas y README) y `git diff --check`
  pasaron.
- Los tests cubren orden estable y límite, filtro por bucket, metadatos,
  scope de staging, traversal/URL, duplicados y checksum obligatorio.

## Gates pendientes

Este corte no cierra la migración de datos. Aún se requiere, en un corte
operativo independiente y con autorización específica:

1. confirmar el mapping y la política final de claves por entorno;
2. obtener un checksum del binario exportado para cada objeto;
3. aplicar las migraciones Turso autorizadas;
4. copiar un lote al R2 de staging con una herramienta S3-compatible;
5. comparar conteos, bytes y SHA-256, probar reintento/idempotencia y limpiar
   solo el fixture aprobado.

La indisponibilidad real de red/servicio y la promoción a producción siguen
fuera de este corte. No se incluyeron snapshots, mappings, binarios,
credenciales ni artefactos generados en Git.

## Rollback

Como no hubo escrituras remotas, el rollback consiste en eliminar un plan
generado dentro del snapshot ignorado o revertir este commit. Supabase y R2 no
se modificaron.
