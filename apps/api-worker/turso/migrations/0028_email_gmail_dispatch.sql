-- MKT-A4d: activación explícita y resultados desconocidos para el despachador Gmail.
-- Las columnas nuevas son aditivas para conservar el checksum y los datos de 0024.
ALTER TABLE email_outbox
  ADD COLUMN terminal_outcome TEXT NULL
  CHECK (terminal_outcome IS NULL OR terminal_outcome IN ('error', 'unknown'));

ALTER TABLE email_delivery_events
  ADD COLUMN kind_override TEXT NULL
  CHECK (kind_override IS NULL OR kind_override IN ('unknown_outcome'));

CREATE TABLE IF NOT EXISTS email_campaign_dispatches (
  campaign_id TEXT PRIMARY KEY NOT NULL REFERENCES marketing_campaigns(id) ON DELETE CASCADE,
  state TEXT NOT NULL CHECK (state IN ('armed', 'paused')),
  eligible_count INTEGER NOT NULL DEFAULT 0 CHECK (eligible_count >= 0),
  armed_at TEXT NULL,
  paused_at TEXT NULL,
  paused_reason TEXT NULL CHECK (paused_reason IS NULL OR length(trim(paused_reason)) BETWEEN 1 AND 240),
  updated_at TEXT NOT NULL,
  updated_by TEXT NOT NULL CHECK (length(trim(updated_by)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_email_campaign_dispatches_state
  ON email_campaign_dispatches (state, updated_at, campaign_id);
