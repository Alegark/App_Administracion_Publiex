CREATE TABLE IF NOT EXISTS marketing_campaigns (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 160),
  subject TEXT NOT NULL CHECK (length(trim(subject)) BETWEEN 1 AND 200),
  message TEXT NOT NULL CHECK (length(trim(message)) BETWEEN 1 AND 20000),
  channel TEXT NOT NULL CHECK (channel = 'email'),
  status TEXT NOT NULL CHECK (status = 'draft'),
  selection TEXT NOT NULL CHECK (selection IN ('all', 'manual')),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  created_by TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_marketing_campaigns_updated
  ON marketing_campaigns (updated_at DESC, id ASC);

CREATE TABLE IF NOT EXISTS campaign_recipients (
  campaign_id TEXT NOT NULL REFERENCES marketing_campaigns(id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  name_snapshot TEXT NOT NULL CHECK (length(trim(name_snapshot)) > 0),
  email_snapshot TEXT NOT NULL CHECK (length(trim(email_snapshot)) > 0),
  status TEXT NOT NULL CHECK (status = 'draft'),
  error TEXT NULL,
  PRIMARY KEY (campaign_id, customer_id)
);

CREATE INDEX IF NOT EXISTS idx_campaign_recipients_campaign
  ON campaign_recipients (campaign_id, customer_id);
