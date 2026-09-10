import { CATALOG_ENDPOINT } from "./catalog-validators";
import { WEBSITE_ENDPOINT } from "./website-validators";

/** Public, anonymous event intake for the catalog. It intentionally stores no PII. */
export const CATALOG_ANALYTICS_EVENTS_ENDPOINT = `${CATALOG_ENDPOINT}/analytics/events` as const;
/** Private administrative analytics overview. */
export const WEBSITE_ANALYTICS_ENDPOINT = `${WEBSITE_ENDPOINT}/analytics` as const;

export const ANALYTICS_LIMITS = {
  event_id: 200,
  product_slug: 200,
  source: 80,
  variant_name: 200,
  max_quantity: 10_000,
  max_item_count: 100_000,
  max_amount_usd_minor: 100_000_000_000,
  max_days: 31,
  max_top_products: 10,
  max_sources: 20,
} as const;

export type AnalyticsEventType = "product_view" | "add_to_cart" | "whatsapp_checkout";

export interface CreateCatalogAnalyticsEventRequest {
  readonly event_id: string;
  readonly event_type: AnalyticsEventType;
  readonly product_slug?: string;
  readonly source?: string;
  readonly variant_name?: string | null;
  readonly quantity?: number;
  readonly item_count?: number;
  readonly amount_usd_minor: number;
}

export interface CatalogAnalyticsEventResponse {
  readonly accepted: true;
  readonly request_id: string;
}

export type AnalyticsSourceStatus = "ok" | "not_configured" | "unavailable";

export interface WebsiteAnalyticsRange {
  readonly from: string;
  readonly to: string;
  readonly days: number;
}

export interface WebsiteAnalyticsTraffic {
  readonly visitors: number | null;
  readonly pageviews: number | null;
  readonly daily: readonly WebsiteAnalyticsTrafficDailyPoint[];
  readonly status: AnalyticsSourceStatus;
}

export interface WebsiteAnalyticsTrafficDailyPoint {
  readonly date: string;
  readonly visitors: number;
  readonly pageviews: number;
}

export interface WebsiteAnalyticsDailyPoint {
  readonly date: string;
  readonly product_view?: number;
  readonly add_to_cart: number;
  readonly whatsapp_checkout: number;
  /** USD minor units from whatsapp_checkout events only; an intent estimate. */
  readonly amount_usd_minor: number;
}

export interface WebsiteAnalyticsTopProduct {
  readonly product_slug: string;
  readonly product_name: string;
  readonly product_views?: number;
  readonly add_to_cart: number;
  readonly units_added: number;
}

export interface WebsiteAnalyticsSource {
  readonly source: string;
  readonly product_view?: number;
  readonly add_to_cart: number;
  readonly whatsapp_checkout: number;
}

export interface WebsiteAnalyticsCommerce {
  readonly product_view_events?: number;
  readonly add_to_cart_events: number;
  readonly units_added: number;
  readonly whatsapp_intents: number;
  readonly potential_value_usd_minor: number;
  readonly daily: readonly WebsiteAnalyticsDailyPoint[];
  readonly top_products: readonly WebsiteAnalyticsTopProduct[];
  readonly sources: readonly WebsiteAnalyticsSource[];
}

export interface WebsiteAnalyticsResponse {
  readonly range: WebsiteAnalyticsRange;
  readonly traffic: WebsiteAnalyticsTraffic;
  readonly commerce: WebsiteAnalyticsCommerce;
  readonly warnings: readonly string[];
  readonly request_id: string;
}

export interface WebsiteAnalyticsQuery {
  readonly days: number;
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

function hasControlCharacters(value: string): boolean {
  for (const character of value) {
    const code = character.charCodeAt(0);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

function stringValue(value: unknown, max: number, required = true): value is string {
  return (
    typeof value === "string" &&
    value.length <= max &&
    (!required || value.trim().length > 0) &&
    !hasControlCharacters(value)
  );
}

function nullableString(value: unknown, max: number): value is string | null | undefined {
  return value === null || value === undefined || stringValue(value, max);
}

function nonNegativeInteger(value: unknown, max = Number.MAX_SAFE_INTEGER): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= max;
}

const addToCartKeys = [
  "event_id",
  "event_type",
  "product_slug",
  "source",
  "variant_name",
  "quantity",
  "amount_usd_minor",
] as const;
const productViewKeys = [
  "event_id",
  "event_type",
  "product_slug",
  "source",
  "amount_usd_minor",
] as const;
const whatsappKeys = [
  "event_id",
  "event_type",
  "source",
  "item_count",
  "amount_usd_minor",
] as const;

export function isCreateCatalogAnalyticsEventRequest(
  value: unknown,
): value is CreateCatalogAnalyticsEventRequest {
  const candidate = record(value);
  if (!candidate || candidate.event_type === undefined) return false;
  if (!stringValue(candidate.event_id, ANALYTICS_LIMITS.event_id)) return false;
  if (!nonNegativeInteger(candidate.amount_usd_minor, ANALYTICS_LIMITS.max_amount_usd_minor)) {
    return false;
  }
  if (candidate.event_type === "add_to_cart") {
    return (
      hasOnlyKeys(candidate, addToCartKeys) &&
      stringValue(candidate.product_slug, ANALYTICS_LIMITS.product_slug) &&
      nullableString(candidate.source, ANALYTICS_LIMITS.source) &&
      nullableString(candidate.variant_name, ANALYTICS_LIMITS.variant_name) &&
      nonNegativeInteger(candidate.quantity, ANALYTICS_LIMITS.max_quantity) &&
      candidate.quantity > 0
    );
  }
  if (candidate.event_type === "product_view") {
    return (
      hasOnlyKeys(candidate, productViewKeys) &&
      stringValue(candidate.product_slug, ANALYTICS_LIMITS.product_slug) &&
      nullableString(candidate.source, ANALYTICS_LIMITS.source)
    );
  }
  if (candidate.event_type === "whatsapp_checkout") {
    return (
      hasOnlyKeys(candidate, whatsappKeys) &&
      nullableString(candidate.source, ANALYTICS_LIMITS.source) &&
      nonNegativeInteger(candidate.item_count, ANALYTICS_LIMITS.max_item_count) &&
      candidate.item_count > 0
    );
  }
  return false;
}

export function isCatalogAnalyticsEventResponse(
  value: unknown,
): value is CatalogAnalyticsEventResponse {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, ["accepted", "request_id"]) &&
    candidate.accepted === true &&
    stringValue(candidate.request_id, 200),
  );
}

function isRange(value: unknown): value is WebsiteAnalyticsRange {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, ["from", "to", "days"]) &&
    /^\d{4}-\d{2}-\d{2}$/.test(String(candidate.from)) &&
    /^\d{4}-\d{2}-\d{2}$/.test(String(candidate.to)) &&
    nonNegativeInteger(candidate.days) &&
    candidate.days >= 1 &&
    candidate.days <= ANALYTICS_LIMITS.max_days,
  );
}

function isTraffic(value: unknown): value is WebsiteAnalyticsTraffic {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, ["visitors", "pageviews", "daily", "status"]) &&
    (candidate.visitors === null || nonNegativeInteger(candidate.visitors)) &&
    (candidate.pageviews === null || nonNegativeInteger(candidate.pageviews)) &&
    Array.isArray(candidate.daily) &&
    candidate.daily.length <= ANALYTICS_LIMITS.max_days &&
    candidate.daily.every(isTrafficDailyPoint) &&
    (candidate.status === "ok" ||
      candidate.status === "not_configured" ||
      candidate.status === "unavailable"),
  );
}

function isTrafficDailyPoint(value: unknown): value is WebsiteAnalyticsTrafficDailyPoint {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, ["date", "visitors", "pageviews"]) &&
    /^\d{4}-\d{2}-\d{2}$/.test(String(candidate.date)) &&
    nonNegativeInteger(candidate.visitors) &&
    nonNegativeInteger(candidate.pageviews),
  );
}

function isDailyPoint(value: unknown): value is WebsiteAnalyticsDailyPoint {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, [
      "date",
      "product_view",
      "add_to_cart",
      "whatsapp_checkout",
      "amount_usd_minor",
    ]) &&
    /^\d{4}-\d{2}-\d{2}$/.test(String(candidate.date)) &&
    (candidate.product_view === undefined || nonNegativeInteger(candidate.product_view)) &&
    nonNegativeInteger(candidate.add_to_cart) &&
    nonNegativeInteger(candidate.whatsapp_checkout) &&
    nonNegativeInteger(candidate.amount_usd_minor, ANALYTICS_LIMITS.max_amount_usd_minor),
  );
}

function isTopProduct(value: unknown): value is WebsiteAnalyticsTopProduct {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, [
      "product_slug",
      "product_name",
      "product_views",
      "add_to_cart",
      "units_added",
    ]) &&
    stringValue(candidate.product_slug, ANALYTICS_LIMITS.product_slug) &&
    stringValue(candidate.product_name, 300) &&
    (candidate.product_views === undefined || nonNegativeInteger(candidate.product_views)) &&
    nonNegativeInteger(candidate.add_to_cart) &&
    nonNegativeInteger(candidate.units_added),
  );
}

function isSource(value: unknown): value is WebsiteAnalyticsSource {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, ["source", "product_view", "add_to_cart", "whatsapp_checkout"]) &&
    stringValue(candidate.source, ANALYTICS_LIMITS.source) &&
    (candidate.product_view === undefined || nonNegativeInteger(candidate.product_view)) &&
    nonNegativeInteger(candidate.add_to_cart) &&
    nonNegativeInteger(candidate.whatsapp_checkout),
  );
}

function isCommerce(value: unknown): value is WebsiteAnalyticsCommerce {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, [
      "product_view_events",
      "add_to_cart_events",
      "units_added",
      "whatsapp_intents",
      "potential_value_usd_minor",
      "daily",
      "top_products",
      "sources",
    ]) &&
    (candidate.product_view_events === undefined ||
      nonNegativeInteger(candidate.product_view_events)) &&
    nonNegativeInteger(candidate.add_to_cart_events) &&
    nonNegativeInteger(candidate.units_added) &&
    nonNegativeInteger(candidate.whatsapp_intents) &&
    nonNegativeInteger(
      candidate.potential_value_usd_minor,
      ANALYTICS_LIMITS.max_amount_usd_minor,
    ) &&
    Array.isArray(candidate.daily) &&
    candidate.daily.length <= ANALYTICS_LIMITS.max_days &&
    candidate.daily.every(isDailyPoint) &&
    Array.isArray(candidate.top_products) &&
    candidate.top_products.length <= ANALYTICS_LIMITS.max_top_products &&
    candidate.top_products.every(isTopProduct) &&
    Array.isArray(candidate.sources) &&
    candidate.sources.length <= ANALYTICS_LIMITS.max_sources &&
    candidate.sources.every(isSource),
  );
}

export function isWebsiteAnalyticsResponse(value: unknown): value is WebsiteAnalyticsResponse {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, ["range", "traffic", "commerce", "warnings", "request_id"]) &&
    isRange(candidate.range) &&
    isTraffic(candidate.traffic) &&
    isCommerce(candidate.commerce) &&
    Array.isArray(candidate.warnings) &&
    candidate.warnings.length <= 10 &&
    candidate.warnings.every((warning) => stringValue(warning, 300)) &&
    stringValue(candidate.request_id, 200),
  );
}

export function parseWebsiteAnalyticsQuery(
  params: URLSearchParams,
): WebsiteAnalyticsQuery | undefined {
  const keys = [...params.keys()];
  if (keys.some((key) => key !== "days") || keys.filter((key) => key === "days").length > 1) {
    return undefined;
  }
  const raw = params.get("days");
  if (raw === null) return { days: 7 };
  if (!/^(?:[1-9]|[12]\d|3[01])$/.test(raw)) return undefined;
  return { days: Number(raw) };
}
