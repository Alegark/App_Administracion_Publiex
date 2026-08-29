-- SET-A2: perfil de empresa y preferencias de documentos.
-- Los binarios y el logo permanecen fuera de Turso. Aqui solo se guarda su
-- referencia cuando R2 se integre en un corte posterior.

CREATE TABLE IF NOT EXISTS company_profile (
  id TEXT PRIMARY KEY NOT NULL CHECK (id = 'default'),
  legal_name TEXT NOT NULL DEFAULT '',
  trade_name TEXT NOT NULL CHECK (length(trim(trade_name)) > 0 AND length(trade_name) <= 300),
  tax_id TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  bank_details TEXT NOT NULL DEFAULT '',
  payment_details TEXT NOT NULL DEFAULT '',
  logo_object_key TEXT NULL,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  updated_at TEXT NOT NULL,
  updated_by TEXT NULL
);

INSERT OR IGNORE INTO company_profile (
  id, legal_name, trade_name, tax_id, phone, email, address, city,
  bank_details, payment_details, logo_object_key, revision, updated_at, updated_by
)
VALUES (
  'default', '',
  COALESCE(
    NULLIF(trim((SELECT value FROM app_settings WHERE key = 'company.name')), ''),
    'Publiex Maracaibo'
  ),
  '', '', '', '', 'Maracaibo', '', '', NULL, 1, CURRENT_TIMESTAMP, NULL
);

ALTER TABLE document_sequences ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
ALTER TABLE document_sequences ADD COLUMN updated_by TEXT NULL;

CREATE TABLE IF NOT EXISTS document_settings (
  id TEXT PRIMARY KEY NOT NULL CHECK (id = 'default'),
  tax_enabled INTEGER NOT NULL DEFAULT 1 CHECK (tax_enabled IN (0, 1)),
  tax_rate_basis_points INTEGER NOT NULL DEFAULT 1600 CHECK (tax_rate_basis_points BETWEEN 0 AND 10000),
  default_payment_method TEXT NOT NULL DEFAULT '',
  default_delivery_note TEXT NOT NULL DEFAULT '',
  default_terms TEXT NOT NULL DEFAULT '',
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  updated_at TEXT NOT NULL,
  updated_by TEXT NULL
);

INSERT OR IGNORE INTO document_settings (
  id, tax_enabled, tax_rate_basis_points, default_payment_method,
  default_delivery_note, default_terms, revision, updated_at, updated_by
)
VALUES ('default', 1, 1600, '', '', '', 1, CURRENT_TIMESTAMP, NULL);
