-- WEB-A1: control privado de Página web y tasa manual.
-- Los binarios, banners y la publicación real se integrarán en cortes separados.

CREATE TABLE IF NOT EXISTS website_settings (
  id TEXT PRIMARY KEY NOT NULL CHECK (id = 'default'),
  automatic_publish INTEGER NOT NULL DEFAULT 0 CHECK (automatic_publish IN (0, 1)),
  publication_status TEXT NOT NULL DEFAULT 'offline'
    CHECK (publication_status IN ('published', 'processing', 'error', 'offline')),
  pending_changes INTEGER NOT NULL DEFAULT 0 CHECK (pending_changes >= 0),
  error_count INTEGER NOT NULL DEFAULT 0 CHECK (error_count >= 0),
  last_published_at TEXT NULL,
  last_error TEXT NULL CHECK (last_error IS NULL OR length(last_error) <= 1000),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  updated_at TEXT NOT NULL,
  updated_by TEXT NULL
);

INSERT OR IGNORE INTO website_settings (
  id, automatic_publish, publication_status, pending_changes, error_count,
  last_published_at, last_error, revision, updated_at, updated_by
)
VALUES ('default', 0, 'offline', 0, 0, NULL, NULL, 1, CURRENT_TIMESTAMP, NULL);

CREATE TABLE IF NOT EXISTS exchange_rates (
  id TEXT PRIMARY KEY NOT NULL,
  ves_minor_per_usd INTEGER NOT NULL CHECK (ves_minor_per_usd > 0),
  source TEXT NOT NULL CHECK (length(trim(source)) > 0 AND length(source) <= 120),
  effective_at TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision >= 1),
  created_at TEXT NOT NULL,
  created_by TEXT NULL,
  is_current INTEGER NOT NULL DEFAULT 1 CHECK (is_current IN (0, 1))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_exchange_rates_one_current
  ON exchange_rates (is_current)
  WHERE is_current = 1;

CREATE INDEX IF NOT EXISTS idx_exchange_rates_history
  ON exchange_rates (effective_at DESC, revision DESC);
