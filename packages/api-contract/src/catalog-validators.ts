import { normalizeCategorySlug, normalizeProductSlug } from "./category-slug";
import { isMillimeters } from "./catalog-thickness";

export const CATALOG_ENDPOINT = "/api/v1/catalog" as const;
export const CATALOG_CATEGORIES_ENDPOINT = `${CATALOG_ENDPOINT}/categories` as const;
export const CATALOG_PRODUCTS_ENDPOINT = `${CATALOG_ENDPOINT}/products` as const;
export const CATALOG_EXCHANGE_RATE_ENDPOINT = `${CATALOG_ENDPOINT}/exchange-rate` as const;
export const CATALOG_BANNERS_ENDPOINT = `${CATALOG_ENDPOINT}/banners` as const;

export const CATALOG_LIMITS = {
  query: 100,
  category: 200,
  max_page_size: 50,
  max_collection: 50,
  max_url: 1000,
  max_text: 4000,
} as const;

export type CatalogLeadTimeBasis = "calendar_days" | "business_days" | "unspecified";

export interface CatalogCategory {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
}

/** Public banner metadata; internal ids, revisions and R2 keys are omitted. */
export interface CatalogBanner {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string | null;
  readonly product_slug: string | null;
  readonly product_name: string | null;
  readonly link_url: string | null;
  readonly position: number;
  /** Null until a controlled R2 public URL is configured. */
  readonly image_url: string | null;
}

export interface CatalogProductSummary {
  readonly id: string;
  readonly category_id: string;
  readonly category_name: string;
  readonly category_slug: string;
  readonly name: string;
  readonly slug: string;
  readonly base_price_minor_usd: number;
  readonly web_available_quantity: number | null;
  readonly lead_time_min_days: number | null;
  readonly lead_time_max_days: number | null;
  readonly lead_time_basis: CatalogLeadTimeBasis;
  readonly lead_time_note: string | null;
  readonly variant_count: number;
  /** Null until the R2 public URL policy is enabled. */
  readonly cover_image_url: string | null;
}

export interface CatalogProductVariant {
  readonly id: string;
  readonly name: string;
  readonly price_minor_usd: number;
  readonly measurements_text: string | null;
  readonly acrylic_thickness_mm: number | null;
  readonly acrylic_color: string | null;
}

export interface CatalogQuantityDiscount {
  readonly id: string;
  readonly minimum_quantity: number;
  readonly amount_off_minor_usd: number;
}

export interface CatalogProductImage {
  readonly id: string;
  readonly alt_text: string | null;
  readonly position: number;
  readonly is_cover: boolean;
  /** Null until a controlled R2 delivery URL is configured. */
  readonly url: string | null;
}

export interface CatalogProductDetail {
  readonly id: string;
  readonly category_id: string;
  readonly category_name: string;
  readonly category_slug: string;
  readonly name: string;
  readonly slug: string;
  readonly description: string | null;
  readonly base_price_minor_usd: number;
  readonly web_available_quantity: number | null;
  readonly lead_time_min_days: number | null;
  readonly lead_time_max_days: number | null;
  readonly lead_time_basis: CatalogLeadTimeBasis;
  readonly lead_time_note: string | null;
  readonly variants: readonly CatalogProductVariant[];
  readonly quantity_discounts: readonly CatalogQuantityDiscount[];
  readonly images: readonly CatalogProductImage[];
}

export interface CatalogProductListQuery {
  readonly q?: string;
  readonly category?: string;
  readonly limit: number;
  readonly offset: number;
}

export interface CatalogCategoryListResponse {
  readonly categories: readonly CatalogCategory[];
  readonly request_id: string;
}

export interface CatalogBannerListResponse {
  readonly banners: readonly CatalogBanner[];
  readonly request_id: string;
}

export interface CatalogProductListResponse {
  readonly products: readonly CatalogProductSummary[];
  readonly total: number;
  readonly limit: number;
  readonly offset: number;
  readonly request_id: string;
}

export interface CatalogProductResponse {
  readonly product: CatalogProductDetail;
  readonly request_id: string;
}

export interface CatalogExchangeRate {
  /** VES/BsF minor units per USD (10050 means 100.50 BsF). */
  readonly ves_minor_per_usd: number;
  readonly effective_at: string;
}

export interface CatalogExchangeRateResponse {
  readonly rate: CatalogExchangeRate | null;
  readonly request_id: string;
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const allowed = new Set(keys);
  return Object.keys(value).every((key) => allowed.has(key));
}

function text(value: unknown, maxLength: number, required = true): value is string {
  return (
    typeof value === "string" && value.length <= maxLength && (!required || value.trim().length > 0)
  );
}

function nullableText(value: unknown, maxLength: number): value is string | null {
  return value === null || text(value, maxLength);
}

function safeInteger(value: unknown, minimum = 0): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= minimum;
}

function nullableInteger(value: unknown): value is number | null {
  return value === null || safeInteger(value);
}

function leadTimeBasis(value: unknown): value is CatalogLeadTimeBasis {
  return value === "calendar_days" || value === "business_days" || value === "unspecified";
}

function category(value: unknown): value is CatalogCategory {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, ["id", "name", "slug"]) &&
    text(candidate.id, 200) &&
    text(candidate.name, 200) &&
    text(candidate.slug, 200) &&
    normalizeCategorySlug(candidate.slug) === candidate.slug,
  );
}

function publicLink(value: unknown): value is string | null {
  if (value === null) return true;
  if (!text(value, CATALOG_LIMITS.max_url)) return false;
  const candidate = value.trim();
  if (candidate.startsWith("/") && !candidate.startsWith("//")) return true;
  try {
    return new URL(candidate).protocol === "https:";
  } catch {
    return false;
  }
}

function banner(value: unknown): value is CatalogBanner {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, [
      "id",
      "title",
      "subtitle",
      "product_slug",
      "product_name",
      "link_url",
      "position",
      "image_url",
    ]) &&
    text(candidate.id, 200) &&
    text(candidate.title, 160) &&
    nullableText(candidate.subtitle, 300) &&
    (candidate.product_slug === null ||
      (text(candidate.product_slug, 200) &&
        normalizeProductSlug(candidate.product_slug) === candidate.product_slug)) &&
    nullableText(candidate.product_name, 200) &&
    publicLink(candidate.link_url) &&
    safeInteger(candidate.position) &&
    (candidate.image_url === null || text(candidate.image_url, CATALOG_LIMITS.max_url)),
  );
}

function summary(value: unknown): value is CatalogProductSummary {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, [
      "id",
      "category_id",
      "category_name",
      "category_slug",
      "name",
      "slug",
      "base_price_minor_usd",
      "web_available_quantity",
      "lead_time_min_days",
      "lead_time_max_days",
      "lead_time_basis",
      "lead_time_note",
      "variant_count",
      "cover_image_url",
    ]) &&
    text(candidate.id, 200) &&
    text(candidate.category_id, 200) &&
    text(candidate.category_name, 200) &&
    text(candidate.category_slug, 200) &&
    normalizeCategorySlug(candidate.category_slug) === candidate.category_slug &&
    text(candidate.name, 200) &&
    text(candidate.slug, 200) &&
    normalizeProductSlug(candidate.slug) === candidate.slug &&
    safeInteger(candidate.base_price_minor_usd) &&
    nullableInteger(candidate.web_available_quantity) &&
    nullableInteger(candidate.lead_time_min_days) &&
    nullableInteger(candidate.lead_time_max_days) &&
    leadTimeBasis(candidate.lead_time_basis) &&
    nullableText(candidate.lead_time_note, 500) &&
    safeInteger(candidate.variant_count) &&
    (candidate.cover_image_url === null || text(candidate.cover_image_url, CATALOG_LIMITS.max_url)),
  );
}

function variant(value: unknown): value is CatalogProductVariant {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, [
      "id",
      "name",
      "price_minor_usd",
      "measurements_text",
      "acrylic_thickness_mm",
      "acrylic_color",
    ]) &&
    text(candidate.id, 200) &&
    text(candidate.name, 200) &&
    safeInteger(candidate.price_minor_usd) &&
    nullableText(candidate.measurements_text, 500) &&
    (candidate.acrylic_thickness_mm === null || isMillimeters(candidate.acrylic_thickness_mm)) &&
    nullableText(candidate.acrylic_color, 100),
  );
}

function quantityDiscount(value: unknown): value is CatalogQuantityDiscount {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, ["id", "minimum_quantity", "amount_off_minor_usd"]) &&
    text(candidate.id, 200) &&
    safeInteger(candidate.minimum_quantity, 1) &&
    safeInteger(candidate.amount_off_minor_usd),
  );
}

function image(value: unknown): value is CatalogProductImage {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, ["id", "alt_text", "position", "is_cover", "url"]) &&
    text(candidate.id, 200) &&
    nullableText(candidate.alt_text, 1000) &&
    safeInteger(candidate.position) &&
    typeof candidate.is_cover === "boolean" &&
    (candidate.url === null || text(candidate.url, CATALOG_LIMITS.max_url)),
  );
}

function detail(value: unknown): value is CatalogProductDetail {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, [
      "id",
      "category_id",
      "category_name",
      "category_slug",
      "name",
      "slug",
      "description",
      "base_price_minor_usd",
      "web_available_quantity",
      "lead_time_min_days",
      "lead_time_max_days",
      "lead_time_basis",
      "lead_time_note",
      "variants",
      "quantity_discounts",
      "images",
    ]) &&
    text(candidate.id, 200) &&
    text(candidate.category_id, 200) &&
    text(candidate.category_name, 200) &&
    text(candidate.category_slug, 200) &&
    normalizeCategorySlug(candidate.category_slug) === candidate.category_slug &&
    text(candidate.name, 200) &&
    text(candidate.slug, 200) &&
    normalizeProductSlug(candidate.slug) === candidate.slug &&
    nullableText(candidate.description, CATALOG_LIMITS.max_text) &&
    safeInteger(candidate.base_price_minor_usd) &&
    nullableInteger(candidate.web_available_quantity) &&
    nullableInteger(candidate.lead_time_min_days) &&
    nullableInteger(candidate.lead_time_max_days) &&
    leadTimeBasis(candidate.lead_time_basis) &&
    nullableText(candidate.lead_time_note, 500) &&
    Array.isArray(candidate.variants) &&
    candidate.variants.length <= CATALOG_LIMITS.max_collection &&
    candidate.variants.every(variant) &&
    Array.isArray(candidate.quantity_discounts) &&
    candidate.quantity_discounts.length <= CATALOG_LIMITS.max_collection &&
    candidate.quantity_discounts.every(quantityDiscount) &&
    Array.isArray(candidate.images) &&
    candidate.images.length <= CATALOG_LIMITS.max_collection &&
    candidate.images.every(image),
  );
}

function parseInteger(value: string | null, fallback: number): number | undefined {
  if (value === null || value === "") return fallback;
  if (!/^\d+$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : undefined;
}

export function parseCatalogProductListQuery(
  params: URLSearchParams,
): CatalogProductListQuery | undefined {
  const allowed = new Set(["q", "category", "limit", "offset"]);
  const seen = new Set<string>();
  for (const key of params.keys()) {
    if (!allowed.has(key) || seen.has(key)) return undefined;
    seen.add(key);
  }

  const rawQ = params.get("q");
  const q = rawQ === null ? undefined : rawQ.trim();
  if (q !== undefined && q.length > CATALOG_LIMITS.query) return undefined;

  const rawCategory = params.get("category");
  const categorySlug = rawCategory === null ? undefined : normalizeCategorySlug(rawCategory);
  if (rawCategory !== null && (!categorySlug || categorySlug.length > CATALOG_LIMITS.category)) {
    return undefined;
  }

  const limit = parseInteger(params.get("limit"), 24);
  const offset = parseInteger(params.get("offset"), 0);
  if (
    limit === undefined ||
    limit < 1 ||
    limit > CATALOG_LIMITS.max_page_size ||
    offset === undefined ||
    offset < 0
  ) {
    return undefined;
  }

  return { q: q || undefined, category: categorySlug ?? undefined, limit, offset };
}

export function isCatalogCategoryListResponse(
  value: unknown,
): value is CatalogCategoryListResponse {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, ["categories", "request_id"]) &&
    Array.isArray(candidate.categories) &&
    candidate.categories.length <= CATALOG_LIMITS.max_collection &&
    candidate.categories.every(category) &&
    text(candidate.request_id, 200),
  );
}

export function isCatalogBannerListResponse(value: unknown): value is CatalogBannerListResponse {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, ["banners", "request_id"]) &&
    Array.isArray(candidate.banners) &&
    candidate.banners.length <= CATALOG_LIMITS.max_collection &&
    candidate.banners.every(banner) &&
    text(candidate.request_id, 200),
  );
}

export function isCatalogProductListResponse(value: unknown): value is CatalogProductListResponse {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, ["products", "total", "limit", "offset", "request_id"]) &&
    Array.isArray(candidate.products) &&
    candidate.products.length <= CATALOG_LIMITS.max_page_size &&
    candidate.products.every(summary) &&
    safeInteger(candidate.total) &&
    safeInteger(candidate.limit, 1) &&
    candidate.limit <= CATALOG_LIMITS.max_page_size &&
    safeInteger(candidate.offset) &&
    text(candidate.request_id, 200),
  );
}

export function isCatalogProductResponse(value: unknown): value is CatalogProductResponse {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, ["product", "request_id"]) &&
    detail(candidate.product) &&
    text(candidate.request_id, 200),
  );
}

export function isCatalogExchangeRateResponse(
  value: unknown,
): value is CatalogExchangeRateResponse {
  const candidate = record(value);
  if (
    !candidate ||
    !hasOnlyKeys(candidate, ["rate", "request_id"]) ||
    !text(candidate.request_id, 200)
  ) {
    return false;
  }
  if (candidate.rate === null) return true;
  const rate = record(candidate.rate);
  return Boolean(
    rate &&
    hasOnlyKeys(rate, ["ves_minor_per_usd", "effective_at"]) &&
    safeInteger(rate.ves_minor_per_usd, 1) &&
    text(rate.effective_at, 80),
  );
}
