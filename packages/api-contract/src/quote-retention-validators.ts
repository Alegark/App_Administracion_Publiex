export const QUOTE_RETENTION_SETTINGS_ENDPOINT = "/api/v1/control/quote-retention" as const;

export const QUOTE_RETENTION_MONTH_OPTIONS = [1, 3, 6, 12, 24] as const;
export const QUOTE_RETENTION_GRACE_OPTIONS = [7, 15, 30, 60] as const;

export type QuoteRetentionMonths = (typeof QUOTE_RETENTION_MONTH_OPTIONS)[number] | null;
export type QuoteRetentionGraceDays = (typeof QUOTE_RETENTION_GRACE_OPTIONS)[number];

export interface QuoteRetentionSettings {
  readonly retention_months: QuoteRetentionMonths;
  readonly grace_days: QuoteRetentionGraceDays;
  readonly retention_paused: boolean;
  readonly pending_purge_count: number;
  readonly revision: number;
  readonly updated_at: string;
  readonly eligible_count: number;
  readonly next_execution_at: string;
  readonly next_purge_at: string | null;
}

export type QuoteRetentionSettingsResponse = QuoteRetentionSettings & {
  readonly request_id: string;
};

export type UpdateQuoteRetentionSettingsRequest = Pick<
  QuoteRetentionSettings,
  "retention_months" | "grace_days" | "revision"
>;

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const expected = new Set(keys);
  return (
    Object.keys(value).length === expected.size &&
    Object.keys(value).every((key) => expected.has(key))
  );
}

function isRevision(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1;
}

function isBoundedString(value: unknown, maxLength: number): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= maxLength;
}

export function isQuoteRetentionMonths(value: unknown): value is QuoteRetentionMonths {
  return (
    value === null ||
    (typeof value === "number" &&
      Number.isSafeInteger(value) &&
      (QUOTE_RETENTION_MONTH_OPTIONS as readonly number[]).includes(value))
  );
}

export function isQuoteRetentionGraceDays(value: unknown): value is QuoteRetentionGraceDays {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    (QUOTE_RETENTION_GRACE_OPTIONS as readonly number[]).includes(value)
  );
}

const settingsKeys = [
  "retention_months",
  "grace_days",
  "retention_paused",
  "pending_purge_count",
  "revision",
  "updated_at",
  "eligible_count",
  "next_execution_at",
  "next_purge_at",
] as const;
const responseKeys = [...settingsKeys, "request_id"] as const;

function isSettingsShape(value: unknown): value is QuoteRetentionSettings {
  const candidate = record(value);
  if (!candidate || !hasOnlyKeys(candidate, settingsKeys)) return false;
  return (
    isQuoteRetentionMonths(candidate.retention_months) &&
    isQuoteRetentionGraceDays(candidate.grace_days) &&
    typeof candidate.retention_paused === "boolean" &&
    typeof candidate.pending_purge_count === "number" &&
    Number.isSafeInteger(candidate.pending_purge_count) &&
    candidate.pending_purge_count >= 0 &&
    isRevision(candidate.revision) &&
    isBoundedString(candidate.updated_at, 64) &&
    typeof candidate.eligible_count === "number" &&
    Number.isSafeInteger(candidate.eligible_count) &&
    candidate.eligible_count >= 0 &&
    isBoundedString(candidate.next_execution_at, 64) &&
    (candidate.next_purge_at === null || isBoundedString(candidate.next_purge_at, 64))
  );
}

export function isQuoteRetentionSettingsResponse(
  value: unknown,
): value is QuoteRetentionSettingsResponse {
  const candidate = record(value);
  return (
    !!candidate &&
    hasOnlyKeys(candidate, responseKeys) &&
    isSettingsShape({
      retention_months: candidate.retention_months,
      grace_days: candidate.grace_days,
      retention_paused: candidate.retention_paused,
      pending_purge_count: candidate.pending_purge_count,
      revision: candidate.revision,
      updated_at: candidate.updated_at,
      eligible_count: candidate.eligible_count,
      next_execution_at: candidate.next_execution_at,
      next_purge_at: candidate.next_purge_at,
    }) &&
    isBoundedString(candidate.request_id, 200)
  );
}

export function isUpdateQuoteRetentionSettingsRequest(
  value: unknown,
): value is UpdateQuoteRetentionSettingsRequest {
  const candidate = record(value);
  return (
    !!candidate &&
    hasOnlyKeys(candidate, ["retention_months", "grace_days", "revision"]) &&
    isQuoteRetentionMonths(candidate.retention_months) &&
    isQuoteRetentionGraceDays(candidate.grace_days) &&
    isRevision(candidate.revision)
  );
}

export function validateQuoteRetentionSettingsRequest(value: unknown): string | undefined {
  if (!isUpdateQuoteRetentionSettingsRequest(value)) {
    return "La retención de cotizaciones no es válida.";
  }
  return undefined;
}
