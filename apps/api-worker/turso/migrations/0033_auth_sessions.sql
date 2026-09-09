-- Sesiones opacas del BFF Auth0. Nunca se guardan contraseñas ni tokens.
CREATE TABLE IF NOT EXISTS auth_sessions (
  session_hash TEXT PRIMARY KEY NOT NULL CHECK (length(session_hash) = 64),
  provider TEXT NOT NULL DEFAULT 'auth0' CHECK (provider = 'auth0'),
  provider_subject TEXT NOT NULL CHECK (length(trim(provider_subject)) > 0),
  email_snapshot TEXT NOT NULL CHECK (length(trim(email_snapshot)) > 0),
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) > 0),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  revoked_at TEXT NULL
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_subject
  ON auth_sessions (provider, provider_subject, revoked_at);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_expiry
  ON auth_sessions (expires_at, revoked_at);
