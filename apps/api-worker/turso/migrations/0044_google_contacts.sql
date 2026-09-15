-- Réplica mínima y bandeja de revisión para Google Contacts.
-- No guarda respuestas crudas de People API, fotos, notas ni credenciales en
-- claro. La única escritura hacia clientes ocurre tras una confirmación.

CREATE TABLE IF NOT EXISTS google_contact_connections (
  id TEXT PRIMARY KEY NOT NULL,
  provider TEXT NOT NULL DEFAULT 'google_people' CHECK (provider = 'google_people'),
  google_subject_hash TEXT NULL,
  account_email_masked TEXT NULL,
  status TEXT NOT NULL DEFAULT 'disconnected'
    CHECK (status IN ('disconnected', 'ready', 'reauthorization_required', 'error')),
  encrypted_refresh_token TEXT NULL,
  token_iv TEXT NULL,
  token_key_version INTEGER NOT NULL DEFAULT 1 CHECK (token_key_version >= 1),
  granted_scopes TEXT NOT NULL DEFAULT '[]',
  source_group_resource_name TEXT NULL,
  sync_token TEXT NULL,
  sync_parameters_version TEXT NOT NULL DEFAULT 'v1',
  last_attempt_at TEXT NULL,
  last_success_at TEXT NULL,
  next_eligible_at TEXT NULL,
  last_error_code TEXT NULL,
  lease_owner TEXT NULL,
  lease_expires_at TEXT NULL,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  created_by_subject TEXT NOT NULL,
  updated_by_subject TEXT NOT NULL,
  UNIQUE (provider)
);

CREATE INDEX IF NOT EXISTS idx_google_contact_connections_schedule
  ON google_contact_connections (status, next_eligible_at);
CREATE INDEX IF NOT EXISTS idx_google_contact_connections_lease
  ON google_contact_connections (lease_expires_at);

CREATE TABLE IF NOT EXISTS google_contact_oauth_states (
  state_hash TEXT PRIMARY KEY NOT NULL CHECK (length(state_hash) = 64),
  access_sub TEXT NOT NULL CHECK (length(trim(access_sub)) > 0),
  session_hash TEXT NULL CHECK (session_hash IS NULL OR length(session_hash) = 64),
  redirect_uri TEXT NOT NULL CHECK (length(trim(redirect_uri)) > 0),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  consumed_at TEXT NULL
);

CREATE INDEX IF NOT EXISTS idx_google_contact_oauth_states_expiry
  ON google_contact_oauth_states (expires_at, consumed_at);

CREATE TABLE IF NOT EXISTS google_contact_records (
  id TEXT PRIMARY KEY NOT NULL,
  connection_id TEXT NOT NULL,
  resource_name TEXT NOT NULL,
  previous_resource_name TEXT NULL,
  source_etag TEXT NULL,
  source_updated_at TEXT NULL,
  source_deleted_at TEXT NULL,
  source_display_name TEXT NULL,
  normalized_display_name TEXT NULL,
  primary_email TEXT NULL,
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  last_sync_run_id TEXT NULL,
  FOREIGN KEY (connection_id) REFERENCES google_contact_connections (id) ON DELETE RESTRICT,
  UNIQUE (connection_id, resource_name)
);

CREATE INDEX IF NOT EXISTS idx_google_contact_records_connection_updated
  ON google_contact_records (connection_id, source_updated_at, id);
CREATE INDEX IF NOT EXISTS idx_google_contact_records_previous_resource
  ON google_contact_records (connection_id, previous_resource_name);

CREATE TABLE IF NOT EXISTS google_contact_phones (
  id TEXT PRIMARY KEY NOT NULL,
  record_id TEXT NOT NULL,
  source_value TEXT NOT NULL,
  canonical_e164 TEXT NULL,
  source_primary INTEGER NOT NULL DEFAULT 0 CHECK (source_primary IN (0, 1)),
  type TEXT NULL,
  normalization_status TEXT NOT NULL
    CHECK (normalization_status IN ('valid', 'ambiguous', 'invalid')),
  FOREIGN KEY (record_id) REFERENCES google_contact_records (id) ON DELETE CASCADE,
  UNIQUE (record_id, source_value)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_google_contact_phones_record_canonical
  ON google_contact_phones (record_id, canonical_e164)
  WHERE canonical_e164 IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_google_contact_phones_canonical
  ON google_contact_phones (canonical_e164);

CREATE TABLE IF NOT EXISTS google_contact_customer_links (
  id TEXT PRIMARY KEY NOT NULL,
  connection_id TEXT NOT NULL,
  contact_record_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  chosen_phone TEXT NULL,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'source_deleted', 'detached')),
  linked_at TEXT NOT NULL,
  linked_by TEXT NOT NULL,
  last_applied_name TEXT NULL,
  last_applied_phone TEXT NULL,
  last_applied_email TEXT NULL,
  last_applied_whatsapp_available INTEGER NOT NULL DEFAULT 0
    CHECK (last_applied_whatsapp_available IN (0, 1)),
  FOREIGN KEY (connection_id) REFERENCES google_contact_connections (id) ON DELETE RESTRICT,
  FOREIGN KEY (contact_record_id) REFERENCES google_contact_records (id) ON DELETE RESTRICT,
  FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE RESTRICT,
  UNIQUE (connection_id, contact_record_id),
  UNIQUE (connection_id, customer_id)
);

CREATE INDEX IF NOT EXISTS idx_google_contact_links_customer
  ON google_contact_customer_links (customer_id, status);

CREATE TABLE IF NOT EXISTS google_contact_sync_runs (
  id TEXT PRIMARY KEY NOT NULL,
  connection_id TEXT NOT NULL,
  trigger TEXT NOT NULL CHECK (trigger IN ('manual', 'scheduled')),
  status TEXT NOT NULL
    CHECK (status IN ('running', 'ready_for_review', 'no_changes', 'failed', 'cancelled')),
  cursor_before TEXT NULL,
  cursor_after TEXT NULL,
  contacts_seen INTEGER NOT NULL DEFAULT 0 CHECK (contacts_seen >= 0),
  contacts_allowed INTEGER NOT NULL DEFAULT 0 CHECK (contacts_allowed >= 0),
  proposals_created INTEGER NOT NULL DEFAULT 0 CHECK (proposals_created >= 0),
  proposals_superseded INTEGER NOT NULL DEFAULT 0 CHECK (proposals_superseded >= 0),
  invalid_count INTEGER NOT NULL DEFAULT 0 CHECK (invalid_count >= 0),
  conflict_count INTEGER NOT NULL DEFAULT 0 CHECK (conflict_count >= 0),
  started_at TEXT NOT NULL,
  completed_at TEXT NULL,
  last_error_code TEXT NULL,
  actor_subject TEXT NOT NULL,
  request_id TEXT NOT NULL,
  FOREIGN KEY (connection_id) REFERENCES google_contact_connections (id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_google_contact_sync_runs_connection_started
  ON google_contact_sync_runs (connection_id, started_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS google_contact_proposals (
  id TEXT PRIMARY KEY NOT NULL,
  run_id TEXT NOT NULL,
  contact_record_id TEXT NOT NULL,
  resource_name TEXT NOT NULL,
  previous_resource_name TEXT NULL,
  source_display_name TEXT NULL,
  normalized_display_name TEXT NULL,
  source_email TEXT NULL,
  source_etag TEXT NULL,
  source_updated_at TEXT NULL,
  source_deleted_at TEXT NULL,
  phones_json TEXT NOT NULL DEFAULT '[]',
  action TEXT NOT NULL
    CHECK (action IN ('create_customer', 'link_customer', 'update_customer', 'mark_source_deleted', 'ignore')),
  classification TEXT NOT NULL
    CHECK (classification IN ('new', 'exact_phone', 'exact_email', 'duplicate_source', 'local_conflict', 'invalid')),
  candidate_customer_id TEXT NULL,
  candidate_customer_name TEXT NULL,
  candidate_customer_revision INTEGER NULL,
  proposed_type TEXT NOT NULL CHECK (proposed_type IN ('persona', 'empresa')),
  proposed_name TEXT NULL,
  proposed_legal_name TEXT NULL,
  proposed_trade_name TEXT NULL,
  proposed_email TEXT NULL,
  proposed_phone TEXT NULL,
  proposed_whatsapp_available INTEGER NOT NULL DEFAULT 0
    CHECK (proposed_whatsapp_available IN (0, 1)),
  conflicting_fields_json TEXT NOT NULL DEFAULT '[]',
  decision TEXT NOT NULL DEFAULT 'pending'
    CHECK (decision IN ('pending', 'accepted', 'rejected', 'superseded')),
  decided_by TEXT NULL,
  decided_at TEXT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (run_id) REFERENCES google_contact_sync_runs (id) ON DELETE CASCADE,
  FOREIGN KEY (contact_record_id) REFERENCES google_contact_records (id) ON DELETE RESTRICT,
  FOREIGN KEY (candidate_customer_id) REFERENCES customers (id) ON DELETE RESTRICT,
  UNIQUE (run_id, contact_record_id)
);

CREATE INDEX IF NOT EXISTS idx_google_contact_proposals_review
  ON google_contact_proposals (decision, classification, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_google_contact_proposals_record_pending
  ON google_contact_proposals (contact_record_id, decision);

-- El permiso se concede inicialmente solo al rol propietario. Los usuarios
-- adicionales requieren una decisión posterior sobre el directorio Auth0.
INSERT OR IGNORE INTO permissions
  (code, description, created_at, updated_at)
VALUES
  ('customers.contacts.manage', 'Conectar y revisar contactos de Google', '2026-09-15T00:00:00.000Z', '2026-09-15T00:00:00.000Z');

INSERT OR IGNORE INTO role_permissions
  (role_code, permission_code, assigned_at, assigned_by_subject)
VALUES
  ('owner_admin', 'customers.contacts.manage', '2026-09-15T00:00:00.000Z', 'system:migration');
