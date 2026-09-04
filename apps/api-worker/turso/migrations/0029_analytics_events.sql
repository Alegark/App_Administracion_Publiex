-- WEB-A3: eventos comerciales anonimos del catalogo.
-- No se persisten IP, user-agent, correo, telefono ni ningun identificador personal.
CREATE TABLE IF NOT EXISTS analytics_events (
  id TEXT PRIMARY KEY NOT NULL,
  occurred_at TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('add_to_cart', 'whatsapp_checkout')),
  product_slug TEXT NULL,
  product_name TEXT NULL,
  category_name TEXT NULL,
  source TEXT NULL,
  variant_name TEXT NULL,
  quantity INTEGER NULL CHECK (quantity IS NULL OR quantity BETWEEN 1 AND 10000),
  item_count INTEGER NULL CHECK (item_count IS NULL OR item_count BETWEEN 1 AND 100000),
  amount_usd_minor INTEGER NOT NULL CHECK (amount_usd_minor >= 0 AND amount_usd_minor <= 100000000000),
  CHECK (
    (event_type = 'add_to_cart' AND product_slug IS NOT NULL AND product_name IS NOT NULL AND quantity IS NOT NULL)
    OR
    (event_type = 'whatsapp_checkout' AND item_count IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_analytics_events_occurred_type
  ON analytics_events (occurred_at, event_type);

CREATE INDEX IF NOT EXISTS idx_analytics_events_product_occurred
  ON analytics_events (product_slug, occurred_at);

CREATE INDEX IF NOT EXISTS idx_analytics_events_source_occurred
  ON analytics_events (source, occurred_at);
