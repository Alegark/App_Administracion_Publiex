# Exportación de inventario para migración

Este directorio contiene herramientas locales para validar una copia de solo lectura del catálogo de Supabase antes de importarla a SQLite.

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

Importación y verificación local:

```powershell
& 'C:\Users\diego\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' `
  scripts\export-inventory\import-snapshot-to-sqlite.py `
  migration-staging\snapshot-2026-08-13 `
  migration-staging\publiex-catalog.db

cmd.exe /d /s /c "call ""D:\Programas\Microsoft\VC\Auxiliary\Build\vcvars64.bat"" >nul && set ""RUSTUP_HOME=D:\Programas\Rust\rustup"" && set ""CARGO_HOME=D:\Programas\Rust\cargo"" && ""D:\Programas\Rust\cargo\bin\cargo.exe"" run -p publiex-db --example verify_catalog -- migration-staging\publiex-catalog.db"
```

La segunda orden abre la base mediante el mismo motor Turso utilizado por la aplicación; no sustituye las comprobaciones independientes de SQLite.
