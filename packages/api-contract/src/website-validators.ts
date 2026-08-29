export const WEBSITE_ENDPOINT = "/api/v1/web" as const;
export const WEBSITE_RATE_ENDPOINT = `${WEBSITE_ENDPOINT}/rate` as const;
export const WEBSITE_PUBLICATION_ENDPOINT = `${WEBSITE_ENDPOINT}/publication` as const;

export const WEBSITE_STRING_LIMITS = {
  source: 120,
  timestamp: 80,
  error: 1000,
} as const;

export type WebsitePublicationStatus = "published" | "processing" | "error" | "offline";

export interface WebsiteRate {
  readonly id: string;
  /** VES/BsF minor units per USD (10050 means 100.50 BsF). */
  readonly ves_minor_per_usd: number;
  readonly source: string;
  readonly effective_at: string;
  readonly revision: number;
  readonly created_at: string;
}

export type WebsiteRateHistoryEntry = WebsiteRate;

export interface WebsiteRateResponse {
  readonly current: WebsiteRate | null;
  readonly history: readonly WebsiteRateHistoryEntry[];
  readonly request_id: string;
}

export interface UpdateWebsiteRateRequest {
  readonly ves_minor_per_usd: number;
  readonly source: string;
  readonly expected_revision: number | null;
}

export interface WebsitePublication {
  readonly status: WebsitePublicationStatus;
  readonly automatic_publish: boolean;
  readonly products_total: number;
  readonly products_visible: number;
  readonly images_total: number;
  readonly pending_changes: number;
  readonly error_count: number;
  readonly last_published_at: string | null;
  readonly last_error: string | null;
  readonly revision: number;
  readonly updated_at: string;
}

export interface WebsitePublicationResponse {
  readonly publication: WebsitePublication;
  readonly request_id: string;
}

export interface WebsiteOverviewResponse {
  readonly rate: WebsiteRate | null;
  readonly publication: WebsitePublication;
  readonly request_id: string;
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const allowed = new Set(keys);
  return (
    Object.keys(value).every((key) => allowed.has(key)) && Object.keys(value).length === keys.length
  );
}

function isString(value: unknown, maxLength: number, required = true): value is string {
  return (
    typeof value === "string" && value.length <= maxLength && (!required || value.trim().length > 0)
  );
}

function isNullableString(value: unknown, maxLength: number): value is string | null {
  return value === null || isString(value, maxLength);
}

function isRevision(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1;
}

function isMinorRate(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isPublicationStatus(value: unknown): value is WebsitePublicationStatus {
  return (
    value === "published" || value === "processing" || value === "error" || value === "offline"
  );
}

const rateKeys = [
  "id",
  "ves_minor_per_usd",
  "source",
  "effective_at",
  "revision",
  "created_at",
] as const;
const rateResponseKeys = ["current", "history", "request_id"] as const;
const publicationKeys = [
  "status",
  "automatic_publish",
  "products_total",
  "products_visible",
  "images_total",
  "pending_changes",
  "error_count",
  "last_published_at",
  "last_error",
  "revision",
  "updated_at",
] as const;
const publicationResponseKeys = ["publication", "request_id"] as const;
const overviewKeys = ["rate", "publication", "request_id"] as const;
const updateRateKeys = ["ves_minor_per_usd", "source", "expected_revision"] as const;
const updatePublicationKeys = ["automatic_publish", "revision"] as const;

function isRate(value: unknown): value is WebsiteRate {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, rateKeys) &&
    isString(candidate.id, 200) &&
    isMinorRate(candidate.ves_minor_per_usd) &&
    isString(candidate.source, WEBSITE_STRING_LIMITS.source) &&
    isString(candidate.effective_at, WEBSITE_STRING_LIMITS.timestamp) &&
    isRevision(candidate.revision) &&
    isString(candidate.created_at, WEBSITE_STRING_LIMITS.timestamp),
  );
}

function isPublication(value: unknown): value is WebsitePublication {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, publicationKeys) &&
    isPublicationStatus(candidate.status) &&
    typeof candidate.automatic_publish === "boolean" &&
    isCount(candidate.products_total) &&
    isCount(candidate.products_visible) &&
    candidate.products_visible <= candidate.products_total &&
    isCount(candidate.images_total) &&
    isCount(candidate.pending_changes) &&
    isCount(candidate.error_count) &&
    isNullableString(candidate.last_published_at, WEBSITE_STRING_LIMITS.timestamp) &&
    isNullableString(candidate.last_error, WEBSITE_STRING_LIMITS.error) &&
    isRevision(candidate.revision) &&
    isString(candidate.updated_at, WEBSITE_STRING_LIMITS.timestamp),
  );
}

export function isWebsiteRateResponse(value: unknown): value is WebsiteRateResponse {
  const candidate = record(value);
  if (!candidate || !hasOnlyKeys(candidate, rateResponseKeys)) return false;
  return (
    (candidate.current === null || isRate(candidate.current)) &&
    Array.isArray(candidate.history) &&
    candidate.history.length <= 50 &&
    candidate.history.every(isRate) &&
    isString(candidate.request_id, 200)
  );
}

export function isUpdateWebsiteRateRequest(value: unknown): value is UpdateWebsiteRateRequest {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, updateRateKeys) &&
    isMinorRate(candidate.ves_minor_per_usd) &&
    isString(candidate.source, WEBSITE_STRING_LIMITS.source) &&
    (candidate.expected_revision === null || isRevision(candidate.expected_revision)),
  );
}

export function validateWebsiteRateRequest(value: unknown): string | undefined {
  if (!isUpdateWebsiteRateRequest(value)) return "La tasa de cambio no es válida.";
  if (!value.source.trim()) return "La fuente de la tasa es obligatoria.";
  if (value.ves_minor_per_usd > 1_000_000_000_000) {
    return "La tasa de cambio está fuera del rango permitido.";
  }
  for (const character of value.source) {
    const code = character.charCodeAt(0);
    if (code <= 0x1f || code === 0x7f) {
      return "La fuente de la tasa contiene caracteres no permitidos.";
    }
  }
  return undefined;
}

export function isWebsitePublicationResponse(value: unknown): value is WebsitePublicationResponse {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, publicationResponseKeys) &&
    isPublication(candidate.publication) &&
    isString(candidate.request_id, 200),
  );
}

export interface UpdateWebsitePublicationRequest {
  readonly automatic_publish: boolean;
  readonly revision: number;
}

export function isUpdateWebsitePublicationRequest(
  value: unknown,
): value is UpdateWebsitePublicationRequest {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, updatePublicationKeys) &&
    typeof candidate.automatic_publish === "boolean" &&
    isRevision(candidate.revision),
  );
}

export function isWebsiteOverviewResponse(value: unknown): value is WebsiteOverviewResponse {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, overviewKeys) &&
    (candidate.rate === null || isRate(candidate.rate)) &&
    isPublication(candidate.publication) &&
    isString(candidate.request_id, 200),
  );
}
