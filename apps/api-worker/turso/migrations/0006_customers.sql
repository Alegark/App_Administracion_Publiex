CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('persona', 'empresa')),
  name TEXT NULL,
  legal_name TEXT NULL,
  trade_name TEXT NULL,
  document_type TEXT NULL CHECK (document_type IN ('cedula', 'rif')),
  document_number TEXT NULL,
  phone TEXT NULL,
  whatsapp_phone TEXT NULL,
  email TEXT NULL,
  address TEXT NULL,
  city TEXT NULL,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  deleted_at TEXT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
