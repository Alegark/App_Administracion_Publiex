-- RET-A1 correction: the grace period is owner-configurable and the effective
-- purge date is persisted when a quote is marked pending.
ALTER TABLE quotes ADD COLUMN retention_purge_at TEXT NULL;

ALTER TABLE quote_retention_settings ADD COLUMN grace_days INTEGER NOT NULL DEFAULT 30
  CHECK (grace_days IN (7, 15, 30, 60));

-- Existing pending rows were marked under the original seven-day contract.
-- Backfill their already-advertised effective date. Later policy edits must not
-- move a pending quote's deletion date.
UPDATE quotes
   SET retention_purge_at = strftime('%Y-%m-%dT%H:%M:%fZ', retention_marked_at, '+7 days')
 WHERE retention_state = 'pending_purge'
   AND retention_marked_at IS NOT NULL
   AND retention_purge_at IS NULL;
