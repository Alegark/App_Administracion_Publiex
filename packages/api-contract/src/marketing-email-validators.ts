/**
 * Contratos privados para consentimiento y preparación de correo.
 *
 * Esta superficie permite revisar destinatarios y crear entradas de outbox
 * locales. No representa un envío ni expone credenciales del proveedor.
 */

export type MarketingEmailConsentStatus = "unknown" | "subscribed" | "unsubscribed";

export interface MarketingEmailConsent {
  readonly customer_id: string;
  readonly status: MarketingEmailConsentStatus;
  readonly source: string | null;
  readonly recorded_at: string | null;
  readonly updated_at: string;
}

export interface UpdateMarketingEmailConsentRequest {
  readonly status: MarketingEmailConsentStatus;
  readonly source?: string | null;
}

export interface MarketingEmailConsentResponse {
  readonly consent: MarketingEmailConsent;
  readonly request_id: string;
}

export interface MarketingEmailConsentListResponse {
  readonly consents: readonly MarketingEmailConsent[];
  readonly request_id: string;
}

export interface MarketingEmailConsentQuery {
  readonly customer_ids: readonly string[];
}

export interface MarketingEmailPrepareResponse {
  readonly campaign_id: string;
  readonly queued_count: number;
  readonly skipped_count: number;
  readonly skipped_customer_ids: readonly string[];
  readonly request_id: string;
}

export interface MarketingCampaignResults {
  readonly campaign_id: string;
  readonly recipient_count: number;
  readonly queued_count: number;
  readonly sending_count: number;
  readonly sent_count: number;
  readonly error_count: number;
  readonly not_queued_count: number;
  readonly accepted_event_count: number;
  readonly temporary_failure_event_count: number;
  readonly permanent_failure_event_count: number;
  readonly retry_count?: number;
  readonly unknown_count?: number;
  readonly unknown_event_count?: number;
  readonly last_activity_at: string | null;
}

export interface MarketingCampaignResultsResponse {
  readonly results: MarketingCampaignResults;
  readonly request_id: string;
}

export type MarketingEmailDispatchState = "armed" | "paused";

export interface ArmMarketingEmailDispatchRequest {
  readonly confirmed_recipient_count: number;
}

export interface MarketingEmailDispatch {
  readonly campaign_id: string;
  readonly state: MarketingEmailDispatchState;
  readonly eligible_count: number;
  readonly attempts_used: number;
  readonly attempt_limit: number;
  readonly updated_at: string;
  readonly paused_reason: string | null;
}

export interface MarketingEmailDispatchResponse {
  readonly dispatch: MarketingEmailDispatch;
  readonly request_id: string;
}

const CONSENT_STATUSES = new Set<MarketingEmailConsentStatus>([
  "unknown",
  "subscribed",
  "unsubscribed",
]);
const MAX_SOURCE_LENGTH = 100;
const MAX_CONSENTS = 500;
const MAX_CUSTOMER_IDS = 500;
const ISO_DATE_TIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const allowed = new Set(keys);
  const actual = Object.keys(value);
  return actual.every((key) => allowed.has(key));
}

function isNonEmptyString(value: unknown, maxLength = 200): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= maxLength;
}

function isIsoDateTime(value: unknown): value is string {
  return (
    typeof value === "string" &&
    ISO_DATE_TIME_PATTERN.test(value) &&
    !Number.isNaN(Date.parse(value))
  );
}

function isSafeNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export function parseMarketingEmailConsentQuery(
  params: URLSearchParams,
): MarketingEmailConsentQuery | undefined {
  const keys = [...params.keys()];
  if (
    keys.length !== 1 ||
    keys[0] !== "customer_ids" ||
    params.getAll("customer_ids").length !== 1
  ) {
    return undefined;
  }
  const raw = params.get("customer_ids") ?? "";
  const ids = raw.split(",").map((id) => id.trim());
  if (
    ids.length === 0 ||
    ids.length > MAX_CUSTOMER_IDS ||
    ids.some((id) => !isNonEmptyString(id, 200)) ||
    new Set(ids).size !== ids.length
  ) {
    return undefined;
  }
  return { customer_ids: ids };
}

export function isMarketingEmailConsentStatus(
  value: unknown,
): value is MarketingEmailConsentStatus {
  return typeof value === "string" && CONSENT_STATUSES.has(value as MarketingEmailConsentStatus);
}

export function isUpdateMarketingEmailConsentRequest(
  value: unknown,
): value is UpdateMarketingEmailConsentRequest {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  if (
    !hasOnlyKeys(candidate, ["status", "source"]) ||
    !isMarketingEmailConsentStatus(candidate.status)
  ) {
    return false;
  }
  return (
    candidate.source === undefined ||
    candidate.source === null ||
    isNonEmptyString(candidate.source, MAX_SOURCE_LENGTH)
  );
}

export function isMarketingEmailConsent(value: unknown): value is MarketingEmailConsent {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["customer_id", "status", "source", "recorded_at", "updated_at"]) &&
    isNonEmptyString(candidate.customer_id) &&
    isMarketingEmailConsentStatus(candidate.status) &&
    (candidate.source === null || isNonEmptyString(candidate.source, MAX_SOURCE_LENGTH)) &&
    (candidate.recorded_at === null || isIsoDateTime(candidate.recorded_at)) &&
    isIsoDateTime(candidate.updated_at)
  );
}

export function isMarketingEmailConsentResponse(
  value: unknown,
): value is MarketingEmailConsentResponse {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["consent", "request_id"]) &&
    isMarketingEmailConsent(candidate.consent) &&
    isNonEmptyString(candidate.request_id)
  );
}

export function isMarketingEmailConsentListResponse(
  value: unknown,
): value is MarketingEmailConsentListResponse {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["consents", "request_id"]) &&
    Array.isArray(candidate.consents) &&
    candidate.consents.length <= MAX_CONSENTS &&
    candidate.consents.every(isMarketingEmailConsent) &&
    isNonEmptyString(candidate.request_id)
  );
}

export function isMarketingEmailPrepareResponse(
  value: unknown,
): value is MarketingEmailPrepareResponse {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "campaign_id",
      "queued_count",
      "skipped_count",
      "skipped_customer_ids",
      "request_id",
    ]) &&
    isNonEmptyString(candidate.campaign_id) &&
    isSafeNonNegativeInteger(candidate.queued_count) &&
    isSafeNonNegativeInteger(candidate.skipped_count) &&
    Array.isArray(candidate.skipped_customer_ids) &&
    candidate.skipped_customer_ids.length <= MAX_CUSTOMER_IDS &&
    candidate.skipped_customer_ids.every((id) => isNonEmptyString(id)) &&
    new Set(candidate.skipped_customer_ids).size === candidate.skipped_customer_ids.length &&
    isNonEmptyString(candidate.request_id)
  );
}

export function isMarketingCampaignResults(value: unknown): value is MarketingCampaignResults {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  const counts = [
    candidate.recipient_count,
    candidate.queued_count,
    candidate.sending_count,
    candidate.sent_count,
    candidate.error_count,
    candidate.not_queued_count,
    candidate.accepted_event_count,
    candidate.temporary_failure_event_count,
    candidate.permanent_failure_event_count,
  ];
  const optionalCounts = [
    candidate.retry_count,
    candidate.unknown_count,
    candidate.unknown_event_count,
  ];
  return (
    hasOnlyKeys(candidate, [
      "campaign_id",
      "recipient_count",
      "queued_count",
      "sending_count",
      "sent_count",
      "error_count",
      "not_queued_count",
      "accepted_event_count",
      "temporary_failure_event_count",
      "permanent_failure_event_count",
      "retry_count",
      "unknown_count",
      "unknown_event_count",
      "last_activity_at",
    ]) &&
    isNonEmptyString(candidate.campaign_id) &&
    counts.every(isSafeNonNegativeInteger) &&
    optionalCounts.every((count) => count === undefined || isSafeNonNegativeInteger(count)) &&
    Number(candidate.recipient_count) ===
      Number(candidate.queued_count) +
        Number(candidate.sending_count) +
        Number(candidate.sent_count) +
        Number(candidate.error_count) +
        Number(candidate.retry_count ?? 0) +
        Number(candidate.unknown_count ?? 0) +
        Number(candidate.not_queued_count) &&
    (candidate.last_activity_at === null || isIsoDateTime(candidate.last_activity_at))
  );
}

export function isArmMarketingEmailDispatchRequest(
  value: unknown,
): value is ArmMarketingEmailDispatchRequest {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["confirmed_recipient_count"]) &&
    isSafeNonNegativeInteger(candidate.confirmed_recipient_count)
  );
}

export function isMarketingEmailDispatch(value: unknown): value is MarketingEmailDispatch {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "campaign_id",
      "state",
      "eligible_count",
      "attempts_used",
      "attempt_limit",
      "updated_at",
      "paused_reason",
    ]) &&
    isNonEmptyString(candidate.campaign_id) &&
    (candidate.state === "armed" || candidate.state === "paused") &&
    isSafeNonNegativeInteger(candidate.eligible_count) &&
    isSafeNonNegativeInteger(candidate.attempts_used) &&
    isSafeNonNegativeInteger(candidate.attempt_limit) &&
    candidate.attempt_limit > 0 &&
    isIsoDateTime(candidate.updated_at) &&
    (candidate.paused_reason === null || isNonEmptyString(candidate.paused_reason, 240))
  );
}

export function isMarketingEmailDispatchResponse(
  value: unknown,
): value is MarketingEmailDispatchResponse {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["dispatch", "request_id"]) &&
    isMarketingEmailDispatch(candidate.dispatch) &&
    isNonEmptyString(candidate.request_id)
  );
}

export function isMarketingCampaignResultsResponse(
  value: unknown,
): value is MarketingCampaignResultsResponse {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["results", "request_id"]) &&
    isMarketingCampaignResults(candidate.results) &&
    isNonEmptyString(candidate.request_id)
  );
}

export const MARKETING_EMAIL_LIMITS = {
  max_source_length: MAX_SOURCE_LENGTH,
  max_consents: MAX_CONSENTS,
  max_customer_ids: MAX_CUSTOMER_IDS,
} as const;
