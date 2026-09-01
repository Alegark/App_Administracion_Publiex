INSERT OR IGNORE INTO document_sequences (document_type, prefix, next_value, padding, updated_at)
VALUES ('order', '', 1, 5, CURRENT_TIMESTAMP);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY NOT NULL,
  document_number TEXT NOT NULL UNIQUE,
  source_quote_id TEXT NULL UNIQUE REFERENCES quotes(id),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done', 'delivered')),
  cut_requested INTEGER NOT NULL DEFAULT 0 CHECK (cut_requested IN (0, 1)),
  customer_id TEXT NULL REFERENCES customers(id),
  customer_name_snapshot TEXT NOT NULL CHECK (length(trim(customer_name_snapshot)) > 0),
  contact_phone_snapshot TEXT NULL,
  contact_email_snapshot TEXT NULL,
  document_snapshot TEXT NULL,
  address_snapshot TEXT NULL,
  currency TEXT NOT NULL CHECK (currency = 'USD'),
  business_date TEXT NOT NULL,
  expires_at TEXT NULL,
  items_subtotal_minor INTEGER NOT NULL CHECK (items_subtotal_minor >= 0),
  general_discount_minor INTEGER NOT NULL CHECK (general_discount_minor >= 0),
  tax_enabled INTEGER NOT NULL CHECK (tax_enabled IN (0, 1)),
  tax_rate_basis_points INTEGER NOT NULL CHECK (tax_rate_basis_points BETWEEN 0 AND 10000),
  tax_minor INTEGER NOT NULL CHECK (tax_minor >= 0),
  total_minor INTEGER NOT NULL CHECK (total_minor >= 0),
  paid_minor INTEGER NOT NULL DEFAULT 0 CHECK (paid_minor >= 0),
  balance_minor INTEGER NOT NULL CHECK (balance_minor >= 0),
  payment_terms_snapshot TEXT NULL,
  delivery_terms_snapshot TEXT NULL,
  conditions_snapshot TEXT NULL,
  notes TEXT NULL,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  created_by TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (customer_name_snapshot IS NOT NULL AND length(trim(customer_name_snapshot)) > 0),
  CHECK (cut_requested = 0 OR status = 'pending'),
  CHECK (paid_minor <= total_minor),
  CHECK (balance_minor = total_minor - paid_minor)
);

CREATE INDEX IF NOT EXISTS idx_orders_status_updated
  ON orders (status, updated_at DESC, id ASC);

CREATE INDEX IF NOT EXISTS idx_orders_cut_requested
  ON orders (cut_requested, status, updated_at DESC);

CREATE TABLE IF NOT EXISTS order_items (
  id TEXT PRIMARY KEY NOT NULL,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL CHECK (sort_order >= 0),
  product_id TEXT NULL REFERENCES products(id),
  product_variant_id TEXT NULL REFERENCES product_variants(id),
  category_name_snapshot TEXT NOT NULL CHECK (length(trim(category_name_snapshot)) > 0),
  product_name_snapshot TEXT NOT NULL CHECK (length(trim(product_name_snapshot)) > 0),
  variant_name_snapshot TEXT NULL,
  description_snapshot TEXT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  listed_unit_price_minor INTEGER NOT NULL CHECK (listed_unit_price_minor >= 0),
  applied_unit_price_minor INTEGER NOT NULL CHECK (applied_unit_price_minor >= 0),
  quantity_discount_per_unit_minor INTEGER NOT NULL CHECK (quantity_discount_per_unit_minor >= 0),
  manual_line_discount_minor INTEGER NOT NULL CHECK (manual_line_discount_minor >= 0),
  gross_minor INTEGER NOT NULL CHECK (gross_minor >= 0),
  quantity_discount_total_minor INTEGER NOT NULL CHECK (quantity_discount_total_minor >= 0),
  manual_line_discount_total_minor INTEGER NOT NULL CHECK (manual_line_discount_total_minor >= 0),
  allocated_general_discount_minor INTEGER NOT NULL CHECK (allocated_general_discount_minor >= 0),
  taxable_minor INTEGER NOT NULL CHECK (taxable_minor >= 0),
  tax_minor INTEGER NOT NULL CHECK (tax_minor >= 0),
  line_total_minor INTEGER NOT NULL CHECK (line_total_minor >= 0),
  is_custom INTEGER NOT NULL CHECK (is_custom IN (0, 1)),
  created_at TEXT NOT NULL,
  UNIQUE (order_id, sort_order)
);

CREATE INDEX IF NOT EXISTS idx_order_items_order_order
  ON order_items (order_id, sort_order ASC);

CREATE TABLE IF NOT EXISTS order_events (
  id TEXT PRIMARY KEY NOT NULL,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('created', 'edited', 'status_changed', 'cut_requested', 'converted')),
  actor TEXT NOT NULL,
  request_id TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  meta TEXT NULL
);

CREATE INDEX IF NOT EXISTS idx_order_events_order_time
  ON order_events (order_id, occurred_at ASC, id ASC);
