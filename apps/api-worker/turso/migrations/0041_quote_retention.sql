-- RET-A1: retention of closed quotes is policy-controlled and reversible only
-- through the feature flag. Purged commercial rows are never recreated.
ALTER TABLE quotes ADD COLUMN retention_state TEXT NOT NULL DEFAULT 'active'
  CHECK (retention_state IN ('active', 'pending_purge'));

ALTER TABLE quotes ADD COLUMN retention_marked_at TEXT NULL;

CREATE INDEX IF NOT EXISTS idx_quotes_retention_candidates
  ON quotes (status, retention_state, closed_at ASC, id ASC);

CREATE TABLE IF NOT EXISTS quote_retention_settings (
  id TEXT PRIMARY KEY NOT NULL CHECK (id = 'default'),
  retention_months INTEGER NULL CHECK (retention_months IS NULL OR retention_months IN (1, 3, 6, 12, 24)),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  updated_at TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  last_run_day TEXT NULL,
  last_run_at TEXT NULL
);

INSERT OR IGNORE INTO quote_retention_settings
  (id, retention_months, revision, updated_at, updated_by)
VALUES ('default', 12, 1, CURRENT_TIMESTAMP, 'migration:0041');

CREATE TABLE IF NOT EXISTS quote_retention_ledger (
  id TEXT PRIMARY KEY NOT NULL,
  quote_id TEXT NOT NULL UNIQUE,
  document_number TEXT NOT NULL UNIQUE,
  closed_at TEXT NOT NULL,
  closed_by TEXT NULL,
  total_minor INTEGER NOT NULL CHECK (total_minor >= 0),
  closed_month TEXT NOT NULL CHECK (length(closed_month) = 7),
  marked_at TEXT NOT NULL,
  purge_after TEXT NOT NULL,
  purged_at TEXT NOT NULL,
  purge_actor TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_quote_retention_ledger_month
  ON quote_retention_ledger (closed_month, purged_at ASC, id ASC);

CREATE TABLE IF NOT EXISTS quote_retention_monthly (
  closed_month TEXT PRIMARY KEY NOT NULL CHECK (length(closed_month) = 7),
  purged_count INTEGER NOT NULL CHECK (purged_count >= 0),
  total_minor INTEGER NOT NULL CHECK (total_minor >= 0),
  last_purged_at TEXT NOT NULL
);
