-- COT-A2: preserve whether a quote was created from the public storefront.
ALTER TABLE quotes ADD COLUMN source TEXT NOT NULL DEFAULT 'admin'
  CHECK (source IN ('admin', 'web'));

CREATE INDEX idx_quotes_source_updated
  ON quotes (source, updated_at DESC, id ASC);
