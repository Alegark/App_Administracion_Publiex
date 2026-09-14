CREATE TABLE IF NOT EXISTS public_quote_device_daily_usage (
  visitor_hash TEXT NOT NULL CHECK(length(visitor_hash) = 64),
  business_date TEXT NOT NULL CHECK(length(business_date) = 10),
  creation_count INTEGER NOT NULL CHECK(creation_count BETWEEN 0 AND 10),
  updated_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  PRIMARY KEY(visitor_hash, business_date)
);

CREATE INDEX IF NOT EXISTS idx_public_quote_device_daily_usage_expires
  ON public_quote_device_daily_usage(expires_at ASC);
