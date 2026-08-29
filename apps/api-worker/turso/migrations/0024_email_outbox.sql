CREATE TABLE IF NOT EXISTS email_consents (
  customer_id TEXT PRIMARY KEY NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('unknown', 'subscribed', 'unsubscribed')),
  source TEXT NULL CHECK (source IS NULL OR length(trim(source)) BETWEEN 1 AND 100),
  recorded_at TEXT NULL,
  updated_at TEXT NOT NULL,
  updated_by TEXT NOT NULL CHECK (length(trim(updated_by)) > 0)
);

CREATE TABLE IF NOT EXISTS email_outbox (
  id TEXT PRIMARY KEY NOT NULL,
  campaign_id TEXT NOT NULL REFERENCES marketing_campaigns(id) ON DELETE CASCADE,
  recipient_id TEXT NOT NULL,
  provider_id TEXT NULL,
  status TEXT NOT NULL CHECK (status IN ('queued', 'sending', 'sent', 'error')),
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count BETWEEN 0 AND 3),
  next_attempt_at TEXT NULL,
  last_error TEXT NULL CHECK (last_error IS NULL OR length(trim(last_error)) BETWEEN 1 AND 2000),
  provider_message_id TEXT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (campaign_id, recipient_id),
  FOREIGN KEY (campaign_id, recipient_id)
    REFERENCES campaign_recipients (campaign_id, customer_id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_email_outbox_due
  ON email_outbox (status, next_attempt_at, created_at, id);

CREATE TABLE IF NOT EXISTS email_delivery_events (
  id TEXT PRIMARY KEY NOT NULL,
  outbox_id TEXT NOT NULL REFERENCES email_outbox(id) ON DELETE CASCADE,
  campaign_id TEXT NOT NULL,
  recipient_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('accepted', 'temporary_failure', 'permanent_failure')),
  provider_message_id TEXT NULL,
  error TEXT NULL CHECK (error IS NULL OR length(trim(error)) BETWEEN 1 AND 2000),
  occurred_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_email_delivery_events_expiry
  ON email_delivery_events (expires_at, id);
