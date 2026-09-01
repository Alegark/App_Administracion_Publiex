CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY NOT NULL,
  legacy_id INTEGER UNIQUE,
  category_id TEXT NOT NULL REFERENCES categories(id),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  base_price_minor_usd INTEGER NOT NULL CHECK (base_price_minor_usd >= 0),
  lead_time_min_days INTEGER CHECK (lead_time_min_days IS NULL OR lead_time_min_days >= 0),
  lead_time_max_days INTEGER CHECK (lead_time_max_days IS NULL OR lead_time_max_days >= 0),
  lead_time_basis TEXT NOT NULL DEFAULT 'unspecified'
    CHECK (lead_time_basis IN ('calendar_days', 'business_days', 'unspecified')),
  lead_time_note TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  is_web_visible INTEGER NOT NULL DEFAULT 0 CHECK (is_web_visible IN (0, 1)),
  web_available_quantity INTEGER
    CHECK (web_available_quantity IS NULL OR web_available_quantity >= 0),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (
    lead_time_min_days IS NULL OR
    lead_time_max_days IS NULL OR
    lead_time_max_days >= lead_time_min_days
  )
);

CREATE INDEX IF NOT EXISTS idx_products_category_active_name
  ON products (category_id, is_active DESC, name COLLATE NOCASE ASC);

CREATE INDEX IF NOT EXISTS idx_products_visibility_availability
  ON products (is_web_visible, web_available_quantity, name COLLATE NOCASE ASC);

CREATE TABLE IF NOT EXISTS product_variants (
  id TEXT PRIMARY KEY NOT NULL,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL CHECK (sort_order >= 0),
  name TEXT NOT NULL,
  price_minor_usd INTEGER NOT NULL CHECK (price_minor_usd >= 0),
  measurements_text TEXT,
  acrylic_thickness_mm INTEGER
    CHECK (acrylic_thickness_mm IS NULL OR acrylic_thickness_mm >= 0),
  acrylic_color TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  UNIQUE (product_id, sort_order)
);

CREATE INDEX IF NOT EXISTS idx_product_variants_product_order
  ON product_variants (product_id, sort_order ASC);

CREATE TABLE IF NOT EXISTS product_keywords (
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL CHECK (sort_order >= 0),
  value TEXT NOT NULL,
  normalized_value TEXT NOT NULL,
  PRIMARY KEY (product_id, normalized_value),
  UNIQUE (product_id, sort_order)
);

CREATE TABLE IF NOT EXISTS quantity_discounts (
  id TEXT PRIMARY KEY NOT NULL,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL CHECK (sort_order >= 0),
  minimum_quantity INTEGER NOT NULL CHECK (minimum_quantity > 0),
  amount_off_minor_usd INTEGER NOT NULL CHECK (amount_off_minor_usd >= 0),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  UNIQUE (product_id, minimum_quantity),
  UNIQUE (product_id, sort_order)
);

CREATE INDEX IF NOT EXISTS idx_quantity_discounts_product_order
  ON quantity_discounts (product_id, sort_order ASC);
