/**
 * Contratos internos para el futuro envío de Marketing.
 *
 * Este módulo mantiene la frontera del Worker explícita para que los
 * proveedores no terminen exponiendo credenciales o reglas de consentimiento
 * al navegador.
 */

export type EmailProviderFailureKind = "temporary" | "permanent" | "configuration";

export interface EmailMessage {
  readonly outbox_id: string;
  readonly campaign_id: string;
  readonly recipient_id: string;
  readonly to: string;
  readonly recipient_name: string;
  readonly subject: string;
  readonly text: string;
}

export type EmailProviderResult =
  | {
      readonly outcome: "accepted";
      readonly provider_message_id: string | null;
    }
  | {
      readonly outcome: "rejected";
      readonly kind: EmailProviderFailureKind;
      readonly message: string;
    };

/** El adaptador real se construirá únicamente en un corte aprobado. */
export interface EmailProvider {
  readonly id: string;
  send(message: EmailMessage): Promise<EmailProviderResult>;
}

export type EmailConsentStatus = "unknown" | "subscribed" | "unsubscribed";

export interface EmailConsent {
  readonly customer_id: string;
  readonly status: EmailConsentStatus;
  readonly source: string | null;
  readonly recorded_at: string | null;
  readonly updated_at: string;
  readonly updated_by: string;
}

export type EmailOutboxStatus = "queued" | "sending" | "sent" | "error" | "unknown";

export interface EmailOutboxRecord {
  readonly id: string;
  readonly campaign_id: string;
  readonly recipient_id: string;
  readonly provider_id: string | null;
  readonly status: EmailOutboxStatus;
  readonly attempt_count: number;
  readonly next_attempt_at: string | null;
  readonly last_error: string | null;
  readonly provider_message_id: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_EMAIL_LENGTH = 320;
const MAX_ID_LENGTH = 200;
const MAX_MESSAGE_LENGTH = 20_000;
const MAX_ERROR_LENGTH = 2_000;
const ISO_DATE_TIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;

function isNonEmptyString(value: unknown, maxLength = MAX_ID_LENGTH): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= maxLength;
}

function isEmail(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= MAX_EMAIL_LENGTH &&
    EMAIL_PATTERN.test(value.trim())
  );
}

function isIsoDateTime(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_DATE_TIME_PATTERN.test(value)) return false;
  return !Number.isNaN(Date.parse(value));
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const allowed = new Set(keys);
  const actual = Object.keys(value);
  return actual.length === keys.length && actual.every((key) => allowed.has(key));
}

function isEmailProviderFailureKind(value: unknown): value is EmailProviderFailureKind {
  return value === "temporary" || value === "permanent" || value === "configuration";
}

export function isEmailMessage(value: unknown): value is EmailMessage {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "outbox_id",
      "campaign_id",
      "recipient_id",
      "to",
      "recipient_name",
      "subject",
      "text",
    ]) &&
    isNonEmptyString(candidate.outbox_id) &&
    isNonEmptyString(candidate.campaign_id) &&
    isNonEmptyString(candidate.recipient_id) &&
    isEmail(candidate.to) &&
    isNonEmptyString(candidate.recipient_name, 500) &&
    isNonEmptyString(candidate.subject, 200) &&
    isNonEmptyString(candidate.text, MAX_MESSAGE_LENGTH)
  );
}

export function isEmailProviderResult(value: unknown): value is EmailProviderResult {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  if (candidate.outcome === "accepted") {
    return (
      hasOnlyKeys(candidate, ["outcome", "provider_message_id"]) &&
      (candidate.provider_message_id === null || isNonEmptyString(candidate.provider_message_id))
    );
  }
  return (
    hasOnlyKeys(candidate, ["outcome", "kind", "message"]) &&
    candidate.outcome === "rejected" &&
    isEmailProviderFailureKind(candidate.kind) &&
    isNonEmptyString(candidate.message, MAX_ERROR_LENGTH)
  );
}

export function isEmailConsent(value: unknown): value is EmailConsent {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "customer_id",
      "status",
      "source",
      "recorded_at",
      "updated_at",
      "updated_by",
    ]) &&
    isNonEmptyString(candidate.customer_id) &&
    (candidate.status === "unknown" ||
      candidate.status === "subscribed" ||
      candidate.status === "unsubscribed") &&
    (candidate.source === null || isNonEmptyString(candidate.source, 100)) &&
    (candidate.recorded_at === null || isIsoDateTime(candidate.recorded_at)) &&
    isIsoDateTime(candidate.updated_at) &&
    isNonEmptyString(candidate.updated_by)
  );
}

export function isEmailOutboxRecord(value: unknown): value is EmailOutboxRecord {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "id",
      "campaign_id",
      "recipient_id",
      "provider_id",
      "status",
      "attempt_count",
      "next_attempt_at",
      "last_error",
      "provider_message_id",
      "created_at",
      "updated_at",
    ]) &&
    isNonEmptyString(candidate.id) &&
    isNonEmptyString(candidate.campaign_id) &&
    isNonEmptyString(candidate.recipient_id) &&
    (candidate.provider_id === null || isNonEmptyString(candidate.provider_id, 100)) &&
    (candidate.status === "queued" ||
      candidate.status === "sending" ||
      candidate.status === "sent" ||
      candidate.status === "error" ||
      candidate.status === "unknown") &&
    typeof candidate.attempt_count === "number" &&
    Number.isSafeInteger(candidate.attempt_count) &&
    candidate.attempt_count >= 0 &&
    (candidate.next_attempt_at === null || isIsoDateTime(candidate.next_attempt_at)) &&
    (candidate.last_error === null || isNonEmptyString(candidate.last_error, MAX_ERROR_LENGTH)) &&
    (candidate.provider_message_id === null || isNonEmptyString(candidate.provider_message_id)) &&
    isIsoDateTime(candidate.created_at) &&
    isIsoDateTime(candidate.updated_at)
  );
}
