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

## Estado del snapshot de origen

La inspección fechada del snapshot `migration-staging/snapshot-2026-08-13`
confirma seis archivos JSON y 78 registros de Storage: 77 objetos del bucket
`products` y uno de `banners`, con 15.175.013 bytes de metadatos de tamaño
agregados. La distribución declarada es 38 JPEG, 33 PNG y 7 WEBP. El snapshot
no contiene los binarios descargados ni un `media-mapping.json`; tampoco se
interpretan los `eTag` como SHA-256. Por eso todavía no existe un lote apto
para copiar: cada operación necesita el binario físico, su checksum SHA-256 y
la clave final revisada explícitamente.

Esta comprobación es informativa y no incorpora los objetos al repositorio ni
lee/escribe R2 o Turso. El siguiente insumo es un export de binarios con su
mapping por entorno, manteniendo separados los nombres heredados de las claves
R2 finales.

## Disponibilidad de la fuente histórica

El 2026-09-03 se consultaron las 77 URLs públicas de productos que aparecen en
`products.json` y la ruta pública del banner. 67 imágenes de productos y el
banner respondieron HTTP 200. Las otras 10 referencias de productos devolvieron
HTTP 400 desde el endpoint; una comprobación GET de control expuso
`404 NoSuchKey`. Se agrupan así: `porta-precios` (1), `buzon` (4),
`biombo-giratorio` (2), `carteleras-14` (1), `carteleras-12` (1) y
`carteleras-carta` (1). Deben recuperarse desde un backup o export alternativo;
no se deben sustituir por imágenes inventadas ni copiar solo sus metadatos.

La consulta se hizo fuera de la sandbox para evitar el proxy local que bloquea
las salidas HTTPS. No se guardó ningún cuerpo ni se modificó Supabase, el
repositorio público, Turso o R2.

También se revisaron las ramas públicas de `Alegark/CatalogoPubliex` y su
historial de `attached_assets`: todas conservan únicamente los nueve o diez
assets genéricos ya conocidos y ninguno corresponde a esos seis grupos de
productos faltantes. El endpoint público de listado de Supabase tampoco puede
enumerarse anónimamente: responde `400` porque exige la cabecera de
autorización. Por tanto, no existe una fuente pública adicional verificable;
la recuperación requiere que el dueño aporte un export/backup autorizado.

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
