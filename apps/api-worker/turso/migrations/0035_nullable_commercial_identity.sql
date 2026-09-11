-- COT-A1: una cotizacion o pedido puede quedar guardado sin identidad comercial.
-- La reconstruccion conserva ids, snapshots, lineas, eventos e indices existentes.
PRAGMA foreign_keys = OFF;
BEGIN;

CREATE TABLE quotes__cot_a1 (
  id TEXT PRIMARY KEY NOT NULL,
  document_number TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'converted', 'closed')),
  customer_id TEXT NULL REFERENCES customers(id),
  customer_name_snapshot TEXT NULL CHECK (customer_name_snapshot IS NULL OR length(trim(customer_name_snapshot)) > 0),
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
  CHECK (
    (status = 'closed' AND closed_at IS NOT NULL) OR
    (status <> 'closed' AND closed_at IS NULL)
  ),
  CHECK (
    (status = 'converted' AND converted_order_id IS NOT NULL) OR
    (status <> 'converted' AND converted_order_id IS NULL)
  )
);

INSERT INTO quotes__cot_a1
SELECT id, document_number, status, customer_id, customer_name_snapshot,
       contact_phone_snapshot, contact_email_snapshot, document_snapshot, address_snapshot,
       currency, business_date, expires_at, items_subtotal_minor, general_discount_minor,
       tax_enabled, tax_rate_basis_points, tax_minor, total_minor, payment_terms_snapshot,
       delivery_terms_snapshot, conditions_snapshot, notes, converted_order_id, closed_at,
       close_reason, revision, created_by, updated_by, created_at, updated_at
FROM quotes;
DROP TABLE quotes;
ALTER TABLE quotes__cot_a1 RENAME TO quotes;

CREATE INDEX idx_quotes_status_updated
  ON quotes (status, updated_at DESC, id ASC);

CREATE TABLE orders__cot_a1 (
  id TEXT PRIMARY KEY NOT NULL,
  document_number TEXT NOT NULL UNIQUE,
  source_quote_id TEXT NULL UNIQUE REFERENCES quotes(id),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done', 'delivered')),
  cut_requested INTEGER NOT NULL DEFAULT 0 CHECK (cut_requested IN (0, 1)),
  customer_id TEXT NULL REFERENCES customers(id),
  customer_name_snapshot TEXT NULL CHECK (customer_name_snapshot IS NULL OR length(trim(customer_name_snapshot)) > 0),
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
  CHECK (cut_requested = 0 OR status = 'pending'),
  CHECK (paid_minor <= total_minor),
  CHECK (balance_minor = total_minor - paid_minor)
);

INSERT INTO orders__cot_a1
SELECT id, document_number, source_quote_id, status, cut_requested, customer_id,
       customer_name_snapshot, contact_phone_snapshot, contact_email_snapshot,
       document_snapshot, address_snapshot, currency, business_date, expires_at,
       items_subtotal_minor, general_discount_minor, tax_enabled, tax_rate_basis_points,
       tax_minor, total_minor, paid_minor, balance_minor, payment_terms_snapshot,
       delivery_terms_snapshot, conditions_snapshot, notes, revision, created_by, updated_by,
       created_at, updated_at
FROM orders;
DROP TABLE orders;
ALTER TABLE orders__cot_a1 RENAME TO orders;

CREATE INDEX idx_orders_status_updated
  ON orders (status, updated_at DESC, id ASC);
CREATE INDEX idx_orders_cut_requested
  ON orders (cut_requested, status, updated_at DESC);

CREATE TABLE receipts__cot_a1 (
  id TEXT PRIMARY KEY NOT NULL,
  document_number TEXT NOT NULL UNIQUE,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  order_document_number TEXT NOT NULL,
  order_status TEXT NOT NULL CHECK (order_status IN ('pending', 'done', 'delivered')),
  customer_id TEXT NULL,
  customer_name_snapshot TEXT NULL CHECK (customer_name_snapshot IS NULL OR length(trim(customer_name_snapshot)) > 0),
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

INSERT INTO receipts__cot_a1
SELECT id, document_number, order_id, order_document_number, order_status, customer_id,
       customer_name_snapshot, contact_phone_snapshot, contact_email_snapshot,
       document_snapshot, address_snapshot, currency, business_date, items_subtotal_minor,
       general_discount_minor, tax_enabled, tax_rate_basis_points, tax_minor, total_minor,
       paid_minor, balance_minor, generated_for_payment_id, supersedes_receipt_id, created_by,
       created_at
FROM receipts;
DROP TABLE receipts;
ALTER TABLE receipts__cot_a1 RENAME TO receipts;

CREATE INDEX idx_receipts_order_created
  ON receipts (order_id, created_at DESC, id DESC);

COMMIT;
PRAGMA foreign_keys = ON;
