CREATE TABLE IF NOT EXISTS customer_notes (
  id TEXT PRIMARY KEY NOT NULL,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  text TEXT NOT NULL,
  is_important INTEGER NOT NULL DEFAULT 0 CHECK (is_important IN (0, 1)),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT NULL
);

CREATE INDEX IF NOT EXISTS idx_customer_notes_customer_created
  ON customer_notes (customer_id, created_at DESC);
