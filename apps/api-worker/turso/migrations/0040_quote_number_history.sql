-- NUM-A1: los números emitidos permanecen reservados aunque la cotización cambie
-- de número o deje de existir. La unicidad histórica evita reutilizaciones.
CREATE TABLE IF NOT EXISTS quote_number_history (
  id TEXT PRIMARY KEY NOT NULL,
  quote_id TEXT NOT NULL,
  document_number TEXT NOT NULL UNIQUE,
  assigned_at TEXT NOT NULL,
  actor TEXT NOT NULL,
  request_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  change_type TEXT NOT NULL CHECK (change_type IN ('backfill', 'issued', 'renumbered'))
);

CREATE INDEX IF NOT EXISTS idx_quote_number_history_quote_time
  ON quote_number_history (quote_id, assigned_at ASC, id ASC);

INSERT OR IGNORE INTO quote_number_history (
  id, quote_id, document_number, assigned_at, actor, request_id, reason, change_type
)
SELECT
  'backfill:' || id,
  id,
  document_number,
  created_at,
  created_by,
  'migration:0040',
  'Backfill del historial existente',
  'backfill'
FROM quotes;
