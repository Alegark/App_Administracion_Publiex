# publiex-db

Capa de persistencia local de Publiex.

## Motor elegido

- Producción/Tauri: crate Rust `turso` fijado en `0.7.2`, motor embebido compatible con SQLite.
- Migraciones: SQL portable bajo `migrations/`.
- Importación inicial: snapshot Supabase -> archivo SQLite local mediante el importador de `scripts/export-inventory/`.

Turso Cloud no forma parte de este corte. La web continúa leyendo Supabase.

## Herramientas locales

- Rust: `D:\Programas\Rust`
- SQLite CLI: `D:\Programas\SQLite\sqlite3.exe`
- Visual Studio Build Tools: `D:\Programas\Microsoft`

La compilación nativa en Windows requiere además Visual Studio Build Tools con C++/Windows SDK. El instalador mantiene el SDK compartido bajo `C:\Program Files (x86)\Windows Kits` aunque el workload principal esté en `D:`.

## Migración inicial

```powershell
& 'C:\Users\diego\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' `
  scripts\export-inventory\import-snapshot-to-sqlite.py `
  migration-staging\snapshot-2026-08-13 `
  migration-staging\publiex-catalog.db
```

La importación escribe primero un archivo temporal, valida integridad/FKs y solo entonces reemplaza el destino. El snapshot y la base generada permanecen ignorados por Git.

## Verificación con el motor de la aplicación

```powershell
cmd.exe /d /s /c "call ""D:\Programas\Microsoft\VC\Auxiliary\Build\vcvars64.bat"" >nul && set ""RUSTUP_HOME=D:\Programas\Rust\rustup"" && set ""CARGO_HOME=D:\Programas\Rust\cargo"" && ""D:\Programas\Rust\cargo\bin\cargo.exe"" run -p publiex-db --example verify_catalog -- migration-staging\publiex-catalog.db"
```

La sonda abre el archivo mediante `turso`, valida los conteos del snapshot y confirma que al menos una variante conserve precio exacto cero.

## Rollback del corte

1. Detener cualquier proceso que use `migration-staging\publiex-catalog.db`.
2. Mover o eliminar únicamente ese archivo local.
3. Conservar el snapshot para repetir la importación.
4. Supabase y la web permanecen intactos.
