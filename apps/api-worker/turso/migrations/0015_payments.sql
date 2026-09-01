-- 0015_payments.sql
-- Modelo server-side de pagos. Aditiva y compatible con 0014_orders.sql.
-- Documentacion: SPECS.md secciones 6, 7.5, 9, 14, 15 y 16.
-- Los metodos de pago viven en la misma migracion para evitar dependencias
-- circulares entre repositorios. Cambios futuros se haran en una migracion
-- aditiva aparte.

CREATE TABLE IF NOT EXISTS payment_methods (
  code TEXT PRIMARY KEY,
  label TEXT NOT NULL CHECK (length(trim(label)) > 0 AND length(label) <= 200),
  currency TEXT NOT NULL CHECK (currency IN ('USD', 'VES')),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  display_order INTEGER NOT NULL DEFAULT 0 CHECK (display_order >= 0)
);

INSERT OR IGNORE INTO payment_methods (code, label, currency, is_active, display_order) VALUES
  ('CASH_USD',  'Efectivo USD',           'USD', 1, 1),
  ('CASH_VES',  'Efectivo Bs.',           'VES', 1, 2),
  ('PAGO_MOVIL', 'Pago móvil',            'VES', 1, 3),
  ('TRANSFER',  'Transferencia bancaria', 'VES', 1, 4),
  ('USDT',      'USDT',                   'USD', 1, 5);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY NOT NULL,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  currency TEXT NOT NULL CHECK (currency IN ('USD', 'VES')),
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  exchange_rate_minor_per_usd INTEGER
    CHECK (
      (currency = 'USD' AND exchange_rate_minor_per_usd IS NULL) OR
      (currency = 'VES' AND exchange_rate_minor_per_usd IS NOT NULL AND exchange_rate_minor_per_usd > 0)
    ),
  payment_method_code TEXT REFERENCES payment_methods(code),
  method_label_snapshot TEXT NOT NULL CHECK (length(trim(method_label_snapshot)) > 0),
  reference TEXT CHECK (reference IS NULL OR length(reference) <= 120),
  note TEXT CHECK (note IS NULL OR length(note) <= 500),
  received_at TEXT NOT NULL,
  received_by TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  idempotency_key TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_payments_order_received
  ON payments (order_id, received_at ASC, id ASC);

CREATE INDEX IF NOT EXISTS idx_payments_received_at
  ON payments (received_at);
