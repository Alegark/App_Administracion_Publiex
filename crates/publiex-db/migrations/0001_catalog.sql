PRAGMA foreign_keys = ON;

CREATE TABLE schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL
) STRICT;

CREATE TABLE import_runs (
    id TEXT PRIMARY KEY,
    source_provider TEXT NOT NULL,
    source_project_id TEXT NOT NULL,
    source_captured_at TEXT NOT NULL,
    source_manifest_sha256 TEXT NOT NULL,
    imported_at TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('completed', 'failed'))
) STRICT;

CREATE TABLE categories (
    id TEXT PRIMARY KEY,
    legacy_id INTEGER,
    name TEXT NOT NULL,
    slug TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
) STRICT;

CREATE UNIQUE INDEX categories_legacy_id_uidx ON categories(legacy_id);
CREATE UNIQUE INDEX categories_slug_uidx ON categories(slug);

CREATE TABLE products (
    id TEXT PRIMARY KEY,
    legacy_id INTEGER,
    category_id TEXT NOT NULL REFERENCES categories(id),
    name TEXT NOT NULL,
    slug TEXT NOT NULL,
    description TEXT,
    base_price_minor_usd INTEGER NOT NULL CHECK (base_price_minor_usd >= 0),
    lead_time_min_days INTEGER CHECK (lead_time_min_days IS NULL OR lead_time_min_days >= 0),
    lead_time_max_days INTEGER CHECK (lead_time_max_days IS NULL OR lead_time_max_days >= 0),
    lead_time_basis TEXT NOT NULL DEFAULT 'unspecified'
        CHECK (lead_time_basis IN ('calendar_days', 'business_days', 'unspecified')),
    lead_time_note TEXT,
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    is_web_visible INTEGER NOT NULL DEFAULT 1 CHECK (is_web_visible IN (0, 1)),
    web_available_quantity INTEGER CHECK (web_available_quantity IS NULL OR web_available_quantity >= 0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
) STRICT;

CREATE UNIQUE INDEX products_legacy_id_uidx ON products(legacy_id);
CREATE UNIQUE INDEX products_slug_uidx ON products(slug);
CREATE INDEX products_category_id_idx ON products(category_id);
CREATE INDEX products_web_visibility_idx ON products(is_active, is_web_visible);

CREATE TABLE product_variants (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    sort_order INTEGER NOT NULL CHECK (sort_order > 0),
    name TEXT NOT NULL,
    price_minor_usd INTEGER NOT NULL CHECK (price_minor_usd >= 0),
    measurements_text TEXT,
    acrylic_thickness_mm INTEGER CHECK (acrylic_thickness_mm IS NULL OR acrylic_thickness_mm >= 0),
    acrylic_color TEXT,
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1))
) STRICT;

CREATE UNIQUE INDEX product_variants_product_sort_uidx
    ON product_variants(product_id, sort_order);
CREATE INDEX product_variants_product_id_idx ON product_variants(product_id);

CREATE TABLE product_images (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    sort_order INTEGER NOT NULL CHECK (sort_order > 0),
    legacy_source_url TEXT,
    local_path TEXT,
    remote_url TEXT,
    storage_key TEXT,
    alt_text TEXT,
    mime_type TEXT,
    byte_size INTEGER CHECK (byte_size IS NULL OR byte_size >= 0),
    source_etag TEXT,
    sync_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (sync_status IN ('local', 'pending', 'synced', 'error'))
) STRICT;

CREATE UNIQUE INDEX product_images_product_sort_uidx
    ON product_images(product_id, sort_order);
CREATE INDEX product_images_product_id_idx ON product_images(product_id);

CREATE TABLE product_keywords (
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    sort_order INTEGER NOT NULL CHECK (sort_order > 0),
    value TEXT NOT NULL,
    normalized_value TEXT NOT NULL,
    PRIMARY KEY(product_id, sort_order)
) STRICT, WITHOUT ROWID;

CREATE UNIQUE INDEX product_keywords_product_value_uidx
    ON product_keywords(product_id, normalized_value);

CREATE TABLE quantity_discounts (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    sort_order INTEGER NOT NULL CHECK (sort_order > 0),
    minimum_quantity INTEGER NOT NULL CHECK (minimum_quantity > 0),
    amount_off_minor_usd INTEGER NOT NULL CHECK (amount_off_minor_usd >= 0),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1))
) STRICT;

CREATE UNIQUE INDEX quantity_discounts_product_sort_uidx
    ON quantity_discounts(product_id, sort_order);
CREATE UNIQUE INDEX quantity_discounts_product_minimum_uidx
    ON quantity_discounts(product_id, minimum_quantity);
CREATE INDEX quantity_discounts_product_id_idx ON quantity_discounts(product_id);

CREATE TABLE exchange_rates (
    id TEXT PRIMARY KEY,
    legacy_id INTEGER,
    key TEXT NOT NULL,
    rate_bs_per_usd_minor4 INTEGER NOT NULL CHECK (rate_bs_per_usd_minor4 >= 0),
    updated_at TEXT NOT NULL
) STRICT;

CREATE UNIQUE INDEX exchange_rates_legacy_id_uidx ON exchange_rates(legacy_id);
CREATE UNIQUE INDEX exchange_rates_key_uidx ON exchange_rates(key);

CREATE TABLE banners (
    id TEXT PRIMARY KEY,
    legacy_id INTEGER,
    product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
    storage_key TEXT NOT NULL,
    image_url TEXT,
    position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL
) STRICT;

CREATE UNIQUE INDEX banners_legacy_id_uidx ON banners(legacy_id);
CREATE UNIQUE INDEX banners_storage_key_uidx ON banners(storage_key);
CREATE INDEX banners_product_id_idx ON banners(product_id);

INSERT INTO schema_migrations(version, name, applied_at)
VALUES (1, 'catalog', CURRENT_TIMESTAMP);
