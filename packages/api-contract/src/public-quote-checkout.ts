export const PUBLIC_QUOTE_CHECKOUT_ENDPOINT = "/api/v1/catalog/quote-checkouts" as const;
export const PUBLIC_QUOTE_CHECKOUT_SCOPE = "public-quote-checkout:v1" as const;

export const PUBLIC_QUOTE_CHECKOUT_LIMITS = {
  maxBodyBytes: 16 * 1024,
  minItems: 1,
  maxItems: 50,
  minQuantity: 1,
  maxQuantity: 1000,
  maxIdLength: 120,
} as const;

export type PublicQuoteCheckoutDisplayCurrency = "USD" | "VES";

export interface PublicQuoteCheckoutItem {
  readonly productId: string;
  readonly variantId: string | null;
  readonly quantity: number;
}

export interface PublicQuoteCheckoutRequest {
  readonly version: 1;
  readonly items: readonly PublicQuoteCheckoutItem[];
  readonly needsInvoice: boolean;
  readonly displayCurrency: PublicQuoteCheckoutDisplayCurrency;
  /** USD cents shown by the public cart. Never used as a price input. */
  readonly expectedTotalMinor: number;
}

export interface PublicQuoteCheckoutLine {
  readonly productId: string;
  readonly variantId: string | null;
  readonly productName: string;
  readonly variantName: string | null;
  readonly quantity: number;
  readonly listedUnitPriceMinor: number;
  readonly unitPriceMinor: number;
  readonly discountPerUnitMinor: number;
  readonly subtotalMinor: number;
  readonly discountMinor: number;
  readonly totalMinor: number;
}

export interface PublicQuoteCheckoutResult {
  readonly version: 1;
  readonly reference: string;
  readonly currency: "USD";
  readonly totalMinor: number;
  readonly subtotalMinor: number;
  readonly discountMinor: number;
  readonly taxMinor: number;
  readonly needsInvoice: boolean;
  readonly displayCurrency: PublicQuoteCheckoutDisplayCurrency;
  readonly vesMinorPerUsd: number | null;
  readonly lines: readonly PublicQuoteCheckoutLine[];
  readonly replayed: boolean;
}

export type PublicQuoteCheckoutErrorCode =
  | "PUBLIC_QUOTE_INVALID_REQUEST"
  | "PUBLIC_QUOTE_PRODUCT_UNAVAILABLE"
  | "PUBLIC_QUOTE_VARIANT_UNAVAILABLE"
  | "PUBLIC_QUOTE_PRICE_CHANGED"
  | "PUBLIC_QUOTE_IDEMPOTENCY_CONFLICT"
  | "PUBLIC_QUOTE_RATE_LIMITED"
  | "PUBLIC_QUOTE_DEVICE_DAILY_LIMITED"
  | "PUBLIC_QUOTE_TURNSTILE_REQUIRED"
  | "PUBLIC_QUOTE_DISABLED"
  | "PUBLIC_QUOTE_UNAVAILABLE";

const REQUEST_KEYS = [
  "version",
  "items",
  "needsInvoice",
  "displayCurrency",
  "expectedTotalMinor",
] as const;

const ITEM_KEYS = ["productId", "variantId", "quantity"] as const;
const LINE_KEYS = [
  "productId",
  "variantId",
  "productName",
  "variantName",
  "quantity",
  "listedUnitPriceMinor",
  "unitPriceMinor",
  "discountPerUnitMinor",
  "subtotalMinor",
  "discountMinor",
  "totalMinor",
] as const;
const RESULT_KEYS = [
  "version",
  "reference",
  "currency",
  "totalMinor",
  "subtotalMinor",
  "discountMinor",
  "taxMinor",
  "needsInvoice",
  "displayCurrency",
  "vesMinorPerUsd",
  "lines",
  "replayed",
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const allowed = new Set(keys);
  return Object.keys(value).every((key) => allowed.has(key));
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && hasOnlyKeys(value, keys);
}

function isIdentifier(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= PUBLIC_QUOTE_CHECKOUT_LIMITS.maxIdLength
  );
}

function isSafeInteger(value: unknown, minimum: number, maximum?: number): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= minimum &&
    (maximum === undefined || value <= maximum)
  );
}

function isCheckoutItem(value: unknown): value is PublicQuoteCheckoutItem {
  if (!isRecord(value) || !hasOnlyKeys(value, ITEM_KEYS)) return false;
  return (
    isIdentifier(value.productId) &&
    (value.variantId === null || isIdentifier(value.variantId)) &&
    isSafeInteger(
      value.quantity,
      PUBLIC_QUOTE_CHECKOUT_LIMITS.minQuantity,
      PUBLIC_QUOTE_CHECKOUT_LIMITS.maxQuantity,
    )
  );
}

export function isPublicQuoteCheckoutRequest(value: unknown): value is PublicQuoteCheckoutRequest {
  if (!isRecord(value) || !hasOnlyKeys(value, REQUEST_KEYS)) return false;
  if (
    value.version !== 1 ||
    !Array.isArray(value.items) ||
    value.items.length < PUBLIC_QUOTE_CHECKOUT_LIMITS.minItems ||
    value.items.length > PUBLIC_QUOTE_CHECKOUT_LIMITS.maxItems ||
    !value.items.every(isCheckoutItem) ||
    typeof value.needsInvoice !== "boolean" ||
    (value.displayCurrency !== "USD" && value.displayCurrency !== "VES") ||
    !isSafeInteger(value.expectedTotalMinor, 0)
  ) {
    return false;
  }
  return true;
}

export function isPublicQuoteCheckoutLine(value: unknown): value is PublicQuoteCheckoutLine {
  if (!isRecord(value) || !hasExactKeys(value, LINE_KEYS)) return false;
  return (
    isIdentifier(value.productId) &&
    (value.variantId === null || isIdentifier(value.variantId)) &&
    typeof value.productName === "string" &&
    (value.variantName === null || typeof value.variantName === "string") &&
    isSafeInteger(value.quantity, 1) &&
    isSafeInteger(value.listedUnitPriceMinor, 0) &&
    isSafeInteger(value.unitPriceMinor, 0) &&
    isSafeInteger(value.discountPerUnitMinor, 0) &&
    isSafeInteger(value.subtotalMinor, 0) &&
    isSafeInteger(value.discountMinor, 0) &&
    isSafeInteger(value.totalMinor, 0)
  );
}

export function isPublicQuoteCheckoutResult(value: unknown): value is PublicQuoteCheckoutResult {
  if (
    !isRecord(value) ||
    !hasExactKeys(value, RESULT_KEYS) ||
    value.version !== 1 ||
    value.currency !== "USD"
  )
    return false;
  return (
    typeof value.reference === "string" &&
    value.reference.trim().length > 0 &&
    isSafeInteger(value.totalMinor, 0) &&
    isSafeInteger(value.subtotalMinor, 0) &&
    isSafeInteger(value.discountMinor, 0) &&
    isSafeInteger(value.taxMinor, 0) &&
    typeof value.needsInvoice === "boolean" &&
    (value.displayCurrency === "USD" || value.displayCurrency === "VES") &&
    (value.vesMinorPerUsd === null || isSafeInteger(value.vesMinorPerUsd, 1)) &&
    Array.isArray(value.lines) &&
    value.lines.every(isPublicQuoteCheckoutLine) &&
    typeof value.replayed === "boolean"
  );
}
