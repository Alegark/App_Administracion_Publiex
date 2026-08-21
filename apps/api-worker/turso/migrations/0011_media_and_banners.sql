CREATE TABLE IF NOT EXISTS media_objects (
  id TEXT PRIMARY KEY NOT NULL,
  r2_key TEXT NOT NULL UNIQUE,
  bucket_scope TEXT NOT NULL CHECK (bucket_scope IN ('staging-private', 'production-private')),
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  width INTEGER CHECK (width IS NULL OR width > 0),
  height INTEGER CHECK (height IS NULL OR height > 0),
  checksum_sha256 TEXT NOT NULL,
  original_filename TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ready' CHECK (status IN ('ready', 'deleted', 'error')),
  legacy_url TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_media_objects_status_created
  ON media_objects (status, created_at DESC);

CREATE TABLE IF NOT EXISTS product_media (
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  media_id TEXT NOT NULL REFERENCES media_objects(id),
  sort_order INTEGER NOT NULL CHECK (sort_order >= 0),
  is_cover INTEGER NOT NULL DEFAULT 0 CHECK (is_cover IN (0, 1)),
  alt_text TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (product_id, media_id),
  UNIQUE (product_id, sort_order)
);

CREATE INDEX IF NOT EXISTS idx_product_media_order
  ON product_media (product_id, sort_order ASC);

CREATE TABLE IF NOT EXISTS banners (
  id TEXT PRIMARY KEY NOT NULL,
  legacy_id TEXT UNIQUE,
  title TEXT NOT NULL,
  product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
  link_url TEXT,
  position INTEGER NOT NULL CHECK (position >= 0),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_banners_active_position
  ON banners (is_active, position ASC);

CREATE TABLE IF NOT EXISTS banner_media (
  banner_id TEXT NOT NULL REFERENCES banners(id) ON DELETE CASCADE,
  media_id TEXT NOT NULL REFERENCES media_objects(id),
  sort_order INTEGER NOT NULL CHECK (sort_order >= 0),
  is_cover INTEGER NOT NULL DEFAULT 1 CHECK (is_cover IN (0, 1)),
  alt_text TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (banner_id, media_id),
  UNIQUE (banner_id, sort_order)
);

CREATE INDEX IF NOT EXISTS idx_banner_media_order
  ON banner_media (banner_id, sort_order ASC);
