-- WEB-A2a: metadata local de banners. Los binarios se enlazarán a R2 en un corte posterior.
CREATE TABLE IF NOT EXISTS banners (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL CHECK (length(trim(title)) > 0 AND length(title) <= 160),
  subtitle TEXT NULL CHECK (subtitle IS NULL OR length(subtitle) <= 300),
  product_id TEXT NULL REFERENCES products(id) ON DELETE SET NULL,
  media_id TEXT NULL REFERENCES media_objects(id),
  link_url TEXT NULL CHECK (link_url IS NULL OR length(link_url) <= 500),
  position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  created_by TEXT NULL,
  updated_by TEXT NULL,
  deleted_at TEXT NULL
);

CREATE INDEX IF NOT EXISTS idx_banners_active_position
  ON banners (is_active, deleted_at, position, id);

CREATE INDEX IF NOT EXISTS idx_banners_product
  ON banners (product_id);
