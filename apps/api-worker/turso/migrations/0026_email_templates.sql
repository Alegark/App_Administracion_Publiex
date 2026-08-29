-- MKT-A5: plantillas reutilizables de correo, sin proveedor ni envío.
CREATE TABLE IF NOT EXISTS email_templates (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 160),
  subject_template TEXT NOT NULL CHECK (length(trim(subject_template)) BETWEEN 1 AND 200),
  body_template TEXT NOT NULL CHECK (length(trim(body_template)) BETWEEN 1 AND 20000),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  archived_at TEXT NULL
);

CREATE INDEX IF NOT EXISTS idx_email_templates_active_updated
  ON email_templates (archived_at, is_active DESC, updated_at DESC, id ASC);
