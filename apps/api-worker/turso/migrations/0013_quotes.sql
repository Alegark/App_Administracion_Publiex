CREATE TABLE IF NOT EXISTS document_sequences (
  document_type TEXT PRIMARY KEY NOT NULL CHECK (document_type IN ('quote', 'order', 'receipt')),
  prefix TEXT NOT NULL DEFAULT '',
  next_value INTEGER NOT NULL CHECK (next_value > 0),
  padding INTEGER NOT NULL DEFAULT 5 CHECK (padding BETWEEN 1 AND 12),
  updated_at TEXT NOT NULL
);

INSERT OR IGNORE INTO document_sequences (document_type, prefix, next_value, padding, updated_at)
VALUES ('quote', '', 1, 5, CURRENT_TIMESTAMP);

CREATE TABLE IF NOT EXISTS quotes (
  id TEXT PRIMARY KEY NOT NULL,
  document_number TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'converted', 'closed')),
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
  payment_terms_snapshot TEXT NULL,
  delivery_terms_snapshot TEXT NULL,
  conditions_snapshot TEXT NULL,
  notes TEXT NULL,
  converted_order_id TEXT NULL UNIQUE,
  closed_at TEXT NULL,
  close_reason TEXT NULL,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  created_by TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (contact_phone_snapshot IS NOT NULL OR contact_email_snapshot IS NOT NULL),
  CHECK (
    (status = 'closed' AND closed_at IS NOT NULL) OR
    (status <> 'closed' AND closed_at IS NULL)
  ),
  CHECK (
    (status = 'converted' AND converted_order_id IS NOT NULL) OR
    (status <> 'converted' AND converted_order_id IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_quotes_status_updated
  ON quotes (status, updated_at DESC, id ASC);

CREATE TABLE IF NOT EXISTS quote_items (
  id TEXT PRIMARY KEY NOT NULL,
  quote_id TEXT NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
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
  UNIQUE (quote_id, sort_order)
);

CREATE INDEX IF NOT EXISTS idx_quote_items_quote_order
  ON quote_items (quote_id, sort_order ASC);

CREATE TABLE IF NOT EXISTS quote_events (
  id TEXT PRIMARY KEY NOT NULL,
  quote_id TEXT NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('created', 'edited', 'closed', 'reopened', 'converted')),
  actor TEXT NOT NULL,
  request_id TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  meta TEXT NULL
);

CREATE INDEX IF NOT EXISTS idx_quote_events_quote_time
  ON quote_events (quote_id, occurred_at ASC, id ASC);
