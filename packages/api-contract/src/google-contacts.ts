/**
 * Contratos privados para la importación unidireccional de Google Contacts.
 *
 * El navegador solo recibe datos allowlisted para revisar propuestas. OAuth,
 * refresh tokens y las respuestas de People API permanecen en el Worker.
 */

export const GOOGLE_CONTACTS_ENDPOINT = "/api/v1/customer-contact-import/google" as const;
export const GOOGLE_CONTACTS_STATUS_ENDPOINT = `${GOOGLE_CONTACTS_ENDPOINT}/status` as const;
export const GOOGLE_CONTACTS_OAUTH_START_ENDPOINT =
  `${GOOGLE_CONTACTS_ENDPOINT}/oauth/start` as const;
export const GOOGLE_CONTACTS_DISCONNECT_ENDPOINT =
  `${GOOGLE_CONTACTS_ENDPOINT}/disconnect` as const;
export const GOOGLE_CONTACTS_SYNC_ENDPOINT = `${GOOGLE_CONTACTS_ENDPOINT}/sync` as const;
export const GOOGLE_CONTACTS_RUNS_ENDPOINT = `${GOOGLE_CONTACTS_ENDPOINT}/runs` as const;
export const GOOGLE_CONTACTS_PROPOSALS_ENDPOINT = `${GOOGLE_CONTACTS_ENDPOINT}/proposals` as const;
export const GOOGLE_CONTACTS_CONFIRM_ENDPOINT =
  `${GOOGLE_CONTACTS_PROPOSALS_ENDPOINT}/confirm` as const;
export const GOOGLE_CONTACTS_CALLBACK_ENDPOINT = "/auth/google-contacts/callback" as const;
export const GOOGLE_CONTACTS_PERMISSION = "customers.contacts.manage" as const;
export const GOOGLE_CONTACTS_SCOPE = "https://www.googleapis.com/auth/contacts.readonly" as const;
export const GOOGLE_CONTACTS_SYNC_INTERVAL_HOURS = 12 as const;

export const GOOGLE_CONTACTS_LIMITS = {
  max_scopes: 4,
  max_phones_per_contact: 20,
  max_proposals: 100,
  max_page_size: 1000,
  max_runs_page: 50,
  max_error_code: 100,
  max_resource_name: 300,
  max_display_name: 300,
  max_email: 320,
  max_phone: 80,
  max_source_etag: 300,
} as const;

export type GoogleContactsConnectionStatus =
  "disconnected" | "ready" | "reauthorization_required" | "error";

export type GoogleContactsSyncTrigger = "manual" | "scheduled";

export type GoogleContactsSyncRunStatus =
  "running" | "ready_for_review" | "no_changes" | "failed" | "cancelled";

export type GoogleContactProposalAction =
  "create_customer" | "link_customer" | "update_customer" | "mark_source_deleted" | "ignore";

export type GoogleContactProposalClassification =
  "new" | "exact_phone" | "exact_email" | "duplicate_source" | "local_conflict" | "invalid";

export type GoogleContactProposalDecision = "pending" | "accepted" | "rejected" | "superseded";

export type GoogleContactPhoneNormalizationStatus = "valid" | "ambiguous" | "invalid";

export type GoogleContactsErrorCode =
  | "configuration"
  | "authorization"
  | "reauthorization_required"
  | "temporary"
  | "invalid_response"
  | "expired_sync_token"
  | "lease_unavailable"
  | "conflict"
  | "unknown";

export interface GoogleContactPhone {
  readonly source_value: string;
  readonly canonical_e164: string | null;
  readonly source_primary: boolean;
  readonly type: string | null;
  readonly normalization_status: GoogleContactPhoneNormalizationStatus;
}

export interface GoogleContactProposal {
  readonly id: string;
  readonly run_id: string;
  readonly contact_record_id: string;
  readonly resource_name: string;
  readonly previous_resource_name: string | null;
  readonly source_display_name: string | null;
  readonly normalized_display_name: string | null;
  readonly source_email: string | null;
  readonly phones: readonly GoogleContactPhone[];
  readonly source_etag: string | null;
  readonly source_updated_at: string | null;
  readonly source_deleted_at: string | null;
  readonly action: GoogleContactProposalAction;
  readonly classification: GoogleContactProposalClassification;
  readonly candidate_customer_id: string | null;
  readonly candidate_customer_name: string | null;
  readonly candidate_customer_revision: number | null;
  readonly proposed_type: "persona" | "empresa";
  readonly proposed_name: string | null;
  readonly proposed_legal_name: string | null;
  readonly proposed_trade_name: string | null;
  readonly proposed_email: string | null;
  readonly proposed_phone: string | null;
  /** WhatsApp is deliberately false until the operator selects it. */
  readonly proposed_whatsapp_available: boolean;
  readonly conflicting_fields: readonly string[];
  readonly decision: GoogleContactProposalDecision;
  readonly decided_by: string | null;
  readonly decided_at: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface GoogleContactsConnectionSnapshot {
  readonly status: GoogleContactsConnectionStatus;
  readonly account_email_masked: string | null;
  readonly granted_scopes: readonly string[];
  readonly source_group_resource_name: string | null;
  readonly last_attempt_at: string | null;
  readonly last_success_at: string | null;
  readonly next_eligible_at: string | null;
  readonly last_error_code: GoogleContactsErrorCode | null;
  readonly running_run_id: string | null;
  readonly pending_proposal_count: number;
  readonly sync_interval_hours: number;
}

export interface GoogleContactsStatusResponse {
  readonly connection: GoogleContactsConnectionSnapshot;
  readonly request_id: string;
}

export interface GoogleContactsOAuthStartResponse {
  readonly authorization_url: string;
  readonly request_id: string;
}

export interface GoogleContactsDisconnectRequest {
  readonly confirm: true;
}

export interface GoogleContactsSyncRunSummary {
  readonly id: string;
  readonly trigger: GoogleContactsSyncTrigger;
  readonly status: GoogleContactsSyncRunStatus;
  readonly cursor_before: string | null;
  readonly cursor_after: string | null;
  readonly contacts_seen: number;
  readonly contacts_allowed: number;
  readonly proposals_created: number;
  readonly proposals_superseded: number;
  readonly invalid_count: number;
  readonly conflict_count: number;
  readonly started_at: string;
  readonly completed_at: string | null;
  readonly last_error_code: GoogleContactsErrorCode | null;
}

export interface GoogleContactsSyncResponse {
  readonly run: GoogleContactsSyncRunSummary;
  readonly request_id: string;
}

export interface GoogleContactsRunResponse {
  readonly run: GoogleContactsSyncRunSummary;
  readonly request_id: string;
}

export interface GoogleContactsProposalListResponse {
  readonly proposals: readonly GoogleContactProposal[];
  readonly total: number;
  readonly limit: number;
  readonly offset: number;
  readonly request_id: string;
}

export interface GoogleContactsProposalQuery {
  readonly decision?: GoogleContactProposalDecision;
  readonly classification?: GoogleContactProposalClassification;
  readonly limit: number;
  readonly offset: number;
}

export interface ConfirmGoogleContactProposal {
  readonly proposal_id: string;
  readonly decision: "accept" | "reject";
  readonly customer_id?: string;
  readonly customer_revision?: number;
  readonly customer_type?: "persona" | "empresa";
  readonly chosen_phone?: string | null;
  readonly normalized_name?: string | null;
  readonly email?: string | null;
  readonly whatsapp_available?: boolean;
  readonly field_resolutions?: Readonly<Record<string, "keep_customer" | "use_google">>;
}

export interface GoogleContactsConfirmRequest {
  readonly proposals: readonly ConfirmGoogleContactProposal[];
}

export interface GoogleContactsConfirmResult {
  readonly applied: readonly string[];
  readonly rejected: readonly string[];
  readonly conflicts: readonly string[];
  readonly superseded: readonly string[];
}

export interface GoogleContactsConfirmResponse {
  readonly result: GoogleContactsConfirmResult;
  readonly request_id: string;
}

const CONNECTION_STATUSES = new Set<GoogleContactsConnectionStatus>([
  "disconnected",
  "ready",
  "reauthorization_required",
  "error",
]);
const SYNC_TRIGGERS = new Set<GoogleContactsSyncTrigger>(["manual", "scheduled"]);
const RUN_STATUSES = new Set<GoogleContactsSyncRunStatus>([
  "running",
  "ready_for_review",
  "no_changes",
  "failed",
  "cancelled",
]);
const PROPOSAL_ACTIONS = new Set<GoogleContactProposalAction>([
  "create_customer",
  "link_customer",
  "update_customer",
  "mark_source_deleted",
  "ignore",
]);
const PROPOSAL_CLASSIFICATIONS = new Set<GoogleContactProposalClassification>([
  "new",
  "exact_phone",
  "exact_email",
  "duplicate_source",
  "local_conflict",
  "invalid",
]);
const PROPOSAL_DECISIONS = new Set<GoogleContactProposalDecision>([
  "pending",
  "accepted",
  "rejected",
  "superseded",
]);
const PHONE_STATUSES = new Set<GoogleContactPhoneNormalizationStatus>([
  "valid",
  "ambiguous",
  "invalid",
]);
const ERROR_CODES = new Set<GoogleContactsErrorCode>([
  "configuration",
  "authorization",
  "reauthorization_required",
  "temporary",
  "invalid_response",
  "expired_sync_token",
  "lease_unavailable",
  "conflict",
  "unknown",
]);
const FIELD_RESOLUTION_KEYS = new Set([
  "name",
  "legal_name",
  "trade_name",
  "phone",
  "email",
  "type",
  "whatsapp_available",
]);
const ISO_DATE_TIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const allowed = new Set(keys);
  return Object.keys(value).every((key) => allowed.has(key));
}

function isNonEmptyString(value: unknown, maxLength = 300): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= maxLength;
}

function isNullableString(value: unknown, maxLength = 300): value is string | null {
  return value === null || isNonEmptyString(value, maxLength);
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

function isSafePositiveInteger(value: unknown): value is number {
  return isSafeNonNegativeInteger(value) && value >= 1;
}

function isEmail(value: string): boolean {
  return (
    value.length <= GOOGLE_CONTACTS_LIMITS.max_email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
  );
}

export function isGoogleContactsConnectionStatus(
  value: unknown,
): value is GoogleContactsConnectionStatus {
  return (
    typeof value === "string" && CONNECTION_STATUSES.has(value as GoogleContactsConnectionStatus)
  );
}

export function isGoogleContactsErrorCode(value: unknown): value is GoogleContactsErrorCode {
  return typeof value === "string" && ERROR_CODES.has(value as GoogleContactsErrorCode);
}

export function isGoogleContactPhone(value: unknown): value is GoogleContactPhone {
  if (!isObject(value)) return false;
  return (
    hasOnlyKeys(value, [
      "source_value",
      "canonical_e164",
      "source_primary",
      "type",
      "normalization_status",
    ]) &&
    isNonEmptyString(value.source_value, GOOGLE_CONTACTS_LIMITS.max_phone) &&
    isNullableString(value.canonical_e164, GOOGLE_CONTACTS_LIMITS.max_phone) &&
    typeof value.source_primary === "boolean" &&
    isNullableString(value.type, 80) &&
    typeof value.normalization_status === "string" &&
    PHONE_STATUSES.has(value.normalization_status as GoogleContactPhoneNormalizationStatus)
  );
}

export function isGoogleContactProposal(value: unknown): value is GoogleContactProposal {
  if (!isObject(value)) return false;
  return (
    hasOnlyKeys(value, [
      "id",
      "run_id",
      "contact_record_id",
      "resource_name",
      "previous_resource_name",
      "source_display_name",
      "normalized_display_name",
      "source_email",
      "phones",
      "source_etag",
      "source_updated_at",
      "source_deleted_at",
      "action",
      "classification",
      "candidate_customer_id",
      "candidate_customer_name",
      "candidate_customer_revision",
      "proposed_type",
      "proposed_name",
      "proposed_legal_name",
      "proposed_trade_name",
      "proposed_email",
      "proposed_phone",
      "proposed_whatsapp_available",
      "conflicting_fields",
      "decision",
      "decided_by",
      "decided_at",
      "created_at",
      "updated_at",
    ]) &&
    isNonEmptyString(value.id) &&
    isNonEmptyString(value.run_id) &&
    isNonEmptyString(value.contact_record_id) &&
    isNonEmptyString(value.resource_name, GOOGLE_CONTACTS_LIMITS.max_resource_name) &&
    isNullableString(value.previous_resource_name, GOOGLE_CONTACTS_LIMITS.max_resource_name) &&
    isNullableString(value.source_display_name, GOOGLE_CONTACTS_LIMITS.max_display_name) &&
    isNullableString(value.normalized_display_name, GOOGLE_CONTACTS_LIMITS.max_display_name) &&
    (value.source_email === null ||
      (isNonEmptyString(value.source_email, GOOGLE_CONTACTS_LIMITS.max_email) &&
        isEmail(value.source_email))) &&
    Array.isArray(value.phones) &&
    value.phones.length <= GOOGLE_CONTACTS_LIMITS.max_phones_per_contact &&
    value.phones.every(isGoogleContactPhone) &&
    isNullableString(value.source_etag, GOOGLE_CONTACTS_LIMITS.max_source_etag) &&
    (value.source_updated_at === null || isIsoDateTime(value.source_updated_at)) &&
    (value.source_deleted_at === null || isIsoDateTime(value.source_deleted_at)) &&
    typeof value.action === "string" &&
    PROPOSAL_ACTIONS.has(value.action as GoogleContactProposalAction) &&
    typeof value.classification === "string" &&
    PROPOSAL_CLASSIFICATIONS.has(value.classification as GoogleContactProposalClassification) &&
    isNullableString(value.candidate_customer_id) &&
    isNullableString(value.candidate_customer_name) &&
    (value.candidate_customer_revision === null ||
      isSafePositiveInteger(value.candidate_customer_revision)) &&
    (value.proposed_type === "persona" || value.proposed_type === "empresa") &&
    isNullableString(value.proposed_name, 300) &&
    isNullableString(value.proposed_legal_name, 300) &&
    isNullableString(value.proposed_trade_name, 300) &&
    (value.proposed_email === null ||
      (isNonEmptyString(value.proposed_email, GOOGLE_CONTACTS_LIMITS.max_email) &&
        isEmail(value.proposed_email))) &&
    isNullableString(value.proposed_phone, GOOGLE_CONTACTS_LIMITS.max_phone) &&
    value.proposed_whatsapp_available === false &&
    Array.isArray(value.conflicting_fields) &&
    value.conflicting_fields.every((field) => isNonEmptyString(field, 80)) &&
    typeof value.decision === "string" &&
    PROPOSAL_DECISIONS.has(value.decision as GoogleContactProposalDecision) &&
    isNullableString(value.decided_by) &&
    (value.decided_at === null || isIsoDateTime(value.decided_at)) &&
    isIsoDateTime(value.created_at) &&
    isIsoDateTime(value.updated_at)
  );
}

export function isGoogleContactsConnectionSnapshot(
  value: unknown,
): value is GoogleContactsConnectionSnapshot {
  if (!isObject(value)) return false;
  return (
    hasOnlyKeys(value, [
      "status",
      "account_email_masked",
      "granted_scopes",
      "source_group_resource_name",
      "last_attempt_at",
      "last_success_at",
      "next_eligible_at",
      "last_error_code",
      "running_run_id",
      "pending_proposal_count",
      "sync_interval_hours",
    ]) &&
    isGoogleContactsConnectionStatus(value.status) &&
    isNullableString(value.account_email_masked, GOOGLE_CONTACTS_LIMITS.max_email) &&
    Array.isArray(value.granted_scopes) &&
    value.granted_scopes.length <= GOOGLE_CONTACTS_LIMITS.max_scopes &&
    value.granted_scopes.every((scope) => isNonEmptyString(scope, 200)) &&
    isNullableString(value.source_group_resource_name, GOOGLE_CONTACTS_LIMITS.max_resource_name) &&
    (value.last_attempt_at === null || isIsoDateTime(value.last_attempt_at)) &&
    (value.last_success_at === null || isIsoDateTime(value.last_success_at)) &&
    (value.next_eligible_at === null || isIsoDateTime(value.next_eligible_at)) &&
    (value.last_error_code === null || isGoogleContactsErrorCode(value.last_error_code)) &&
    isNullableString(value.running_run_id) &&
    isSafeNonNegativeInteger(value.pending_proposal_count) &&
    value.pending_proposal_count <= 1_000_000 &&
    value.sync_interval_hours === GOOGLE_CONTACTS_SYNC_INTERVAL_HOURS
  );
}

export function isGoogleContactsStatusResponse(
  value: unknown,
): value is GoogleContactsStatusResponse {
  if (!isObject(value)) return false;
  return (
    hasOnlyKeys(value, ["connection", "request_id"]) &&
    isGoogleContactsConnectionSnapshot(value.connection) &&
    isNonEmptyString(value.request_id)
  );
}

export function isGoogleContactsOAuthStartResponse(
  value: unknown,
): value is GoogleContactsOAuthStartResponse {
  if (!isObject(value)) return false;
  return (
    hasOnlyKeys(value, ["authorization_url", "request_id"]) &&
    isNonEmptyString(value.authorization_url, 2_000) &&
    isNonEmptyString(value.request_id)
  );
}

export function isGoogleContactsDisconnectRequest(
  value: unknown,
): value is GoogleContactsDisconnectRequest {
  return isObject(value) && hasOnlyKeys(value, ["confirm"]) && value.confirm === true;
}

export function isGoogleContactsSyncRunSummary(
  value: unknown,
): value is GoogleContactsSyncRunSummary {
  if (!isObject(value)) return false;
  return (
    hasOnlyKeys(value, [
      "id",
      "trigger",
      "status",
      "cursor_before",
      "cursor_after",
      "contacts_seen",
      "contacts_allowed",
      "proposals_created",
      "proposals_superseded",
      "invalid_count",
      "conflict_count",
      "started_at",
      "completed_at",
      "last_error_code",
    ]) &&
    isNonEmptyString(value.id) &&
    typeof value.trigger === "string" &&
    SYNC_TRIGGERS.has(value.trigger as GoogleContactsSyncTrigger) &&
    typeof value.status === "string" &&
    RUN_STATUSES.has(value.status as GoogleContactsSyncRunStatus) &&
    isNullableString(value.cursor_before, 500) &&
    isNullableString(value.cursor_after, 500) &&
    isSafeNonNegativeInteger(value.contacts_seen) &&
    isSafeNonNegativeInteger(value.contacts_allowed) &&
    isSafeNonNegativeInteger(value.proposals_created) &&
    isSafeNonNegativeInteger(value.proposals_superseded) &&
    isSafeNonNegativeInteger(value.invalid_count) &&
    isSafeNonNegativeInteger(value.conflict_count) &&
    isIsoDateTime(value.started_at) &&
    (value.completed_at === null || isIsoDateTime(value.completed_at)) &&
    (value.last_error_code === null || isGoogleContactsErrorCode(value.last_error_code))
  );
}

export function isGoogleContactsSyncResponse(value: unknown): value is GoogleContactsSyncResponse {
  if (!isObject(value)) return false;
  return (
    hasOnlyKeys(value, ["run", "request_id"]) &&
    isGoogleContactsSyncRunSummary(value.run) &&
    isNonEmptyString(value.request_id)
  );
}

export function isGoogleContactsRunResponse(value: unknown): value is GoogleContactsRunResponse {
  return isGoogleContactsSyncResponse(value);
}

export function isGoogleContactsProposalListResponse(
  value: unknown,
): value is GoogleContactsProposalListResponse {
  if (!isObject(value)) return false;
  return (
    hasOnlyKeys(value, ["proposals", "total", "limit", "offset", "request_id"]) &&
    Array.isArray(value.proposals) &&
    value.proposals.length <= GOOGLE_CONTACTS_LIMITS.max_proposals &&
    value.proposals.every(isGoogleContactProposal) &&
    isSafeNonNegativeInteger(value.total) &&
    isSafePositiveInteger(value.limit) &&
    value.limit <= GOOGLE_CONTACTS_LIMITS.max_proposals &&
    isSafeNonNegativeInteger(value.offset) &&
    isNonEmptyString(value.request_id)
  );
}

function parseBoundedInteger(
  value: string | null,
  fallback: number,
  maximum: number,
): number | undefined {
  if (value === null) return fallback;
  if (!/^\d+$/u.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 && parsed <= maximum ? parsed : undefined;
}

export function parseGoogleContactsProposalQuery(
  params: URLSearchParams,
): GoogleContactsProposalQuery | undefined {
  const allowed = new Set(["decision", "classification", "limit", "offset"]);
  const seen = new Set<string>();
  for (const key of params.keys()) {
    if (!allowed.has(key) || seen.has(key)) return undefined;
    seen.add(key);
  }
  const rawDecision = params.get("decision");
  const rawClassification = params.get("classification");
  const decision = rawDecision === null ? undefined : rawDecision;
  const classification = rawClassification === null ? undefined : rawClassification;
  if (
    decision !== undefined &&
    !PROPOSAL_DECISIONS.has(decision as GoogleContactProposalDecision)
  ) {
    return undefined;
  }
  if (
    classification !== undefined &&
    !PROPOSAL_CLASSIFICATIONS.has(classification as GoogleContactProposalClassification)
  ) {
    return undefined;
  }
  const limit = parseBoundedInteger(params.get("limit"), 50, GOOGLE_CONTACTS_LIMITS.max_proposals);
  const offset = parseBoundedInteger(params.get("offset"), 0, Number.MAX_SAFE_INTEGER);
  if (limit === undefined || limit < 1 || offset === undefined) return undefined;
  return {
    decision: decision as GoogleContactProposalDecision | undefined,
    classification: classification as GoogleContactProposalClassification | undefined,
    limit,
    offset,
  };
}

function isFieldResolutions(
  value: unknown,
): value is Readonly<Record<string, "keep_customer" | "use_google">> {
  if (!isObject(value)) return false;
  return Object.entries(value).every(
    ([key, resolution]) =>
      FIELD_RESOLUTION_KEYS.has(key) &&
      (resolution === "keep_customer" || resolution === "use_google"),
  );
}

export function isConfirmGoogleContactProposal(
  value: unknown,
): value is ConfirmGoogleContactProposal {
  if (!isObject(value)) return false;
  const allowed = [
    "proposal_id",
    "decision",
    "customer_id",
    "customer_revision",
    "customer_type",
    "chosen_phone",
    "normalized_name",
    "email",
    "whatsapp_available",
    "field_resolutions",
  ];
  if (!hasOnlyKeys(value, allowed) || !isNonEmptyString(value.proposal_id, 200)) return false;
  if (value.decision !== "accept" && value.decision !== "reject") return false;
  if (value.customer_id !== undefined && !isNonEmptyString(value.customer_id, 200)) return false;
  if (
    value.customer_revision !== undefined &&
    (!isSafePositiveInteger(value.customer_revision) || value.customer_revision > 1_000_000_000)
  ) {
    return false;
  }
  if (
    value.customer_type !== undefined &&
    value.customer_type !== "persona" &&
    value.customer_type !== "empresa"
  ) {
    return false;
  }
  if (
    value.chosen_phone !== undefined &&
    !isNullableString(value.chosen_phone, GOOGLE_CONTACTS_LIMITS.max_phone)
  ) {
    return false;
  }
  if (value.normalized_name !== undefined && !isNullableString(value.normalized_name, 300))
    return false;
  if (
    value.email !== undefined &&
    !(value.email === null || (isNonEmptyString(value.email, 320) && isEmail(value.email)))
  ) {
    return false;
  }
  if (value.whatsapp_available !== undefined && typeof value.whatsapp_available !== "boolean")
    return false;
  if (value.field_resolutions !== undefined && !isFieldResolutions(value.field_resolutions))
    return false;
  return true;
}

export function isGoogleContactsConfirmRequest(
  value: unknown,
): value is GoogleContactsConfirmRequest {
  if (!isObject(value) || !hasOnlyKeys(value, ["proposals"]) || !Array.isArray(value.proposals)) {
    return false;
  }
  return (
    value.proposals.length >= 1 &&
    value.proposals.length <= GOOGLE_CONTACTS_LIMITS.max_proposals &&
    value.proposals.every(isConfirmGoogleContactProposal) &&
    new Set(value.proposals.map((proposal) => proposal.proposal_id)).size === value.proposals.length
  );
}

export function isGoogleContactsConfirmResponse(
  value: unknown,
): value is GoogleContactsConfirmResponse {
  if (!isObject(value) || !hasOnlyKeys(value, ["result", "request_id"])) return false;
  const result = value.result;
  if (!isObject(result)) return false;
  return (
    hasOnlyKeys(result, ["applied", "rejected", "conflicts", "superseded"]) &&
    [result.applied, result.rejected, result.conflicts, result.superseded].every(
      (ids) =>
        Array.isArray(ids) &&
        ids.length <= GOOGLE_CONTACTS_LIMITS.max_proposals &&
        ids.every((id) => isNonEmptyString(id, 200)),
    ) &&
    isNonEmptyString(value.request_id)
  );
}
