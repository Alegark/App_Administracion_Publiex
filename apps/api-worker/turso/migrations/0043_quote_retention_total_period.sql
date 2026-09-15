-- RET-A2: the retention period is the total time from closed_at.
-- Preserve an owner-selected value while moving the untouched RET-A1 default
-- to the new three-month default. Existing pending purge dates are immutable.
UPDATE quote_retention_settings
   SET retention_months = 3
 WHERE id = 'default'
   AND retention_months = 12
   AND updated_by = 'migration:0041';

CREATE INDEX IF NOT EXISTS idx_quotes_created_at
  ON quotes (created_at DESC, id ASC);
