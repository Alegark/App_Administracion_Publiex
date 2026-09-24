-- COT-A3: deduplicacion comercial por navegador y huella de carrito.
-- Solo se persisten hashes pseudonimos, nunca cookie, IP, User-Agent ni PII.
CREATE TABLE IF NOT EXISTS public_quote_duplicate_guards (
  visitor_hash TEXT NOT NULL CHECK (length(visitor_hash) = 64),
  fingerprint_hash TEXT NOT NULL CHECK (length(fingerprint_hash) = 64),
  quote_id TEXT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  result_json TEXT NULL CHECK (result_json IS NULL OR length(result_json) <= 65536),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  PRIMARY KEY (visitor_hash, fingerprint_hash),
  CHECK (
    (quote_id IS NULL AND result_json IS NULL)
    OR
    (quote_id IS NOT NULL AND result_json IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_public_quote_duplicate_guards_expires
  ON public_quote_duplicate_guards (expires_at ASC);
