-- Registro versionado de migraciones aplicadas.
-- La columna version es el prefijo numerico del archivo (por ejemplo "0001").
CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY NOT NULL,
  checksum TEXT NOT NULL,
  applied_at TEXT NOT NULL
);
