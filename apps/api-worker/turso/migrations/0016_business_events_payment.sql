-- Eventos comerciales del corte F5-B2a.
-- El conjunto cerrado se ampliara mediante una migracion aditiva futura.
CREATE TABLE IF NOT EXISTS business_events (
  id TEXT PRIMARY KEY NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('payment.recorded', 'payment.exceeds_balance')),
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  actor_subject TEXT NOT NULL,
  request_id TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  payload_json TEXT NULL
);

CREATE INDEX IF NOT EXISTS idx_business_events_type_time
  ON business_events (event_type, occurred_at ASC, id ASC);
