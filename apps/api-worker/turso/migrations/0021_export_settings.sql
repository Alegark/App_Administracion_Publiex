-- SET-A4: preferencia de carpeta sugerida para exportes.
-- El navegador conserva el control de la ubicacion final de descarga y esta
-- tabla no habilita acceso al sistema de archivos ni guarda secretos.

CREATE TABLE IF NOT EXISTS export_settings (
  id TEXT PRIMARY KEY NOT NULL CHECK (id = 'default'),
  default_folder TEXT NOT NULL DEFAULT '' CHECK (length(default_folder) <= 512),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  updated_at TEXT NOT NULL,
  updated_by TEXT NULL
);

INSERT OR IGNORE INTO export_settings (
  id, default_folder, revision, updated_at, updated_by
)
VALUES ('default', '', 1, CURRENT_TIMESTAMP, NULL);
