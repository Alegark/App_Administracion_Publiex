import {
  normalizeCustomerPhone,
  type ConfirmGoogleContactProposal,
  type GoogleContactPhone,
  type GoogleContactProposal,
  type GoogleContactProposalAction,
  type GoogleContactProposalClassification,
  type GoogleContactsConnectionSnapshot,
  type GoogleContactsErrorCode,
  type GoogleContactsProposalListResponse,
  GOOGLE_CONTACTS_SYNC_INTERVAL_HOURS,
  type GoogleContactsSyncRunStatus,
  type GoogleContactsSyncRunSummary,
  type GoogleContactsSyncTrigger,
} from "@publiex/api-contract";
import type { GoogleContactPerson, GoogleContactsPage } from "./google-contacts-provider";
import {
  inTransaction,
  RecordNotFoundError,
  RevisionConflictError,
  systemClock,
  TursoUnavailableError,
} from "./turso";
import type { SqlRow, TursoClock, TursoExecutor } from "./turso";

const CONNECTION_ID = "google-contacts-v1";
const LEASE_DURATION_MS = 15 * 60 * 1000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface GoogleContactConnectionDetails {
  readonly subjectHash: string;
  readonly accountEmailMasked: string | null;
  readonly encryptedRefreshToken: string;
  readonly tokenIv: string;
  readonly tokenKeyVersion: number;
  readonly grantedScopes: readonly string[];
  readonly sourceGroupResourceName?: string | null;
  readonly actor: string;
  readonly requestId: string;
}

export interface GoogleContactsLease {
  readonly connectionId: string;
  readonly leaseOwner: string;
  readonly leaseExpiresAt: string;
}

export interface GoogleContactsRunHandle {
  readonly id: string;
  readonly connectionId: string;
  readonly trigger: GoogleContactsSyncTrigger;
  readonly actor: string;
  readonly requestId: string;
  readonly cursorBefore: string | null;
}

export interface GoogleContactsRepositorySummary {
  readonly contactsSeen: number;
  readonly contactsAllowed: number;
  readonly proposalsCreated: number;
  readonly proposalsSuperseded: number;
  readonly invalidCount: number;
  readonly conflictCount: number;
}

export interface GoogleContactsRunPageResult {
  readonly nextPageToken: string | null;
  readonly nextSyncToken: string | null;
  readonly contactsSeen: number;
  readonly contactsAllowed: number;
}

interface ConnectionRow extends SqlRow {
  readonly id: string;
  readonly status: string;
  readonly account_email_masked: string | null;
  readonly granted_scopes: string;
  readonly source_group_resource_name: string | null;
  readonly sync_token: string | null;
  readonly sync_parameters_version: string;
  readonly last_attempt_at: string | null;
  readonly last_success_at: string | null;
  readonly next_eligible_at: string | null;
  readonly last_error_code: string | null;
  readonly lease_owner: string | null;
  readonly lease_expires_at: string | null;
  readonly revision: number;
  readonly encrypted_refresh_token: string | null;
  readonly token_iv: string | null;
  readonly token_key_version: number;
}

interface RecordRow extends SqlRow {
  readonly id: string;
  readonly connection_id: string;
  readonly resource_name: string;
  readonly previous_resource_name: string | null;
  readonly source_etag: string | null;
  readonly source_updated_at: string | null;
  readonly source_deleted_at: string | null;
  readonly source_display_name: string | null;
  readonly normalized_display_name: string | null;
  readonly primary_email: string | null;
}

interface LinkRow extends SqlRow {
  readonly id: string;
  readonly contact_record_id: string;
  readonly customer_id: string;
  readonly status: string;
  readonly chosen_phone: string | null;
  readonly last_applied_name: string | null;
  readonly last_applied_phone: string | null;
  readonly last_applied_email: string | null;
  readonly last_applied_whatsapp_available: number;
}

interface ProposalRow extends SqlRow {
  readonly id: string;
  readonly run_id: string;
  readonly contact_record_id: string;
  readonly resource_name: string;
  readonly previous_resource_name: string | null;
  readonly source_display_name: string | null;
  readonly normalized_display_name: string | null;
  readonly source_email: string | null;
  readonly source_etag: string | null;
  readonly source_updated_at: string | null;
  readonly source_deleted_at: string | null;
  readonly phones_json: string;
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
  readonly proposed_whatsapp_available: number;
  readonly conflicting_fields_json: string;
  readonly decision: "pending" | "accepted" | "rejected" | "superseded";
  readonly decided_by: string | null;
  readonly decided_at: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

function nullableText(value: unknown, maxLength = 500): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized.length > 0 && normalized.length <= maxLength ? normalized : null;
}

/** Normalizes display names without changing case, punctuation or emoji. */
export function normalizeGoogleContactName(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const normalized = value
    .normalize("NFKC")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/gu, "")
    .replace(/\s+/gu, " ")
    .trim();
  return normalized || null;
}

export function normalizeGoogleContactEmail(value: unknown): string | null {
  const normalized = nullableText(value, 320)?.toLowerCase() ?? null;
  return normalized && EMAIL_PATTERN.test(normalized) ? normalized : null;
}

export function maskGoogleContactEmail(value: string | null | undefined): string | null {
  const email = normalizeGoogleContactEmail(value);
  if (!email) return null;
  const [local, domain] = email.split("@") as [string, string];
  const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visible}${"•".repeat(Math.max(1, Math.min(local.length - visible.length, 4)))}@${domain}`;
}

function nameFromPerson(person: GoogleContactPerson): string | null {
  const preferred = person.names.find((name) => name.primary) ?? person.names[0];
  if (!preferred) return null;
  return normalizeGoogleContactName(
    preferred.displayName ?? [preferred.givenName, preferred.familyName].filter(Boolean).join(" "),
  );
}

function emailFromPerson(person: GoogleContactPerson): string | null {
  const preferred = person.emails.find((email) => email.primary) ?? person.emails[0];
  return normalizeGoogleContactEmail(preferred?.value);
}

function normalizePersonPhone(value: { value: string; canonicalForm: string | null }): {
  readonly canonical: string | null;
  readonly status: "valid" | "ambiguous" | "invalid";
} {
  const canonical = normalizeCustomerPhone(value.canonicalForm ?? "");
  if (canonical) return { canonical, status: "valid" };
  const visible = value.value.trim();
  if (!visible) return { canonical: null, status: "invalid" };
  // A non-empty international-looking number without a plus is deliberately
  // ambiguous; the customer contract only resolves known Venezuelan fallback.
  const fallback = normalizeCustomerPhone(visible);
  return fallback
    ? { canonical: fallback, status: "valid" }
    : { canonical: null, status: /\d/.test(visible) ? "ambiguous" : "invalid" };
}

function phoneProjection(person: GoogleContactPerson): GoogleContactPhone[] {
  return person.phones.slice(0, 20).map((phone) => {
    const normalized = normalizePersonPhone(phone);
    return {
      source_value: phone.value,
      canonical_e164: normalized.canonical,
      source_primary: phone.primary,
      type: phone.type,
      normalization_status: normalized.status,
    };
  });
}

function parseJsonArray<T>(value: unknown): T[] {
  if (typeof value !== "string") return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function scopesFromRow(value: unknown): string[] {
  return parseJsonArray<unknown>(value).filter((item): item is string => typeof item === "string");
}

function addHours(iso: string, hours: number): string {
  const date = new Date(iso);
  date.setTime(date.getTime() + hours * 60 * 60 * 1000);
  return date.toISOString();
}

function addMilliseconds(iso: string, milliseconds: number): string {
  const date = new Date(iso);
  date.setTime(date.getTime() + milliseconds);
  return date.toISOString();
}

function rowToConnectionSnapshot(
  row: ConnectionRow | undefined,
  pendingProposalCount: number,
  runningRunId: string | null,
): GoogleContactsConnectionSnapshot {
  if (!row) {
    return {
      status: "disconnected",
      account_email_masked: null,
      granted_scopes: [],
      source_group_resource_name: null,
      last_attempt_at: null,
      last_success_at: null,
      next_eligible_at: null,
      last_error_code: null,
      running_run_id: runningRunId,
      pending_proposal_count: pendingProposalCount,
      sync_interval_hours: GOOGLE_CONTACTS_SYNC_INTERVAL_HOURS,
    };
  }
  const status =
    row.status === "ready" || row.status === "reauthorization_required" || row.status === "error"
      ? row.status
      : "disconnected";
  const errorCodes = new Set<GoogleContactsErrorCode>([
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
  return {
    status,
    account_email_masked: nullableText(row.account_email_masked, 320),
    granted_scopes: scopesFromRow(row.granted_scopes),
    source_group_resource_name: nullableText(row.source_group_resource_name, 300),
    last_attempt_at: nullableText(row.last_attempt_at, 80),
    last_success_at: nullableText(row.last_success_at, 80),
    next_eligible_at: nullableText(row.next_eligible_at, 80),
    last_error_code: errorCodes.has(row.last_error_code as GoogleContactsErrorCode)
      ? (row.last_error_code as GoogleContactsErrorCode)
      : null,
    running_run_id: runningRunId,
    pending_proposal_count: pendingProposalCount,
    sync_interval_hours: GOOGLE_CONTACTS_SYNC_INTERVAL_HOURS,
  };
}

function customerDisplayName(row: SqlRow | undefined): string | null {
  if (!row) return null;
  if (row.type === "empresa") {
    return nullableText(row.legal_name) ?? nullableText(row.trade_name) ?? nullableText(row.name);
  }
  return nullableText(row.name) ?? nullableText(row.legal_name) ?? nullableText(row.trade_name);
}

function currentCustomerDisplayName(customer: {
  readonly type?: string | null;
  readonly name: string | null;
  readonly legal_name?: string | null;
  readonly trade_name?: string | null;
}): string | null {
  if (customer.type === "empresa") {
    return customer.legal_name ?? customer.trade_name ?? customer.name ?? null;
  }
  return customer.name ?? customer.legal_name ?? customer.trade_name ?? null;
}

function rowToRun(row: SqlRow): GoogleContactsSyncRunSummary {
  const status = row.status as GoogleContactsSyncRunStatus;
  return {
    id: String(row.id),
    trigger: row.trigger as GoogleContactsSyncTrigger,
    status,
    cursor_before: nullableText(row.cursor_before, 2_000),
    cursor_after: nullableText(row.cursor_after, 2_000),
    contacts_seen: Number(row.contacts_seen ?? 0),
    contacts_allowed: Number(row.contacts_allowed ?? 0),
    proposals_created: Number(row.proposals_created ?? 0),
    proposals_superseded: Number(row.proposals_superseded ?? 0),
    invalid_count: Number(row.invalid_count ?? 0),
    conflict_count: Number(row.conflict_count ?? 0),
    started_at: String(row.started_at),
    completed_at: nullableText(row.completed_at, 80),
    last_error_code: nullableText(row.last_error_code, 100) as GoogleContactsErrorCode | null,
  };
}

function rowToProposal(row: ProposalRow): GoogleContactProposal {
  const phones = parseJsonArray<GoogleContactPhone>(row.phones_json);
  const conflicts = parseJsonArray<unknown>(row.conflicting_fields_json).filter(
    (field): field is string => typeof field === "string",
  );
  return {
    id: String(row.id),
    run_id: String(row.run_id),
    contact_record_id: String(row.contact_record_id),
    resource_name: String(row.resource_name),
    previous_resource_name: nullableText(row.previous_resource_name, 300),
    source_display_name: nullableText(row.source_display_name, 300),
    normalized_display_name: nullableText(row.normalized_display_name, 300),
    source_email: normalizeGoogleContactEmail(row.source_email),
    phones,
    source_etag: nullableText(row.source_etag, 300),
    source_updated_at: nullableText(row.source_updated_at, 80),
    source_deleted_at: nullableText(row.source_deleted_at, 80),
    action: row.action,
    classification: row.classification,
    candidate_customer_id: nullableText(row.candidate_customer_id, 200),
    candidate_customer_name: nullableText(row.candidate_customer_name, 300),
    candidate_customer_revision:
      row.candidate_customer_revision === null ? null : Number(row.candidate_customer_revision),
    proposed_type: row.proposed_type,
    proposed_name: nullableText(row.proposed_name, 300),
    proposed_legal_name: nullableText(row.proposed_legal_name, 300),
    proposed_trade_name: nullableText(row.proposed_trade_name, 300),
    proposed_email: normalizeGoogleContactEmail(row.proposed_email),
    proposed_phone: nullableText(row.proposed_phone, 80),
    proposed_whatsapp_available: false,
    conflicting_fields: conflicts,
    decision: row.decision,
    decided_by: nullableText(row.decided_by, 200),
    decided_at: nullableText(row.decided_at, 80),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function existingPhoneSet(phones: readonly GoogleContactPhone[]): Set<string> {
  return new Set(
    phones.map((phone) => phone.canonical_e164).filter((value): value is string => !!value),
  );
}

export class GoogleContactsRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock = systemClock,
  ) {}

  async getConnection(): Promise<ConnectionRow | undefined> {
    const result = await this.executor.execute(
      "SELECT * FROM google_contact_connections WHERE provider = 'google_people' LIMIT 1",
    );
    return result.rows[0] as ConnectionRow | undefined;
  }

  async getStatus(): Promise<GoogleContactsConnectionSnapshot> {
    const connection = await this.getConnection();
    const pending = await this.executor.execute(
      "SELECT COUNT(*) AS total FROM google_contact_proposals WHERE decision = 'pending'",
    );
    const running = await this.executor.execute(
      "SELECT id FROM google_contact_sync_runs WHERE status = 'running' ORDER BY started_at DESC LIMIT 1",
    );
    return rowToConnectionSnapshot(
      connection,
      Number(pending.rows[0]?.total ?? 0),
      running.rows[0]?.id ? String(running.rows[0].id) : null,
    );
  }

  async saveConnected(details: GoogleContactConnectionDetails): Promise<void> {
    const now = this.clock.nowIso();
    const scopes = JSON.stringify([...new Set(details.grantedScopes)].slice(0, 4));
    await inTransaction(this.executor, async (transaction) => {
      const existing = await transaction.execute(
        "SELECT id FROM google_contact_connections WHERE provider = 'google_people' LIMIT 1",
      );
      if (existing.rows[0]) {
        await transaction.execute(
          `UPDATE google_contact_connections
           SET google_subject_hash = ?, account_email_masked = ?, status = 'ready',
               encrypted_refresh_token = ?, token_iv = ?, token_key_version = ?,
               granted_scopes = ?, source_group_resource_name = ?, last_error_code = NULL,
               revision = revision + 1, updated_at = ?, updated_by_subject = ?
           WHERE id = ?`,
          [
            details.subjectHash,
            details.accountEmailMasked,
            details.encryptedRefreshToken,
            details.tokenIv,
            details.tokenKeyVersion,
            scopes,
            details.sourceGroupResourceName ?? null,
            now,
            details.actor,
            existing.rows[0].id,
          ],
        );
      } else {
        await transaction.execute(
          `INSERT INTO google_contact_connections
           (id, provider, google_subject_hash, account_email_masked, status,
            encrypted_refresh_token, token_iv, token_key_version, granted_scopes,
            source_group_resource_name, sync_parameters_version, revision,
            created_at, updated_at, created_by_subject, updated_by_subject)
           VALUES (?, 'google_people', ?, ?, 'ready', ?, ?, ?, ?, ?, 'v1', 1, ?, ?, ?, ?)`,
          [
            CONNECTION_ID,
            details.subjectHash,
            details.accountEmailMasked,
            details.encryptedRefreshToken,
            details.tokenIv,
            details.tokenKeyVersion,
            scopes,
            details.sourceGroupResourceName ?? null,
            now,
            now,
            details.actor,
            details.actor,
          ],
        );
      }
      await this.audit(
        transaction,
        details.actor,
        "google_contact_connections",
        CONNECTION_ID,
        "connect",
        details.requestId,
        now,
      );
    });
  }

  async disconnect(actor: string, requestId: string): Promise<void> {
    await inTransaction(this.executor, (transaction) =>
      this.disconnectInTransaction(transaction, actor, requestId),
    );
  }

  async disconnectInTransaction(
    transaction: TursoExecutor,
    actor: string,
    requestId: string,
  ): Promise<void> {
    const now = this.clock.nowIso();
    await transaction.execute(
      `UPDATE google_contact_connections
       SET status = 'disconnected', encrypted_refresh_token = NULL, token_iv = NULL,
           sync_token = NULL, next_eligible_at = NULL, lease_owner = NULL,
           lease_expires_at = NULL, last_error_code = NULL, revision = revision + 1,
           updated_at = ?, updated_by_subject = ?
       WHERE provider = 'google_people'`,
      [now, actor],
    );
    await this.audit(
      transaction,
      actor,
      "google_contact_connections",
      CONNECTION_ID,
      "disconnect",
      requestId,
      now,
    );
  }

  async markConnectionError(
    status: "reauthorization_required" | "error",
    code: GoogleContactsErrorCode,
    actor: string,
    requestId: string,
  ): Promise<void> {
    const now = this.clock.nowIso();
    await this.executor.execute(
      `UPDATE google_contact_connections
       SET status = ?, last_error_code = ?, revision = revision + 1,
           updated_at = ?, updated_by_subject = ?
       WHERE provider = 'google_people'`,
      [status, code, now, actor],
    );
    await this.audit(
      this.executor,
      actor,
      "google_contact_connections",
      CONNECTION_ID,
      "error",
      requestId,
      now,
      {
        error_code: code,
      },
    );
  }

  async createOAuthState(
    stateHash: string,
    accessSub: string,
    sessionHash: string | null,
    redirectUri: string,
    expiresAt: string,
  ): Promise<void> {
    await this.executor.execute(
      `INSERT INTO google_contact_oauth_states
       (state_hash, access_sub, session_hash, redirect_uri, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [stateHash, accessSub, sessionHash, redirectUri, this.clock.nowIso(), expiresAt],
    );
  }

  async consumeOAuthState(
    stateHash: string,
    accessSub: string,
    nowIso = this.clock.nowIso(),
  ): Promise<{ readonly redirectUri: string; readonly sessionHash: string | null } | undefined> {
    return inTransaction(this.executor, async (transaction) => {
      const result = await transaction.execute(
        `SELECT redirect_uri, session_hash FROM google_contact_oauth_states
         WHERE state_hash = ? AND access_sub = ? AND consumed_at IS NULL AND expires_at > ?
         LIMIT 1`,
        [stateHash, accessSub, nowIso],
      );
      const row = result.rows[0];
      if (!row) return undefined;
      const consumed = await transaction.execute(
        "UPDATE google_contact_oauth_states SET consumed_at = ? WHERE state_hash = ? AND consumed_at IS NULL",
        [nowIso, stateHash],
      );
      if (consumed.rowsAffected !== 1) return undefined;
      return {
        redirectUri: String(row.redirect_uri),
        sessionHash: nullableText(row.session_hash, 64),
      };
    });
  }

  async claimLease(
    owner: string,
    trigger: GoogleContactsSyncTrigger,
    requestId: string,
    nowIso = this.clock.nowIso(),
  ): Promise<GoogleContactsLease | undefined> {
    const expiresAt = addMilliseconds(nowIso, LEASE_DURATION_MS);
    const connection = await this.getConnection();
    if (!connection || connection.status !== "ready") return undefined;
    const eligible =
      trigger === "manual"
        ? true
        : !connection.next_eligible_at || connection.next_eligible_at <= nowIso;
    if (!eligible) return undefined;
    const result = await this.executor.execute(
      `UPDATE google_contact_connections
       SET lease_owner = ?, lease_expires_at = ?, last_attempt_at = ?,
           revision = revision + 1, updated_at = ?, updated_by_subject = ?
       WHERE id = ? AND status = 'ready'
         AND (lease_expires_at IS NULL OR lease_expires_at <= ?)
         AND (? = 'manual' OR next_eligible_at IS NULL OR next_eligible_at <= ?)`,
      [owner, expiresAt, nowIso, nowIso, owner, connection.id, nowIso, trigger, nowIso],
    );
    if (result.rowsAffected !== 1) return undefined;
    void requestId;
    return { connectionId: connection.id, leaseOwner: owner, leaseExpiresAt: expiresAt };
  }

  async beginRun(
    lease: GoogleContactsLease,
    trigger: GoogleContactsSyncTrigger,
    actor: string,
    requestId: string,
  ): Promise<GoogleContactsRunHandle> {
    const connection = await this.getConnection();
    if (!connection || connection.id !== lease.connectionId) throw new RecordNotFoundError();
    const id = this.clock.uuid();
    const now = this.clock.nowIso();
    await this.executor.execute(
      `INSERT INTO google_contact_sync_runs
       (id, connection_id, trigger, status, cursor_before, started_at, actor_subject, request_id)
       VALUES (?, ?, ?, 'running', ?, ?, ?, ?)`,
      [id, lease.connectionId, trigger, connection.sync_token, now, actor, requestId],
    );
    return {
      id,
      connectionId: lease.connectionId,
      trigger,
      actor,
      requestId,
      cursorBefore: connection.sync_token,
    };
  }

  async stagePage(
    run: GoogleContactsRunHandle,
    page: GoogleContactsPage,
    nowIso = this.clock.nowIso(),
  ): Promise<GoogleContactsRunPageResult> {
    return inTransaction(this.executor, async (transaction) => {
      let allowed = 0;
      for (const person of page.connections) {
        const record = await this.upsertRecord(transaction, run, person, nowIso);
        if (record) allowed += 1;
      }
      return {
        nextPageToken: page.nextPageToken,
        nextSyncToken: page.nextSyncToken,
        contactsSeen: page.connections.length,
        contactsAllowed: allowed,
      };
    });
  }

  private async upsertRecord(
    transaction: TursoExecutor,
    run: GoogleContactsRunHandle,
    person: GoogleContactPerson,
    nowIso: string,
  ): Promise<RecordRow | undefined> {
    const previous = person.previousResourceNames[0] ?? null;
    const identityNames = [...new Set([person.resourceName, ...person.previousResourceNames])];
    const identityPlaceholders = identityNames.map(() => "?").join(", ");
    const existingResult = await transaction.execute(
      `SELECT * FROM google_contact_records
       WHERE connection_id = ?
         AND (resource_name IN (${identityPlaceholders})
           OR previous_resource_name IN (${identityPlaceholders}))
       ORDER BY id LIMIT 1`,
      [run.connectionId, ...identityNames, ...identityNames],
    );
    const current = existingResult.rows[0] as RecordRow | undefined;
    const name = nameFromPerson(person);
    const email = emailFromPerson(person);
    const deletedAt = person.deleted ? nowIso : null;
    const updatedAt = nullableText(person.updatedAt, 80);
    const recordId = current?.id ?? this.clock.uuid();
    if (current) {
      await transaction.execute(
        `UPDATE google_contact_records
         SET resource_name = ?, previous_resource_name = ?, source_etag = ?,
             source_updated_at = ?, source_deleted_at = ?, source_display_name = ?,
             normalized_display_name = ?, primary_email = ?, last_seen_at = ?,
             last_sync_run_id = ?
         WHERE id = ?`,
        [
          person.resourceName,
          previous,
          person.etag,
          updatedAt,
          deletedAt,
          name,
          name,
          email,
          nowIso,
          run.id,
          current.id,
        ],
      );
      await transaction.execute("DELETE FROM google_contact_phones WHERE record_id = ?", [
        current.id,
      ]);
    } else {
      await transaction.execute(
        `INSERT INTO google_contact_records
         (id, connection_id, resource_name, previous_resource_name, source_etag,
          source_updated_at, source_deleted_at, source_display_name,
          normalized_display_name, primary_email, first_seen_at, last_seen_at,
          last_sync_run_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          recordId,
          run.connectionId,
          person.resourceName,
          previous,
          person.etag,
          updatedAt,
          deletedAt,
          name,
          name,
          email,
          nowIso,
          nowIso,
          run.id,
        ],
      );
    }
    if (!person.deleted) {
      const phones = phoneProjection(person);
      for (const phone of phones) {
        await transaction.execute(
          `INSERT INTO google_contact_phones
           (id, record_id, source_value, canonical_e164, source_primary, type, normalization_status)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            this.clock.uuid(),
            recordId,
            phone.source_value,
            phone.canonical_e164,
            phone.source_primary ? 1 : 0,
            phone.type,
            phone.normalization_status,
          ],
        );
      }
    }
    return {
      id: recordId,
      connection_id: run.connectionId,
      resource_name: person.resourceName,
      previous_resource_name: previous,
      source_etag: person.etag,
      source_updated_at: updatedAt,
      source_deleted_at: deletedAt,
      source_display_name: name,
      normalized_display_name: name,
      primary_email: email,
    };
  }

  async finalizeRun(
    run: GoogleContactsRunHandle,
    cursorAfter: string | null,
    summaryHint: Pick<GoogleContactsRepositorySummary, "contactsSeen" | "contactsAllowed">,
  ): Promise<GoogleContactsSyncRunSummary> {
    const now = this.clock.nowIso();
    return inTransaction(this.executor, async (transaction) => {
      const generated = await this.generateProposals(transaction, run, now);
      const status: GoogleContactsSyncRunStatus =
        generated.proposalsCreated > 0 ? "ready_for_review" : "no_changes";
      await transaction.execute(
        `UPDATE google_contact_sync_runs
         SET status = ?, cursor_after = ?, contacts_seen = ?, contacts_allowed = ?,
             proposals_created = ?, proposals_superseded = ?, invalid_count = ?,
             conflict_count = ?, completed_at = ?, last_error_code = NULL
         WHERE id = ? AND status = 'running'`,
        [
          status,
          cursorAfter,
          summaryHint.contactsSeen,
          summaryHint.contactsAllowed,
          generated.proposalsCreated,
          generated.proposalsSuperseded,
          generated.invalidCount,
          generated.conflictCount,
          now,
          run.id,
        ],
      );
      const nextEligible = addHours(now, GOOGLE_CONTACTS_SYNC_INTERVAL_HOURS);
      await transaction.execute(
        `UPDATE google_contact_connections
         SET sync_token = ?, last_success_at = ?, next_eligible_at = ?,
             last_error_code = NULL, lease_owner = NULL, lease_expires_at = NULL,
             revision = revision + 1, updated_at = ?, updated_by_subject = ?
         WHERE id = ? AND lease_owner = ?`,
        [cursorAfter, now, nextEligible, now, run.actor, run.connectionId, run.actor],
      );
      await this.audit(
        transaction,
        run.actor,
        "google_contact_sync_runs",
        run.id,
        "complete",
        run.requestId,
        now,
        {
          status,
          contacts_seen: summaryHint.contactsSeen,
          contacts_allowed: summaryHint.contactsAllowed,
          proposals_created: generated.proposalsCreated,
        },
      );
      const result = await transaction.execute(
        "SELECT * FROM google_contact_sync_runs WHERE id = ?",
        [run.id],
      );
      const row = result.rows[0];
      if (!row) throw new TursoUnavailableError();
      return rowToRun(row);
    });
  }

  async failRun(run: GoogleContactsRunHandle, code: GoogleContactsErrorCode): Promise<void> {
    const now = this.clock.nowIso();
    await inTransaction(this.executor, async (transaction) => {
      await transaction.execute(
        `UPDATE google_contact_sync_runs
         SET status = 'failed', completed_at = ?, last_error_code = ?
         WHERE id = ? AND status = 'running'`,
        [now, code, run.id],
      );
      await transaction.execute(
        `UPDATE google_contact_connections
         SET lease_owner = NULL, lease_expires_at = NULL,
             last_error_code = ?, revision = revision + 1, updated_at = ?, updated_by_subject = ?
         WHERE id = ? AND lease_owner = ?`,
        [code, now, run.actor, run.connectionId, run.actor],
      );
    });
  }

  async getRun(id: string): Promise<GoogleContactsSyncRunSummary | undefined> {
    const result = await this.executor.execute(
      "SELECT * FROM google_contact_sync_runs WHERE id = ?",
      [id],
    );
    return result.rows[0] ? rowToRun(result.rows[0]) : undefined;
  }

  async getConnectionCredentials(): Promise<
    | {
        readonly id: string;
        readonly status: string;
        readonly encryptedRefreshToken: string | null;
        readonly tokenIv: string | null;
        readonly tokenKeyVersion: number;
        readonly grantedScopes: readonly string[];
        readonly sourceGroupResourceName: string | null;
        readonly syncToken: string | null;
      }
    | undefined
  > {
    const row = await this.getConnection();
    if (!row) return undefined;
    return {
      id: String(row.id),
      status: String(row.status),
      encryptedRefreshToken: nullableText(row.encrypted_refresh_token, 8_000),
      tokenIv: nullableText(row.token_iv, 200),
      tokenKeyVersion: Number(row.token_key_version),
      grantedScopes: scopesFromRow(row.granted_scopes),
      sourceGroupResourceName: nullableText(row.source_group_resource_name, 300),
      syncToken: nullableText(row.sync_token, 2_000),
    };
  }

  private async generateProposals(
    transaction: TursoExecutor,
    run: GoogleContactsRunHandle,
    nowIso: string,
  ): Promise<GoogleContactsRepositorySummary> {
    const recordsResult = await transaction.execute(
      "SELECT * FROM google_contact_records WHERE connection_id = ? AND last_sync_run_id = ? ORDER BY id",
      [run.connectionId, run.id],
    );
    let proposalsCreated = 0;
    let proposalsSuperseded = 0;
    let invalidCount = 0;
    let conflictCount = 0;

    for (const record of recordsResult.rows as RecordRow[]) {
      const phonesResult = await transaction.execute(
        "SELECT source_value, canonical_e164, source_primary, type, normalization_status FROM google_contact_phones WHERE record_id = ? ORDER BY source_primary DESC, id ASC",
        [record.id],
      );
      const phones = phonesResult.rows.map((row) => ({
        source_value: String(row.source_value),
        canonical_e164: nullableText(row.canonical_e164, 80),
        source_primary: Number(row.source_primary) === 1,
        type: nullableText(row.type, 80),
        normalization_status: String(
          row.normalization_status,
        ) as GoogleContactPhone["normalization_status"],
      }));
      const sourcePhones = existingPhoneSet(phones);
      const linkResult = await transaction.execute(
        `SELECT l.*, c.type, c.name, c.legal_name, c.trade_name, c.phone, c.email,
                c.whatsapp_available, c.revision AS customer_revision
         FROM google_contact_customer_links l
         LEFT JOIN customers c ON c.id = l.customer_id
         WHERE l.connection_id = ? AND
           (l.contact_record_id = ? OR l.contact_record_id IN
             (SELECT id FROM google_contact_records WHERE connection_id = ? AND resource_name = ?))
         ORDER BY l.id LIMIT 1`,
        [run.connectionId, record.id, run.connectionId, record.previous_resource_name ?? ""],
      );
      const link = linkResult.rows[0] as (LinkRow & SqlRow) | undefined;
      const currentCustomer = link
        ? {
            id: String(link.customer_id),
            type: nullableText(link.type),
            name: customerDisplayName(link),
            legal_name: nullableText(link.legal_name),
            trade_name: nullableText(link.trade_name),
            phone: nullableText(link.phone),
            email: normalizeGoogleContactEmail(link.email),
            whatsapp_available: Number(link.whatsapp_available) === 1,
            revision: Number(link.customer_revision ?? 0),
          }
        : undefined;

      let proposal:
        | Omit<
            GoogleContactProposal,
            "id" | "run_id" | "created_at" | "updated_at" | "decision" | "decided_by" | "decided_at"
          >
        | undefined;

      if (link && record.source_deleted_at) {
        proposal = this.proposalFields(
          record,
          phones,
          "mark_source_deleted",
          "exact_phone",
          currentCustomer,
        );
      } else if (link && currentCustomer) {
        const sourceName = record.normalized_display_name;
        const sourcePhone = [...sourcePhones][0] ?? null;
        const sourceEmail = normalizeGoogleContactEmail(record.primary_email);
        const sourceChanged =
          sourceName !== link.last_applied_name ||
          sourcePhone !== link.last_applied_phone ||
          sourceEmail !== link.last_applied_email;
        if (sourceChanged) {
          const conflicts: string[] = [];
          if (
            sourceName !== link.last_applied_name &&
            currentCustomerDisplayName(currentCustomer) !== link.last_applied_name &&
            currentCustomerDisplayName(currentCustomer) !== sourceName
          )
            conflicts.push("name");
          if (
            sourcePhone !== link.last_applied_phone &&
            currentCustomer.phone !== link.last_applied_phone &&
            currentCustomer.phone !== sourcePhone
          )
            conflicts.push("phone");
          if (
            sourceEmail !== link.last_applied_email &&
            currentCustomer.email !== link.last_applied_email &&
            currentCustomer.email !== sourceEmail
          )
            conflicts.push("email");
          proposal = this.proposalFields(
            record,
            phones,
            "update_customer",
            conflicts.length ? "local_conflict" : "exact_phone",
            currentCustomer,
            conflicts,
          );
          if (conflicts.length) conflictCount += 1;
        }
      } else {
        const validPhones = [...sourcePhones];
        const duplicateSource = await this.hasDuplicateSource(
          transaction,
          run.connectionId,
          record.id,
          validPhones,
        );
        if (duplicateSource) {
          proposal = this.proposalFields(record, phones, "ignore", "duplicate_source", undefined);
          conflictCount += 1;
        } else {
          const phoneMatches = await this.findCustomersByPhones(transaction, validPhones);
          const emailMatches = record.primary_email
            ? await this.findCustomersByEmail(transaction, record.primary_email)
            : [];
          if (phoneMatches.length > 1) {
            proposal = this.proposalFields(
              record,
              phones,
              "ignore",
              "local_conflict",
              phoneMatches[0],
            );
            conflictCount += 1;
          } else if (phoneMatches.length === 1) {
            const phoneCustomer = phoneMatches[0];
            const emailConflictsWithPhone =
              emailMatches.length > 1 ||
              (emailMatches.length === 1 && emailMatches[0]!.id !== phoneCustomer!.id);
            if (emailConflictsWithPhone) {
              proposal = this.proposalFields(
                record,
                phones,
                "ignore",
                "local_conflict",
                phoneCustomer,
              );
              conflictCount += 1;
            } else {
              proposal = this.proposalFields(
                record,
                phones,
                "link_customer",
                "exact_phone",
                phoneCustomer,
              );
            }
          } else if (emailMatches.length === 1) {
            proposal = this.proposalFields(
              record,
              phones,
              "link_customer",
              "exact_email",
              emailMatches[0],
            );
          } else if (emailMatches.length > 1) {
            proposal = this.proposalFields(
              record,
              phones,
              "ignore",
              "local_conflict",
              emailMatches[0],
            );
            conflictCount += 1;
          }
          if (!proposal) {
            if (
              !record.normalized_display_name &&
              validPhones.length === 0 &&
              !record.primary_email
            ) {
              proposal = this.proposalFields(record, phones, "ignore", "invalid", undefined);
              invalidCount += 1;
            } else {
              proposal = this.proposalFields(record, phones, "create_customer", "new", undefined);
            }
          }
        }
      }

      if (!proposal) continue;
      const pending = await transaction.execute(
        `UPDATE google_contact_proposals
         SET decision = 'superseded', decided_at = ?, updated_at = ?
         WHERE contact_record_id = ? AND decision = 'pending'`,
        [nowIso, nowIso, record.id],
      );
      proposalsSuperseded += pending.rowsAffected;
      const id = this.clock.uuid();
      await transaction.execute(
        `INSERT INTO google_contact_proposals
         (id, run_id, contact_record_id, resource_name, previous_resource_name,
          source_display_name, normalized_display_name, source_email, source_etag,
          source_updated_at, source_deleted_at, phones_json, action, classification,
          candidate_customer_id, candidate_customer_name, candidate_customer_revision,
          proposed_type, proposed_name, proposed_legal_name, proposed_trade_name,
          proposed_email, proposed_phone, proposed_whatsapp_available,
          conflicting_fields_json, decision, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'pending', ?, ?)`,
        [
          id,
          run.id,
          proposal.contact_record_id,
          proposal.resource_name,
          proposal.previous_resource_name,
          proposal.source_display_name,
          proposal.normalized_display_name,
          proposal.source_email,
          proposal.source_etag,
          proposal.source_updated_at,
          proposal.source_deleted_at,
          JSON.stringify(proposal.phones),
          proposal.action,
          proposal.classification,
          proposal.candidate_customer_id,
          proposal.candidate_customer_name,
          proposal.candidate_customer_revision,
          proposal.proposed_type,
          proposal.proposed_name,
          proposal.proposed_legal_name,
          proposal.proposed_trade_name,
          proposal.proposed_email,
          proposal.proposed_phone,
          JSON.stringify(proposal.conflicting_fields),
          nowIso,
          nowIso,
        ],
      );
      proposalsCreated += 1;
    }

    return {
      contactsSeen: 0,
      contactsAllowed: 0,
      proposalsCreated,
      proposalsSuperseded,
      invalidCount,
      conflictCount,
    };
  }

  private proposalFields(
    record: RecordRow,
    phones: readonly GoogleContactPhone[],
    action: GoogleContactProposalAction,
    classification: GoogleContactProposalClassification,
    candidate:
      | {
          readonly id: string;
          readonly name: string | null;
          readonly legal_name?: string | null;
          readonly trade_name?: string | null;
          readonly phone?: string | null;
          readonly email?: string | null;
          readonly revision: number;
        }
      | undefined,
    conflictingFields: readonly string[] = [],
  ) {
    const proposedPhone = phones.find((phone) => phone.canonical_e164)?.canonical_e164 ?? null;
    const proposedEmail = normalizeGoogleContactEmail(record.primary_email);
    return {
      contact_record_id: record.id,
      resource_name: record.resource_name,
      previous_resource_name: record.previous_resource_name,
      source_display_name: record.source_display_name,
      normalized_display_name: record.normalized_display_name,
      source_email: proposedEmail,
      phones,
      source_etag: record.source_etag,
      source_updated_at: record.source_updated_at,
      source_deleted_at: record.source_deleted_at,
      action,
      classification,
      candidate_customer_id: candidate?.id ?? null,
      candidate_customer_name: candidate?.name ?? null,
      candidate_customer_revision: candidate?.revision ?? null,
      proposed_type: "persona" as const,
      proposed_name: record.normalized_display_name,
      proposed_legal_name: null,
      proposed_trade_name: null,
      proposed_email: proposedEmail,
      proposed_phone: proposedPhone,
      proposed_whatsapp_available: false,
      conflicting_fields: conflictingFields,
    };
  }

  private async hasDuplicateSource(
    transaction: TursoExecutor,
    connectionId: string,
    recordId: string,
    phones: readonly string[],
  ): Promise<boolean> {
    if (phones.length === 0) return false;
    const placeholders = phones.map(() => "?").join(", ");
    const result = await transaction.execute(
      `SELECT COUNT(DISTINCT p.record_id) AS total
       FROM google_contact_phones p
       INNER JOIN google_contact_records r ON r.id = p.record_id
       WHERE r.connection_id = ? AND p.record_id <> ? AND p.canonical_e164 IN (${placeholders})`,
      [connectionId, recordId, ...phones],
    );
    return Number(result.rows[0]?.total ?? 0) > 0;
  }

  private async findCustomersByPhones(
    transaction: TursoExecutor,
    phones: readonly string[],
  ): Promise<
    Array<{
      id: string;
      name: string | null;
      phone: string | null;
      email: string | null;
      revision: number;
    }>
  > {
    if (phones.length === 0) return [];
    const placeholders = phones.map(() => "?").join(", ");
    const result = await transaction.execute(
      `SELECT id, type, name, legal_name, trade_name, phone, email, revision
       FROM customers WHERE deleted_at IS NULL AND phone IN (${placeholders})
       ORDER BY id LIMIT 3`,
      phones,
    );
    return result.rows.map((row) => ({
      id: String(row.id),
      name: customerDisplayName(row),
      phone: nullableText(row.phone),
      email: normalizeGoogleContactEmail(row.email),
      revision: Number(row.revision),
    }));
  }

  private async findCustomersByEmail(
    transaction: TursoExecutor,
    email: string,
  ): Promise<
    Array<{
      id: string;
      name: string | null;
      phone: string | null;
      email: string | null;
      revision: number;
    }>
  > {
    const normalized = normalizeGoogleContactEmail(email);
    if (!normalized) return [];
    const result = await transaction.execute(
      `SELECT id, type, name, legal_name, trade_name, phone, email, revision
       FROM customers WHERE deleted_at IS NULL AND lower(trim(email)) = ?
       ORDER BY id LIMIT 3`,
      [normalized],
    );
    return result.rows.map((row) => ({
      id: String(row.id),
      name: customerDisplayName(row),
      phone: nullableText(row.phone),
      email: normalizeGoogleContactEmail(row.email),
      revision: Number(row.revision),
    }));
  }

  async listProposals(options: {
    readonly decision?: string;
    readonly classification?: string;
    readonly limit: number;
    readonly offset: number;
  }): Promise<Omit<GoogleContactsProposalListResponse, "request_id">> {
    const where: string[] = [];
    const args: unknown[] = [];
    if (options.decision) {
      where.push("decision = ?");
      args.push(options.decision);
    }
    if (options.classification) {
      where.push("classification = ?");
      args.push(options.classification);
    }
    const predicate = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const total = await this.executor.execute(
      `SELECT COUNT(*) AS total FROM google_contact_proposals ${predicate}`,
      args,
    );
    const result = await this.executor.execute(
      `SELECT * FROM google_contact_proposals ${predicate}
       ORDER BY CASE decision WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC, id ASC
       LIMIT ? OFFSET ?`,
      [...args, options.limit, options.offset],
    );
    return {
      proposals: result.rows.map((row) => rowToProposal(row as ProposalRow)),
      total: Number(total.rows[0]?.total ?? 0),
      limit: options.limit,
      offset: options.offset,
    };
  }

  async confirmProposals(
    decisions: readonly ConfirmGoogleContactProposal[],
    actor: string,
    requestId: string,
  ): Promise<{
    readonly applied: readonly string[];
    readonly rejected: readonly string[];
    readonly conflicts: readonly string[];
    readonly superseded: readonly string[];
  }> {
    return inTransaction(this.executor, (transaction) =>
      this.confirmProposalsInTransaction(transaction, decisions, actor, requestId),
    );
  }

  async confirmProposalsInTransaction(
    transaction: TursoExecutor,
    decisions: readonly ConfirmGoogleContactProposal[],
    actor: string,
    requestId: string,
  ): Promise<{
    readonly applied: readonly string[];
    readonly rejected: readonly string[];
    readonly conflicts: readonly string[];
    readonly superseded: readonly string[];
  }> {
    const applied: string[] = [];
    const rejected: string[] = [];
    const conflicts: string[] = [];
    const superseded: string[] = [];
    const now = this.clock.nowIso();
    {
      for (const decision of decisions) {
        const result = await transaction.execute(
          "SELECT * FROM google_contact_proposals WHERE id = ? LIMIT 1",
          [decision.proposal_id],
        );
        const proposal = result.rows[0] as ProposalRow | undefined;
        if (!proposal) {
          conflicts.push(decision.proposal_id);
          continue;
        }
        if (proposal.decision !== "pending") {
          superseded.push(decision.proposal_id);
          continue;
        }
        if (decision.decision === "reject") {
          await transaction.execute(
            `UPDATE google_contact_proposals
             SET decision = 'rejected', decided_by = ?, decided_at = ?, updated_at = ?
             WHERE id = ? AND decision = 'pending'`,
            [actor, now, now, decision.proposal_id],
          );
          rejected.push(decision.proposal_id);
          continue;
        }
        try {
          await this.applyAcceptedProposal(transaction, proposal, decision, actor, requestId, now);
          await transaction.execute(
            `UPDATE google_contact_proposals
             SET decision = 'accepted', decided_by = ?, decided_at = ?, updated_at = ?
             WHERE id = ? AND decision = 'pending'`,
            [actor, now, now, decision.proposal_id],
          );
          applied.push(decision.proposal_id);
        } catch (error) {
          if (error instanceof RevisionConflictError || error instanceof RecordNotFoundError) {
            conflicts.push(decision.proposal_id);
            continue;
          }
          throw error;
        }
      }
      if (applied.length || rejected.length) {
        await this.audit(
          transaction,
          actor,
          "google_contact_proposals",
          "batch",
          "confirm",
          requestId,
          now,
          {
            applied_count: applied.length,
            rejected_count: rejected.length,
            conflict_count: conflicts.length,
          },
        );
      }
    }
    return { applied, rejected, conflicts, superseded };
  }

  private async applyAcceptedProposal(
    transaction: TursoExecutor,
    proposal: ProposalRow,
    decision: ConfirmGoogleContactProposal,
    actor: string,
    requestId: string,
    now: string,
  ): Promise<void> {
    const phones = parseJsonArray<GoogleContactPhone>(proposal.phones_json);
    const chosenPhone = this.choosePhone(decision.chosen_phone, phones, proposal.proposed_phone);
    const email =
      decision.email !== undefined
        ? normalizeGoogleContactEmail(decision.email)
        : normalizeGoogleContactEmail(proposal.proposed_email);
    if (proposal.action !== "create_customer" && decision.customer_type !== undefined) {
      throw new RevisionConflictError();
    }
    const type = decision.customer_type ?? proposal.proposed_type;

    if (proposal.action === "ignore") return;
    if (proposal.action === "mark_source_deleted") {
      const updated = await transaction.execute(
        `UPDATE google_contact_customer_links
         SET status = 'source_deleted'
         WHERE contact_record_id = ? AND status = 'active'`,
        [proposal.contact_record_id],
      );
      if (updated.rowsAffected === 0) throw new RecordNotFoundError();
      return;
    }

    if (proposal.action === "create_customer") {
      if (decision.customer_id) throw new RevisionConflictError();
      const name =
        decision.normalized_name !== undefined
          ? normalizeGoogleContactName(decision.normalized_name)
          : normalizeGoogleContactName(proposal.proposed_name);
      if (type === "persona" && !name) throw new RevisionConflictError();
      if (type === "empresa" && !name) throw new RevisionConflictError();
      const customerId = this.clock.uuid();
      const whatsappAvailable =
        decision.whatsapp_available === true && Boolean(chosenPhone) ? 1 : 0;
      await transaction.execute(
        `INSERT INTO customers
         (id, type, name, legal_name, trade_name, document_type, document_number,
          phone, whatsapp_phone, whatsapp_available, email, address, city, revision,
          deleted_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, NULL, NULL, NULL, ?, NULL, ?, ?, NULL, NULL, 1, NULL, ?, ?)`,
        [
          customerId,
          type,
          type === "persona" ? name : null,
          type === "empresa" ? name : null,
          chosenPhone,
          whatsappAvailable,
          email,
          now,
          now,
        ],
      );
      await this.upsertLink(
        transaction,
        proposal,
        customerId,
        chosenPhone,
        {
          name,
          phone: chosenPhone,
          email,
          whatsappAvailable: whatsappAvailable === 1,
        },
        actor,
        now,
      );
      await this.audit(
        transaction,
        actor,
        "customers",
        customerId,
        "create_from_google_contacts",
        requestId,
        now,
      );
      return;
    }

    const customerId = decision.customer_id ?? proposal.candidate_customer_id;
    if (!proposal.candidate_customer_id || customerId !== proposal.candidate_customer_id) {
      throw new RevisionConflictError();
    }
    const customerResult = await transaction.execute(
      `SELECT id, type, name, legal_name, trade_name, phone, email, whatsapp_available, revision
       FROM customers WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
      [customerId],
    );
    const customer = customerResult.rows[0];
    if (!customer) throw new RecordNotFoundError();
    const expectedRevision = decision.customer_revision ?? proposal.candidate_customer_revision;
    if (!expectedRevision || Number(customer.revision) !== expectedRevision)
      throw new RevisionConflictError();

    if (proposal.action === "update_customer") {
      await this.updateCustomerFromProposal(
        transaction,
        proposal,
        decision,
        customer,
        chosenPhone,
        email,
        expectedRevision,
        actor,
        requestId,
        now,
      );
    }
    const after = await transaction.execute(
      "SELECT type, name, legal_name, trade_name, phone, email, whatsapp_available FROM customers WHERE id = ?",
      [customerId],
    );
    const current = after.rows[0] ?? customer;
    await this.upsertLink(
      transaction,
      proposal,
      customerId,
      chosenPhone ?? nullableText(current.phone),
      {
        name: customerDisplayName(current),
        phone:
          normalizeCustomerPhone(nullableText(current.phone) ?? "") ?? nullableText(current.phone),
        email: normalizeGoogleContactEmail(current.email),
        whatsappAvailable: Number(current.whatsapp_available) === 1,
      },
      actor,
      now,
    );
  }

  private choosePhone(
    chosen: string | null | undefined,
    phones: readonly GoogleContactPhone[],
    fallback: string | null,
  ): string | null {
    const allowed = new Set(
      phones.map((phone) => phone.canonical_e164).filter((value): value is string => !!value),
    );
    if (chosen !== undefined) {
      if (chosen === null) return null;
      const normalized = normalizeCustomerPhone(chosen);
      if (!normalized || !allowed.has(normalized)) throw new RevisionConflictError();
      return normalized;
    }
    if (fallback && allowed.has(fallback)) return fallback;
    return [...allowed][0] ?? null;
  }

  private async updateCustomerFromProposal(
    transaction: TursoExecutor,
    proposal: ProposalRow,
    decision: ConfirmGoogleContactProposal,
    customer: SqlRow,
    chosenPhone: string | null,
    email: string | null,
    expectedRevision: number,
    actor: string,
    requestId: string,
    now: string,
  ): Promise<void> {
    const resolutions = decision.field_resolutions ?? {};
    const conflicts = new Set(
      parseJsonArray<unknown>(proposal.conflicting_fields_json).filter(
        (field): field is string => typeof field === "string",
      ),
    );
    const usesGoogle = (field: string): boolean =>
      !conflicts.has(field) || resolutions[field] === "use_google";
    const assignments: string[] = [];
    const args: unknown[] = [];
    const sourceName =
      decision.normalized_name !== undefined
        ? normalizeGoogleContactName(decision.normalized_name)
        : normalizeGoogleContactName(proposal.proposed_name);
    if (usesGoogle("name") && sourceName !== null) {
      assignments.push(customer.type === "empresa" ? "legal_name = ?" : "name = ?");
      args.push(sourceName);
    }
    if (usesGoogle("phone")) {
      assignments.push("phone = ?");
      args.push(chosenPhone);
    }
    if (usesGoogle("email")) {
      assignments.push("email = ?");
      args.push(email);
    }
    if (decision.whatsapp_available !== undefined) {
      assignments.push("whatsapp_available = ?");
      args.push(decision.whatsapp_available && Boolean(chosenPhone) ? 1 : 0);
    }
    if (assignments.length === 0) return;
    assignments.push("revision = revision + 1", "updated_at = ?");
    args.push(now, String(customer.id), expectedRevision);
    const updated = await transaction.execute(
      `UPDATE customers SET ${assignments.join(", ")}
       WHERE id = ? AND revision = ? AND deleted_at IS NULL`,
      args,
    );
    if (updated.rowsAffected !== 1) throw new RevisionConflictError();
    await this.audit(
      transaction,
      actor,
      "customers",
      String(customer.id),
      "update_from_google_contacts",
      requestId,
      now,
    );
  }

  private async upsertLink(
    transaction: TursoExecutor,
    proposal: ProposalRow,
    customerId: string,
    chosenPhone: string | null,
    applied: {
      readonly name: string | null;
      readonly phone: string | null;
      readonly email: string | null;
      readonly whatsappAvailable: boolean;
    },
    actor: string,
    now: string,
  ): Promise<void> {
    const existing = await transaction.execute(
      "SELECT id FROM google_contact_customer_links WHERE connection_id = (SELECT connection_id FROM google_contact_records WHERE id = ?) AND contact_record_id = ? LIMIT 1",
      [proposal.contact_record_id, proposal.contact_record_id],
    );
    if (existing.rows[0]) {
      await transaction.execute(
        `UPDATE google_contact_customer_links
         SET customer_id = ?, chosen_phone = ?, status = 'active', linked_at = ?, linked_by = ?,
             last_applied_name = ?, last_applied_phone = ?, last_applied_email = ?,
             last_applied_whatsapp_available = ?
         WHERE id = ?`,
        [
          customerId,
          chosenPhone,
          now,
          actor,
          applied.name,
          applied.phone,
          applied.email,
          applied.whatsappAvailable ? 1 : 0,
          existing.rows[0].id,
        ],
      );
      return;
    }
    const connection = await transaction.execute(
      "SELECT connection_id FROM google_contact_records WHERE id = ?",
      [proposal.contact_record_id],
    );
    const connectionId = connection.rows[0]?.connection_id;
    if (!connectionId) throw new RecordNotFoundError();
    await transaction.execute(
      `INSERT INTO google_contact_customer_links
       (id, connection_id, contact_record_id, customer_id, chosen_phone, status,
        linked_at, linked_by, last_applied_name, last_applied_phone, last_applied_email,
        last_applied_whatsapp_available)
       VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?)`,
      [
        this.clock.uuid(),
        connectionId,
        proposal.contact_record_id,
        customerId,
        chosenPhone,
        now,
        actor,
        applied.name,
        applied.phone,
        applied.email,
        applied.whatsappAvailable ? 1 : 0,
      ],
    );
  }

  private async audit(
    executor: TursoExecutor,
    actor: string,
    entityType: string,
    entityId: string,
    action: string,
    requestId: string,
    occurredAt: string,
    meta?: Record<string, unknown>,
  ): Promise<void> {
    await executor.execute(
      `INSERT INTO audit_log
       (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id, meta)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        this.clock.uuid(),
        actor,
        entityType,
        entityId,
        action,
        occurredAt,
        requestId,
        meta ? JSON.stringify(meta) : null,
      ],
    );
  }
}
