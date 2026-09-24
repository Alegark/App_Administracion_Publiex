-- Registra vistas de producto sin PII para distinguir interes de conversion.
-- La tabla se recrea porque SQLite no permite ampliar un CHECK existente.
PRAGMA foreign_keys = OFF;

CREATE TABLE analytics_events_next (
  id TEXT PRIMARY KEY NOT NULL,
  occurred_at TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('product_view', 'add_to_cart', 'whatsapp_checkout')),
  product_slug TEXT NULL,
  product_name TEXT NULL,
  category_name TEXT NULL,
  source TEXT NULL,
  variant_name TEXT NULL,
  quantity INTEGER NULL CHECK (quantity IS NULL OR quantity BETWEEN 1 AND 10000),
  item_count INTEGER NULL CHECK (item_count IS NULL OR item_count BETWEEN 1 AND 100000),
  amount_usd_minor INTEGER NOT NULL CHECK (amount_usd_minor >= 0 AND amount_usd_minor <= 100000000000),
  CHECK (
    (event_type = 'product_view' AND product_slug IS NOT NULL AND product_name IS NOT NULL)
    OR
    (event_type = 'add_to_cart' AND product_slug IS NOT NULL AND product_name IS NOT NULL AND quantity IS NOT NULL)
    OR
    (event_type = 'whatsapp_checkout' AND item_count IS NOT NULL)
  )
);

INSERT INTO analytics_events_next (
  id, occurred_at, event_type, product_slug, product_name, category_name,
  source, variant_name, quantity, item_count, amount_usd_minor
)
SELECT id, occurred_at, event_type, product_slug, product_name, category_name,
       source, variant_name, quantity, item_count, amount_usd_minor
  FROM analytics_events;

DROP TABLE analytics_events;
ALTER TABLE analytics_events_next RENAME TO analytics_events;

CREATE INDEX IF NOT EXISTS idx_analytics_events_occurred_type
  ON analytics_events (occurred_at, event_type);

CREATE INDEX IF NOT EXISTS idx_analytics_events_product_occurred
  ON analytics_events (product_slug, occurred_at);

CREATE INDEX IF NOT EXISTS idx_analytics_events_source_occurred
  ON analytics_events (source, occurred_at);

PRAGMA foreign_keys = ON;
