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

Flujo vigente de preparación (sin escritura remota):

1. Capturar el snapshot sanitizado con los cinco JSON esperados.
2. Ejecutar `validate-inventory.mjs` y corregir las excepciones en el origen,
   sin editar el snapshot para ocultarlas.
3. Ejecutar `create-manifest.mjs` y conservar el manifest/reporte junto a la
   evidencia del corte.
4. Aplicar las migraciones versionadas `apps/api-worker/turso/migrations/`
   únicamente con el runner de Turso autorizado para el entorno; el runner
   usa modo `plan` por defecto y exige `--apply` explícito.
5. Copiar un lote pequeño de binarios al bucket R2 del mismo entorno mediante
   una herramienta S3-compatible autorizada. Comparar conteos, bytes y
   SHA-256 antes de ampliar el lote.

El paso 4 requiere credenciales y aprobación operativa separadas. El paso 5
requiere además la política de entrega y limpieza de R2; no se ejecutan desde
este directorio ni desde el navegador.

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
