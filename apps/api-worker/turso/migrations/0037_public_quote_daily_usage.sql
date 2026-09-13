-- COT-A2: cuota diaria de cotizaciones creadas desde el catálogo público.
-- La base de cada entorno mantiene su propia ventana UTC y no guarda IP ni PII.
CREATE TABLE IF NOT EXISTS public_quote_daily_usage (
  business_date TEXT PRIMARY KEY NOT NULL,
  creation_count INTEGER NOT NULL DEFAULT 0 CHECK (creation_count BETWEEN 0 AND 100),
  updated_at TEXT NOT NULL
);
