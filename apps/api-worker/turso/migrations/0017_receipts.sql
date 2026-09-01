-- 0017_receipts.sql
-- Recibos privados emitidos desde el snapshot inmutable del pedido.
-- No guarda binarios: los archivos y su selección de imagen pertenecen a R2
-- en una fase posterior. Esta migración solo conserva datos necesarios para
-- reconstruir el documento sin consultar precios actuales.

INSERT OR IGNORE INTO document_sequences (document_type, prefix, next_value, padding, updated_at)
VALUES ('receipt', '', 1, 5, CURRENT_TIMESTAMP);

CREATE TABLE IF NOT EXISTS receipts (
  id TEXT PRIMARY KEY NOT NULL,
  document_number TEXT NOT NULL UNIQUE,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  order_document_number TEXT NOT NULL,
  order_status TEXT NOT NULL CHECK (order_status IN ('pending', 'done', 'delivered')),
  customer_id TEXT NULL,
  customer_name_snapshot TEXT NOT NULL CHECK (length(trim(customer_name_snapshot)) > 0),
  contact_phone_snapshot TEXT NULL,
  contact_email_snapshot TEXT NULL,
  document_snapshot TEXT NULL,
  address_snapshot TEXT NULL,
  currency TEXT NOT NULL CHECK (currency = 'USD'),
  business_date TEXT NOT NULL,
  items_subtotal_minor INTEGER NOT NULL CHECK (items_subtotal_minor >= 0),
  general_discount_minor INTEGER NOT NULL CHECK (general_discount_minor >= 0),
  tax_enabled INTEGER NOT NULL CHECK (tax_enabled IN (0, 1)),
  tax_rate_basis_points INTEGER NOT NULL CHECK (tax_rate_basis_points BETWEEN 0 AND 10000),
  tax_minor INTEGER NOT NULL CHECK (tax_minor >= 0),
  total_minor INTEGER NOT NULL CHECK (total_minor >= 0),
  paid_minor INTEGER NOT NULL CHECK (paid_minor >= 0),
  balance_minor INTEGER NOT NULL CHECK (balance_minor >= 0),
  generated_for_payment_id TEXT NULL REFERENCES payments(id) ON DELETE RESTRICT,
  supersedes_receipt_id TEXT NULL REFERENCES receipts(id) ON DELETE RESTRICT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  CHECK (paid_minor <= total_minor),
  CHECK (balance_minor = total_minor - paid_minor)
);

CREATE INDEX IF NOT EXISTS idx_receipts_order_created
  ON receipts (order_id, created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS receipt_items (
  id TEXT PRIMARY KEY NOT NULL,
  receipt_id TEXT NOT NULL REFERENCES receipts(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL CHECK (sort_order >= 0),
  category_name_snapshot TEXT NOT NULL CHECK (length(trim(category_name_snapshot)) > 0),
  product_name_snapshot TEXT NOT NULL CHECK (length(trim(product_name_snapshot)) > 0),
  variant_name_snapshot TEXT NULL,
  description_snapshot TEXT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_minor INTEGER NOT NULL CHECK (unit_price_minor >= 0),
  discount_minor INTEGER NOT NULL CHECK (discount_minor >= 0),
  line_total_minor INTEGER NOT NULL CHECK (line_total_minor >= 0),
  UNIQUE (receipt_id, sort_order)
);

CREATE INDEX IF NOT EXISTS idx_receipt_items_receipt_order
  ON receipt_items (receipt_id, sort_order ASC);
