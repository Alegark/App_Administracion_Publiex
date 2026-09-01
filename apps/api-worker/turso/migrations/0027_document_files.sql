-- Artefactos PDF privados emitidos desde snapshots inmutables.
-- Los binarios viven en R2 y Turso conserva únicamente metadata y estado.

CREATE TABLE IF NOT EXISTS document_files (
  id TEXT PRIMARY KEY NOT NULL,
  document_type TEXT NOT NULL CHECK (document_type IN ('quote', 'receipt')),
  document_id TEXT NOT NULL,
  r2_key TEXT NOT NULL UNIQUE,
  bucket_scope TEXT NOT NULL,
  mime_type TEXT NOT NULL CHECK (mime_type = 'application/pdf'),
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  checksum_sha256 TEXT NOT NULL CHECK (length(checksum_sha256) = 64),
  original_filename TEXT NOT NULL CHECK (length(trim(original_filename)) > 0),
  status TEXT NOT NULL DEFAULT 'ready' CHECK (status IN ('ready', 'pending_delete', 'delete_failed')),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT NULL,
  CHECK (
    (status = 'ready' AND deleted_at IS NULL) OR
    (status <> 'ready' AND deleted_at IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_document_files_document_created
  ON document_files (document_type, document_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_document_files_status
  ON document_files (status, updated_at ASC, id ASC);
