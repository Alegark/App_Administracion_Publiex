-- SET-A3: umbrales de recordatorio y administración segura de métodos/cuentas.
-- Las cuentas solo contienen texto visible para el operador. No se guardan
-- tokens, contraseñas, claves privadas ni credenciales de proveedores.

CREATE TABLE IF NOT EXISTS reminder_settings (
  id TEXT PRIMARY KEY NOT NULL CHECK (id = 'default'),
  order_done_not_delivered_days INTEGER NOT NULL DEFAULT 3
    CHECK (order_done_not_delivered_days BETWEEN 1 AND 3650),
  quote_review_days INTEGER NOT NULL DEFAULT 3
    CHECK (quote_review_days BETWEEN 1 AND 3650),
  inactive_customer_months INTEGER NOT NULL DEFAULT 6
    CHECK (inactive_customer_months BETWEEN 1 AND 120),
  email_after_done_enabled INTEGER NOT NULL DEFAULT 0
    CHECK (email_after_done_enabled IN (0, 1)),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  updated_at TEXT NOT NULL,
  updated_by TEXT NULL
);

INSERT OR IGNORE INTO reminder_settings (
  id, order_done_not_delivered_days, quote_review_days, inactive_customer_months,
  email_after_done_enabled, revision, updated_at, updated_by
)
VALUES ('default', 3, 3, 6, 0, 1, CURRENT_TIMESTAMP, NULL);

-- Companion table: payment_methods conserva su código y su forma histórica.
-- La revisión permite edición optimista sin modificar el snapshot de pagos.
CREATE TABLE IF NOT EXISTS payment_method_settings (
  code TEXT PRIMARY KEY NOT NULL REFERENCES payment_methods(code) ON DELETE RESTRICT,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  updated_at TEXT NOT NULL,
  updated_by TEXT NULL
);

INSERT OR IGNORE INTO payment_method_settings (code, revision, updated_at, updated_by)
SELECT code, 1, CURRENT_TIMESTAMP, NULL FROM payment_methods;

CREATE TABLE IF NOT EXISTS payment_method_accounts (
  id TEXT PRIMARY KEY NOT NULL,
  method_code TEXT NOT NULL REFERENCES payment_methods(code) ON DELETE RESTRICT,
  label TEXT NOT NULL CHECK (length(trim(label)) > 0 AND length(label) <= 200),
  details TEXT NOT NULL CHECK (length(trim(details)) > 0 AND length(details) <= 1000),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  display_order INTEGER NOT NULL DEFAULT 0 CHECK (display_order >= 0),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  updated_by TEXT NULL
);

CREATE INDEX IF NOT EXISTS idx_payment_method_accounts_method_order
  ON payment_method_accounts (method_code, is_active DESC, display_order ASC, id ASC);
