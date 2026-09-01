-- Idempotencia por ambito + clave. Repetir la misma clave con otro hash
-- debe producir conflicto de revision.
CREATE TABLE IF NOT EXISTS idempotency_keys (
  scope TEXT NOT NULL,
  key TEXT NOT NULL,
  actor_subject TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  status TEXT NOT NULL,
  result_json TEXT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (scope, key)
);
