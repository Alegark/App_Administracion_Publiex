-- Configuracion clave/valor con revision optimista.
-- Control minimo de F2-B: escritura/lectura idempotente por clave.
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  updated_at TEXT NOT NULL,
  updated_by TEXT NULL
);
