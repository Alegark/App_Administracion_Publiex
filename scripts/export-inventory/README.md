# Exportación de inventario para migración

Este directorio contiene herramientas locales para validar una copia de solo
lectura del catálogo legado de Supabase antes de migrarlo a la arquitectura
online aprobada. El destino operativo V1 es Turso Cloud para metadatos y
Cloudflare R2 para binarios; estos comandos solo inspeccionan snapshots y no
conectan ni escriben en ninguno de esos servicios.

> **Importante:** `import-snapshot-to-sqlite.py` es un artefacto histórico del
> scaffold local-first. No se usa para V1, no debe ejecutarse como paso de
> migración y se conserva únicamente para reproducir evidencia antigua. El
> archivo `migration-staging/publiex-catalog.db` tampoco es una base operativa.

La copia generada vive en `migration-staging/`, está ignorada por Git y no debe contener usuarios, sesiones, intentos de acceso, credenciales ni eventos analíticos.

Archivos esperados por snapshot:

- `categories.json`
- `products.json`
- `banners.json`
- `exchange-rate.json`
- `storage-objects.json`
- `manifest.json`

Validación:

```powershell
node scripts/export-inventory/validate-inventory.mjs migration-staging/snapshot-2026-08-13
```

El validador comprueba conteos, relaciones, slugs, precios exactos, objetos de Storage y diferencias contra la referencia documental del XLSX. Una diferencia documental se reporta, pero no modifica ni descarta datos.

Generación reproducible del manifest y reporte de faltantes:

```powershell
node scripts/export-inventory/create-manifest.mjs `
  migration-staging/snapshot-2026-08-13 `
  --output manifest.generated.json `
  --report faltantes.generated.json
```

El comando imprime el resultado y, si se indican `--output` y `--report`,
escribe ambos archivos dentro del snapshot. No reemplaza `manifest.json` sin
`--force`; tampoco descarga objetos ni corrige datos. Además de los conteos,
reporta imágenes sin URL reconocida, objetos Storage faltantes y objetos
huérfanos. Para generar un snapshot sin manifest previo se deben proporcionar
`--provider`, `--project-id` y `--captured-at`.

Plan determinista de un lote (solo preparación, sin red):

```powershell
node scripts/export-inventory/create-batch-plan.mjs `
  migration-staging/snapshot-2026-08-13 `
  --mapping migration-staging/snapshot-2026-08-13/media-mapping.json `
  --scope staging-private `
  --limit 5 `
  --output batch-plan.json
```

`media-mapping.json` debe ser una copia revisada que contenga un arreglo
`objects`. Cada entrada requiere `bucket_id` (`products` o `banners`), `name`
exacto del objeto en el inventario, la clave final `r2_key` decidida para ese
entorno y el `checksum_sha256` calculado desde el binario exportado. Puede
incluir `size_bytes` como comprobación adicional. El script ordena las fuentes,
limita el lote a 25 operaciones, exige un scope cuyo nombre indique staging y
rechaza claves inseguras, duplicadas o sin correspondencia en el inventario.

El resultado es `mode: "plan-only"` y `writes_remote: false`: no descarga ni
sube archivos, no llama a Cloudflare y no escribe Turso. La herramienta no
inventa UUID, nombres de clave, MIME ni checksums; si falta una decisión o el
binario no está disponible, detiene la preparación. Una herramienta externa
autorizada puede consumir después las operaciones del plan y debe comparar
conteos, bytes y SHA-256 antes de ampliar el lote.

Flujo vigente de preparación (sin escritura remota):

1. Capturar el snapshot sanitizado con los cinco JSON esperados.
2. Ejecutar `validate-inventory.mjs` y corregir las excepciones en el origen,
   sin editar el snapshot para ocultarlas.
3. Ejecutar `create-manifest.mjs` y conservar el manifest/reporte junto a la
   evidencia del corte.
4. Preparar un mapping explícito y ejecutar `create-batch-plan.mjs` con un
   límite pequeño; revisar la salida antes de autorizar una copia.
5. Aplicar las migraciones versionadas `apps/api-worker/turso/migrations/`
   únicamente con el runner de Turso autorizado para el entorno; el runner
   usa modo `plan` por defecto y exige `--apply` explícito.
6. Copiar un lote pequeño de binarios al bucket R2 del mismo entorno mediante
   una herramienta S3-compatible autorizada. Comparar conteos, bytes y
   SHA-256 antes de ampliar el lote.

Los pasos 5 y 6 requieren credenciales y aprobación operativa separadas; el
paso 6 requiere además la política de entrega y limpieza de R2. No se ejecutan desde
este directorio ni desde el navegador.

## Corte de importación Supabase → staging

El corte `MIG-STG-CAT-A1` usa `catalog-migration.mjs` como convertidor
determinista y no toca servicios remotos durante la preparación. Los espesores
legacy en centímetros se convierten a micrómetros enteros (`0.27 cm → 2700`);
la UI y el contrato continúan expresando el valor en milímetros, con hasta tres
decimales. Las migraciones `0030_catalog_variant_thickness.sql` y
`0031_backfill_catalog_variant_thickness.sql` conservan la columna entera
histórica únicamente por compatibilidad y usan micrómetros como fuente canónica.

Preparar y verificar el plan local, incluyendo dimensiones y SHA-256 de cada
binario:

```powershell
node scripts/export-inventory/prepare-catalog-import.mjs `
  migration-staging/snapshot-2026-09-08-live `
  --media-manifest migration-staging/supabase-media-2026-09-08/media-manifest.json `
  --scope staging-private `
  --prefix migration-20260908
```

Esto escribe `catalog-import.json` y `media-mapping.json` dentro del snapshot
ignorado por Git. El uploader separado genera el reporte/plan R2 y la fuente
actual contiene 285 keywords; una colisión
normalizada justificada del producto legacy 24 se conserva en la evidencia y se
importan 284 asociaciones operativas.

Copiar medios exclusivamente a R2 staging requiere `--apply` explícito; por
defecto el uploader es plan-only, limita lotes a 25 y verifica cada objeto por
tamaño y SHA-256 después de subirlo:

```powershell
node scripts/export-inventory/upload-r2-staging.mjs `
  migration-staging/snapshot-2026-09-08-live/catalog-import.json `
  --media-root migration-staging/supabase-media-2026-09-08 `
  --batch 25 `
  --apply
```

Después de contar/verificar el reporte R2, el importador Turso aplica las
migraciones, rechaza conflictos con filas existentes y solo permite el destino
`publiex-admin-staging-v2`. `--apply` exige el reporte R2 verificado; `--activate`
publica los productos en la misma transacción final:

```powershell
node --experimental-strip-types `
  apps/api-worker/scripts/import-catalog-staging.ts `
  migration-staging/snapshot-2026-09-08-live/catalog-import.json `
  --apply --activate `
  --r2-report migration-staging/snapshot-2026-09-08-live/r2-upload-report.json
```

No crear `.env` ni `.dev.vars` para este flujo. El runner requiere que
`TURSO_DATABASE_URL` y `TURSO_AUTH_TOKEN` estén presentes en el entorno local,
apunten a staging y nunca se impriman ni se peguen en el chat.

## Compatibilidad histórica (no usar para V1)

```powershell
& 'C:\Users\diego\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' `
  scripts\export-inventory\import-snapshot-to-sqlite.py `
  migration-staging\snapshot-2026-08-13 `
  migration-staging\publiex-catalog.db

cmd.exe /d /s /c "call ""D:\Programas\Microsoft\VC\Auxiliary\Build\vcvars64.bat"" >nul && set ""RUSTUP_HOME=D:\Programas\Rust\rustup"" && set ""CARGO_HOME=D:\Programas\Rust\cargo"" && ""D:\Programas\Rust\cargo\bin\cargo.exe"" run -p publiex-db --example verify_catalog -- migration-staging\publiex-catalog.db"
```

Estas órdenes solo reproducen la importación SQLite histórica y su verificación;
no representan la arquitectura vigente ni sustituyen las comprobaciones de
Turso Cloud/R2. No deben añadirse a un pipeline nuevo.
