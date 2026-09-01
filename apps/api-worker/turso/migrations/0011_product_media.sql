CREATE TABLE IF NOT EXISTS media_objects (
  id TEXT PRIMARY KEY NOT NULL,
  r2_key TEXT NOT NULL UNIQUE,
  bucket_scope TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  width INTEGER NOT NULL CHECK (width > 0),
  height INTEGER NOT NULL CHECK (height > 0),
  checksum_sha256 TEXT NOT NULL CHECK (
    length(checksum_sha256) = 64 AND checksum_sha256 NOT GLOB '*[^0-9a-f]*'
  ),
  original_filename TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('ready', 'pending_delete', 'delete_failed')),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT NULL,
  CHECK (
    (status = 'ready' AND deleted_at IS NULL) OR
    (status IN ('pending_delete', 'delete_failed') AND deleted_at IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_media_objects_status
  ON media_objects (status, deleted_at);

CREATE TABLE IF NOT EXISTS product_media (
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  media_id TEXT PRIMARY KEY NOT NULL REFERENCES media_objects(id),
  sort_order INTEGER NOT NULL CHECK (sort_order >= 0),
  is_cover INTEGER NOT NULL DEFAULT 0 CHECK (is_cover IN (0, 1)),
  alt_text TEXT NULL CHECK (alt_text IS NULL OR length(alt_text) <= 1000),
  UNIQUE (product_id, sort_order)
);

CREATE INDEX IF NOT EXISTS idx_product_media_product_order
  ON product_media (product_id, sort_order ASC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_product_media_one_cover
  ON product_media (product_id)
  WHERE is_cover = 1;
