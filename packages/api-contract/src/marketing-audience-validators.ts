/**
 * Contrato de la vista previa de audiencias de Marketing.
 *
 * Esta superficie solo calcula y muestra destinatarios potenciales. No crea
 * campañas, no envía correo y no persiste un segmento.
 */

export type MarketingAudienceSegment =
  "all" | "inactive_3m" | "inactive_6m" | "inactive_12m" | "inactive_custom";

export interface MarketingAudienceQuery {
  readonly segment: MarketingAudienceSegment;
  /** Solo se usa con `inactive_custom`; representa días calendario. */
  readonly inactive_days: number | null;
  /** Gasto histórico mínimo en centavos de USD. */
  readonly min_spend_minor: number;
  /** Cantidad histórica mínima de pedidos. */
  readonly min_orders: number;
  readonly limit: number;
  readonly offset: number;
}

/**
 * Filtros persistibles de una campaña. La paginación pertenece únicamente a
 * la vista previa y nunca se congela como parte de la audiencia.
 */
export interface MarketingAudienceFilter {
  readonly segment: MarketingAudienceSegment;
  readonly inactive_days: number | null;
  readonly min_spend_minor: number;
  readonly min_orders: number;
}

export interface MarketingAudienceCustomer {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly last_purchase_date: string | null;
  readonly total_spend_minor: number;
  readonly order_count: number;
}

export interface MarketingAudienceResponse {
  readonly audience: readonly MarketingAudienceCustomer[];
  readonly total: number;
  readonly query: MarketingAudienceQuery;
  /** Fecha UTC usada para resolver los cortes de inactividad. */
  readonly as_of: string;
  readonly request_id: string;
}

const SEGMENTS = new Set<MarketingAudienceSegment>([
  "all",
  "inactive_3m",
  "inactive_6m",
  "inactive_12m",
  "inactive_custom",
]);

const QUERY_KEYS = new Set([
  "segment",
  "inactive_days",
  "min_spend_minor",
  "min_orders",
  "limit",
  "offset",
]);

const MAX_INACTIVE_DAYS = 3650;
const MAX_SPEND_MINOR = 1_000_000_000_000;
const MAX_ORDERS = 1_000_000;

function hasUniqueAllowedKeys(params: URLSearchParams): boolean {
  const seen = new Set<string>();
  for (const key of params.keys()) {
    if (!QUERY_KEYS.has(key) || seen.has(key)) return false;
    seen.add(key);
  }
  return true;
}

function parseNonNegativeInteger(
  value: string | null,
  fallback: number,
  max: number,
): number | undefined {
  if (value === null || value === "") return fallback;
  if (!/^\d+$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed <= max ? parsed : undefined;
}

function isSafeNonNegativeInteger(value: unknown, max = Number.MAX_SAFE_INTEGER): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= max;
}

function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isSegment(value: unknown): value is MarketingAudienceSegment {
  return typeof value === "string" && SEGMENTS.has(value as MarketingAudienceSegment);
}

export function isMarketingAudienceFilter(value: unknown): value is MarketingAudienceFilter {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  if (
    !hasOnlyKeys(candidate, ["segment", "inactive_days", "min_spend_minor", "min_orders"]) ||
    !isSegment(candidate.segment) ||
    !isSafeNonNegativeInteger(candidate.min_spend_minor, MAX_SPEND_MINOR) ||
    !isSafeNonNegativeInteger(candidate.min_orders, MAX_ORDERS)
  ) {
    return false;
  }
  if (candidate.segment === "inactive_custom") {
    return (
      isSafeNonNegativeInteger(candidate.inactive_days, MAX_INACTIVE_DAYS) &&
      candidate.inactive_days >= 1
    );
  }
  return candidate.inactive_days === null;
}

export function marketingAudienceFilterFromQuery(
  query: MarketingAudienceQuery,
): MarketingAudienceFilter {
  return {
    segment: query.segment,
    inactive_days: query.inactive_days,
    min_spend_minor: query.min_spend_minor,
    min_orders: query.min_orders,
  };
}

export function parseMarketingAudienceQuery(
  params: URLSearchParams,
): MarketingAudienceQuery | undefined {
  if (!hasUniqueAllowedKeys(params)) return undefined;

  const rawSegment = params.get("segment");
  const segment = rawSegment === null || rawSegment === "" ? "all" : rawSegment;
  if (!isSegment(segment)) return undefined;

  const inactiveDays = parseNonNegativeInteger(params.get("inactive_days"), 0, MAX_INACTIVE_DAYS);
  if (inactiveDays === undefined) return undefined;
  if (segment === "inactive_custom" && inactiveDays < 1) return undefined;
  if (segment !== "inactive_custom" && params.has("inactive_days")) return undefined;

  const minSpendMinor = parseNonNegativeInteger(params.get("min_spend_minor"), 0, MAX_SPEND_MINOR);
  const minOrders = parseNonNegativeInteger(params.get("min_orders"), 0, MAX_ORDERS);
  const limit = parseNonNegativeInteger(params.get("limit"), 50, 100);
  const offset = parseNonNegativeInteger(params.get("offset"), 0, Number.MAX_SAFE_INTEGER);
  if (
    minSpendMinor === undefined ||
    minOrders === undefined ||
    limit === undefined ||
    limit < 1 ||
    offset === undefined
  ) {
    return undefined;
  }

  return {
    segment,
    inactive_days: segment === "inactive_custom" ? inactiveDays : null,
    min_spend_minor: minSpendMinor,
    min_orders: minOrders,
    limit,
    offset,
  };
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const allowed = new Set(keys);
  const actual = Object.keys(value);
  return actual.length === keys.length && actual.every((key) => allowed.has(key));
}

function isAudienceCustomer(value: unknown): value is MarketingAudienceCustomer {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "id",
      "name",
      "email",
      "last_purchase_date",
      "total_spend_minor",
      "order_count",
    ]) &&
    typeof candidate.id === "string" &&
    candidate.id.trim().length > 0 &&
    typeof candidate.name === "string" &&
    candidate.name.trim().length > 0 &&
    typeof candidate.email === "string" &&
    candidate.email.trim().length > 0 &&
    (candidate.last_purchase_date === null || isIsoDate(candidate.last_purchase_date)) &&
    isSafeNonNegativeInteger(candidate.total_spend_minor, MAX_SPEND_MINOR) &&
    isSafeNonNegativeInteger(candidate.order_count, MAX_ORDERS)
  );
}

function isAudienceQuery(value: unknown): value is MarketingAudienceQuery {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  if (
    !hasOnlyKeys(candidate, [
      "segment",
      "inactive_days",
      "min_spend_minor",
      "min_orders",
      "limit",
      "offset",
    ]) ||
    !isMarketingAudienceFilter({
      segment: candidate.segment,
      inactive_days: candidate.inactive_days,
      min_spend_minor: candidate.min_spend_minor,
      min_orders: candidate.min_orders,
    }) ||
    !isSafeNonNegativeInteger(candidate.limit, 100) ||
    candidate.limit < 1 ||
    !isSafeNonNegativeInteger(candidate.offset)
  ) {
    return false;
  }
  return true;
}

export function isMarketingAudienceResponse(value: unknown): value is MarketingAudienceResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["audience", "total", "query", "as_of", "request_id"]) &&
    Array.isArray(candidate.audience) &&
    candidate.audience.length <= 100 &&
    candidate.audience.every(isAudienceCustomer) &&
    isSafeNonNegativeInteger(candidate.total) &&
    isAudienceQuery(candidate.query) &&
    isIsoDate(candidate.as_of) &&
    typeof candidate.request_id === "string" &&
    candidate.request_id.trim().length > 0
  );
}

export const MARKETING_AUDIENCE_LIMITS = {
  max_inactive_days: MAX_INACTIVE_DAYS,
  max_spend_minor: MAX_SPEND_MINOR,
  max_orders: MAX_ORDERS,
} as const;
