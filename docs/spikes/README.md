# Spikes

Guardar aquí evidencia reproducible para los riesgos vigentes de `SPECS.md`
sección 43 y `ROADMAP.md`:

- runtime Cloudflare y separación staging/producción;
- Turso remoto, migraciones, latencia y restauración;
- autenticación, sesiones y frontera de seguridad Worker;
- R2, transferencia de objetos y checksums;
- generación PDF;
- backups/restauración coordinada Turso + R2;
- migración y rollback desde Supabase sin tocar la web actual.

Los documentos que mencionan SQLite operativo, Tauri, LAN, outbox o Google Drive
son evidencia histórica y deben indicarlo explícitamente. Un spike registra
hipótesis, entorno, pasos, resultado, decisión y riesgos; nunca se convierte
silenciosamente en implementación de producción.
