import {
  isEmailConsent,
  isEmailProviderResult,
  type EmailConsent,
  type EmailConsentStatus,
  type EmailMessage,
  type EmailOutboxRecord,
  type EmailProvider,
  type EmailProviderResult,
} from "./email-provider";
import {
  isMarketingCampaignResults,
  type MarketingCampaignResults,
  type MarketingEmailDispatch,
} from "@publiex/api-contract";
import {
  emailAttemptWindowStart,
  emailDeliveryEventExpiry,
  emailRetryAt,
  emailStuckCutoff,
  isEmailSendableConsent,
  EMAIL_DAILY_ATTEMPT_LIMIT,
  EMAIL_MAX_ATTEMPTS,
} from "./email-policy";
import { inTransaction, RecordNotFoundError, systemClock, TursoUnavailableError } from "./turso";
import type { SqlRow, TursoClock, TursoExecutor } from "./turso";

export type EmailDeliveryProvider = EmailProvider;

export class EmailPolicyValidationError extends Error {
  constructor(message = "La política de correo no es válida.") {
    super(message);
    this.name = "EmailPolicyValidationError";
  }
}

export interface EmailEnqueueResult {
  readonly campaign_id: string;
  readonly queued_count: number;
  readonly skipped_count: number;
  readonly skipped_customer_ids: readonly string[];
}

export type EmailDeliveryStatus = "sent" | "retry_scheduled" | "error" | "unknown";

export interface EmailDeliveryResult {
  readonly status: EmailDeliveryStatus;
  readonly outbox: EmailOutboxRecord;
}

export interface EmailDeliveryEvent {
  readonly id: string;
  readonly outbox_id: string;
  readonly campaign_id: string;
  readonly recipient_id: string;
  readonly kind: "accepted" | "temporary_failure" | "permanent_failure" | "unknown_outcome";
  readonly provider_message_id: string | null;
  readonly error: string | null;
  readonly occurred_at: string;
  readonly expires_at: string;
}

export type EmailDispatchState = "armed" | "paused";

export type EmailDispatchRecord = MarketingEmailDispatch;

const UNKNOWN_OUTCOME_MESSAGE = "No se pudo confirmar el resultado del proveedor.";
const CONFIGURATION_FAILURE_MESSAGE = "La configuración de Gmail requiere atención.";

function logicalOutboxStatus(row: SqlRow): EmailOutboxRecord["status"] {
  if (String(row.status) === "error" && String(row.terminal_outcome ?? "error") === "unknown") {
    return "unknown";
  }
  return String(row.status) as EmailOutboxRecord["status"];
}

function requiredText(value: unknown, label: string, maxLength = 200): string {
  if (typeof value !== "string") throw new EmailPolicyValidationError(`${label} no es válido.`);
  const normalized = value.trim();
  if (normalized.length === 0 || normalized.length > maxLength) {
    throw new EmailPolicyValidationError(`${label} no es válido.`);
  }
  return normalized;
}

function optionalText(value: unknown, label: string, maxLength = 100): string | null {
  if (value === null || value === undefined) return null;
  return requiredText(value, label, maxLength);
}

function isConsentStatus(value: unknown): value is EmailConsentStatus {
  return value === "unknown" || value === "subscribed" || value === "unsubscribed";
}

function isIsoDateTime(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value) &&
    !Number.isNaN(Date.parse(value))
  );
}

function rowToConsent(row: SqlRow): EmailConsent {
  return {
    customer_id: String(row.customer_id),
    status: String(row.status) as EmailConsentStatus,
    source: row.source === null || row.source === undefined ? null : String(row.source),
    recorded_at:
      row.recorded_at === null || row.recorded_at === undefined ? null : String(row.recorded_at),
    updated_at: String(row.updated_at),
    updated_by: String(row.updated_by),
  };
}

function rowToOutbox(row: SqlRow): EmailOutboxRecord {
  return {
    id: String(row.id),
    campaign_id: String(row.campaign_id),
    recipient_id: String(row.recipient_id),
    provider_id:
      row.provider_id === null || row.provider_id === undefined ? null : String(row.provider_id),
    status: logicalOutboxStatus(row),
    attempt_count: Number(row.attempt_count),
    next_attempt_at:
      row.next_attempt_at === null || row.next_attempt_at === undefined
        ? null
        : String(row.next_attempt_at),
    last_error:
      row.last_error === null || row.last_error === undefined ? null : String(row.last_error),
    provider_message_id:
      row.provider_message_id === null || row.provider_message_id === undefined
        ? null
        : String(row.provider_message_id),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function rowToEvent(row: SqlRow): EmailDeliveryEvent {
  return {
    id: String(row.id),
    outbox_id: String(row.outbox_id),
    campaign_id: String(row.campaign_id),
    recipient_id: String(row.recipient_id),
    kind: (row.kind_override ?? row.kind) as EmailDeliveryEvent["kind"],
    provider_message_id:
      row.provider_message_id === null || row.provider_message_id === undefined
        ? null
        : String(row.provider_message_id),
    error: row.error === null || row.error === undefined ? null : String(row.error),
    occurred_at: String(row.occurred_at),
    expires_at: String(row.expires_at),
  };
}

function rowToDispatch(row: SqlRow, attemptsUsed: number): EmailDispatchRecord {
  return {
    campaign_id: String(row.campaign_id),
    state: String(row.state) as EmailDispatchState,
    eligible_count: Number(row.eligible_count),
    attempts_used: attemptsUsed,
    attempt_limit: EMAIL_DAILY_ATTEMPT_LIMIT,
    updated_at: String(row.updated_at),
    paused_reason:
      row.paused_reason === null || row.paused_reason === undefined
        ? null
        : String(row.paused_reason),
  };
}

function safeProviderError(result: Extract<EmailProviderResult, { outcome: "rejected" }>): string {
  if (result.kind === "configuration") return CONFIGURATION_FAILURE_MESSAGE;
  return result.kind === "temporary"
    ? "El proveedor de correo informó un fallo temporal."
    : "El proveedor de correo rechazó el mensaje.";
}

async function audit(
  executor: TursoExecutor,
  clock: TursoClock,
  actor: string,
  entityType: string,
  entityId: string,
  action: string,
  requestId: string,
  occurredAt: string,
): Promise<void> {
  await executor.execute(
    `INSERT INTO audit_log
     (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [clock.uuid(), actor, entityType, entityId, action, occurredAt, requestId],
  );
}

async function countAttemptBudget(executor: TursoExecutor, nowIso: string): Promise<number> {
  const windowStart = emailAttemptWindowStart(nowIso);
  if (!windowStart) throw new EmailPolicyValidationError("La fecha de envío no es válida.");
  const result = await executor.execute(
    `SELECT
       (SELECT COUNT(*) FROM email_delivery_events WHERE occurred_at >= ?) +
       (SELECT COUNT(*) FROM email_outbox
         WHERE status = 'sending' AND updated_at >= ?) AS attempts_used`,
    [windowStart, windowStart],
  );
  return Number(result.rows[0]?.attempts_used ?? 0);
}

async function countEligibleRecipients(
  executor: TursoExecutor,
  campaignId: string,
): Promise<number> {
  const result = await executor.execute(
    `SELECT COUNT(*) AS eligible_count
       FROM email_outbox eo
       INNER JOIN email_consents ec ON ec.customer_id = eo.recipient_id
      WHERE eo.campaign_id = ?
        AND ec.status = 'subscribed'
        AND eo.attempt_count < ?
        AND (
          eo.status = 'queued' OR
          (eo.status = 'error' AND (eo.terminal_outcome IS NULL OR eo.terminal_outcome = 'error')
           AND eo.next_attempt_at IS NOT NULL)
        )`,
    [campaignId, EMAIL_MAX_ATTEMPTS],
  );
  return Number(result.rows[0]?.eligible_count ?? 0);
}

export class EmailConsentRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock = systemClock,
  ) {}

  async get(customerId: string): Promise<EmailConsent | undefined> {
    const id = requiredText(customerId, "El cliente");
    const result = await this.executor.execute(
      `SELECT customer_id, status, source, recorded_at, updated_at, updated_by
       FROM email_consents WHERE customer_id = ?`,
      [id],
    );
    const row = result.rows[0];
    return row ? rowToConsent(row) : undefined;
  }

  async list(customerIds: readonly string[]): Promise<EmailConsent[]> {
    if (!Array.isArray(customerIds) || customerIds.length === 0 || customerIds.length > 500) {
      throw new EmailPolicyValidationError("La lista de clientes no es válida.");
    }
    const ids = customerIds.map((customerId) => requiredText(customerId, "El cliente"));
    if (new Set(ids).size !== ids.length) {
      throw new EmailPolicyValidationError("La lista de clientes no puede repetirse.");
    }
    const placeholders = ids.map(() => "?").join(", ");
    const result = await this.executor.execute(
      `SELECT customer_id, status, source, recorded_at, updated_at, updated_by
       FROM email_consents WHERE customer_id IN (${placeholders})
       ORDER BY customer_id ASC`,
      ids,
    );
    return result.rows.map(rowToConsent);
  }

  async set(
    customerId: string,
    status: EmailConsentStatus,
    source: string | null,
    actor: string,
    requestId: string,
    recordedAt?: string | null,
  ): Promise<EmailConsent> {
    const id = requiredText(customerId, "El cliente");
    if (!isConsentStatus(status))
      throw new EmailPolicyValidationError("El consentimiento no es válido.");
    const normalizedSource = optionalText(source, "El origen del consentimiento");
    const normalizedActor = requiredText(actor, "El actor");
    const normalizedRequestId = requiredText(requestId, "La solicitud");
    const now = this.clock.nowIso();
    if (!isIsoDateTime(now))
      throw new EmailPolicyValidationError("El reloj no devolvió una fecha válida.");
    const normalizedRecordedAt =
      status === "unknown"
        ? null
        : recordedAt === undefined || recordedAt === null
          ? now
          : recordedAt;
    if (normalizedRecordedAt !== null && !isIsoDateTime(normalizedRecordedAt)) {
      throw new EmailPolicyValidationError("La fecha del consentimiento no es válida.");
    }
    const candidate: EmailConsent = {
      customer_id: id,
      status,
      source: normalizedSource,
      recorded_at: normalizedRecordedAt,
      updated_at: now,
      updated_by: normalizedActor,
    };
    if (!isEmailConsent(candidate)) throw new EmailPolicyValidationError();

    return inTransaction(this.executor, async (transaction) => {
      const customer = await transaction.execute("SELECT id FROM customers WHERE id = ?", [id]);
      if (!customer.rows[0]) throw new RecordNotFoundError();
      const result = await transaction.execute(
        `INSERT INTO email_consents
         (customer_id, status, source, recorded_at, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(customer_id) DO UPDATE SET
           status = excluded.status,
           source = excluded.source,
           recorded_at = excluded.recorded_at,
           updated_at = excluded.updated_at,
           updated_by = excluded.updated_by`,
        [
          candidate.customer_id,
          candidate.status,
          candidate.source,
          candidate.recorded_at,
          candidate.updated_at,
          candidate.updated_by,
        ],
      );
      if (result.rowsAffected !== 1) throw new TursoUnavailableError();
      await audit(
        transaction,
        this.clock,
        normalizedActor,
        "email_consent",
        id,
        "set",
        normalizedRequestId,
        now,
      );
      return candidate;
    });
  }
}

export class EmailOutboxRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock = systemClock,
  ) {}

  async getCampaignDispatch(campaignId: string): Promise<EmailDispatchRecord | null> {
    const id = requiredText(campaignId, "La campaña");
    const result = await this.executor.execute(
      `SELECT campaign_id, state, eligible_count, updated_at, paused_reason
         FROM email_campaign_dispatches
        WHERE campaign_id = ?`,
      [id],
    );
    const row = result.rows[0];
    if (!row) return null;
    return rowToDispatch(row, await countAttemptBudget(this.executor, this.clock.nowIso()));
  }

  async armCampaign(
    campaignId: string,
    confirmedRecipientCount: number,
    actor: string,
    requestId: string,
    nowIso = this.clock.nowIso(),
  ): Promise<EmailDispatchRecord> {
    const id = requiredText(campaignId, "La campaña");
    if (!Number.isSafeInteger(confirmedRecipientCount) || confirmedRecipientCount < 0) {
      throw new EmailPolicyValidationError("La cantidad confirmada no es válida.");
    }
    const normalizedActor = requiredText(actor, "El actor");
    const normalizedRequestId = requiredText(requestId, "La solicitud");
    if (!isIsoDateTime(nowIso))
      throw new EmailPolicyValidationError("La fecha del despacho no es válida.");

    return inTransaction(this.executor, async (transaction) => {
      const campaign = await transaction.execute(
        "SELECT id FROM marketing_campaigns WHERE id = ?",
        [id],
      );
      if (!campaign.rows[0]) throw new RecordNotFoundError();
      const eligibleCount = await countEligibleRecipients(transaction, id);
      if (eligibleCount !== confirmedRecipientCount) {
        throw new EmailPolicyValidationError(
          "La cantidad de destinatarios suscritos cambió. Revisa la campaña y confirma de nuevo.",
        );
      }
      const existing = await transaction.execute(
        "SELECT campaign_id FROM email_campaign_dispatches WHERE campaign_id = ?",
        [id],
      );
      const result = existing.rows[0]
        ? await transaction.execute(
            `UPDATE email_campaign_dispatches
                SET state = 'armed', eligible_count = ?, armed_at = ?, paused_at = NULL,
                    paused_reason = NULL, updated_at = ?, updated_by = ?
              WHERE campaign_id = ?`,
            [eligibleCount, nowIso, nowIso, normalizedActor, id],
          )
        : await transaction.execute(
            `INSERT INTO email_campaign_dispatches
             (campaign_id, state, eligible_count, armed_at, paused_at, paused_reason, updated_at, updated_by)
             VALUES (?, 'armed', ?, ?, NULL, NULL, ?, ?)`,
            [id, eligibleCount, nowIso, nowIso, normalizedActor],
          );
      if (result.rowsAffected !== 1) throw new TursoUnavailableError();
      await audit(
        transaction,
        this.clock,
        normalizedActor,
        "email_campaign_dispatch",
        id,
        "arm",
        normalizedRequestId,
        nowIso,
      );
      const dispatchResult = await transaction.execute(
        `SELECT campaign_id, state, eligible_count, updated_at, paused_reason
           FROM email_campaign_dispatches WHERE campaign_id = ?`,
        [id],
      );
      const row = dispatchResult.rows[0];
      if (!row) throw new TursoUnavailableError();
      return rowToDispatch(row, await countAttemptBudget(transaction, nowIso));
    });
  }

  async pauseCampaign(
    campaignId: string,
    reason: string,
    actor: string,
    requestId: string,
    nowIso = this.clock.nowIso(),
  ): Promise<EmailDispatchRecord> {
    const id = requiredText(campaignId, "La campaña");
    const normalizedReason = requiredText(reason, "La razón", 240);
    const normalizedActor = requiredText(actor, "El actor");
    const normalizedRequestId = requiredText(requestId, "La solicitud");
    if (!isIsoDateTime(nowIso))
      throw new EmailPolicyValidationError("La fecha del despacho no es válida.");

    return inTransaction(this.executor, async (transaction) => {
      const campaign = await transaction.execute(
        "SELECT id FROM marketing_campaigns WHERE id = ?",
        [id],
      );
      if (!campaign.rows[0]) throw new RecordNotFoundError();
      const eligibleCount = await countEligibleRecipients(transaction, id);
      const existing = await transaction.execute(
        "SELECT campaign_id FROM email_campaign_dispatches WHERE campaign_id = ?",
        [id],
      );
      const result = existing.rows[0]
        ? await transaction.execute(
            `UPDATE email_campaign_dispatches
                SET state = 'paused', eligible_count = ?, paused_at = ?, paused_reason = ?,
                    updated_at = ?, updated_by = ?
              WHERE campaign_id = ?`,
            [eligibleCount, nowIso, normalizedReason, nowIso, normalizedActor, id],
          )
        : await transaction.execute(
            `INSERT INTO email_campaign_dispatches
             (campaign_id, state, eligible_count, armed_at, paused_at, paused_reason, updated_at, updated_by)
             VALUES (?, 'paused', ?, NULL, ?, ?, ?, ?)`,
            [id, eligibleCount, nowIso, normalizedReason, nowIso, normalizedActor],
          );
      if (result.rowsAffected !== 1) throw new TursoUnavailableError();
      await audit(
        transaction,
        this.clock,
        normalizedActor,
        "email_campaign_dispatch",
        id,
        "pause",
        normalizedRequestId,
        nowIso,
      );
      const dispatchResult = await transaction.execute(
        `SELECT campaign_id, state, eligible_count, updated_at, paused_reason
           FROM email_campaign_dispatches WHERE campaign_id = ?`,
        [id],
      );
      const row = dispatchResult.rows[0];
      if (!row) throw new TursoUnavailableError();
      return rowToDispatch(row, await countAttemptBudget(transaction, nowIso));
    });
  }

  async recoverStuckSending(
    actor: string,
    requestId: string,
    nowIso = this.clock.nowIso(),
  ): Promise<number> {
    const normalizedActor = requiredText(actor, "El actor");
    const normalizedRequestId = requiredText(requestId, "La solicitud");
    const cutoff = emailStuckCutoff(nowIso);
    if (!cutoff || !isIsoDateTime(nowIso))
      throw new EmailPolicyValidationError("La fecha de recuperación no es válida.");
    return inTransaction(this.executor, async (transaction) => {
      const stuck = await transaction.execute(
        `SELECT eo.id AS id, eo.campaign_id AS campaign_id, eo.recipient_id AS recipient_id,
                eo.provider_id AS provider_id, eo.status AS status, eo.attempt_count AS attempt_count,
                eo.next_attempt_at AS next_attempt_at, eo.last_error AS last_error,
                eo.provider_message_id AS provider_message_id, eo.created_at AS created_at,
                eo.updated_at AS updated_at, eo.terminal_outcome AS terminal_outcome
           FROM email_outbox eo
          WHERE eo.status = 'sending' AND eo.updated_at <= ?
          ORDER BY eo.updated_at ASC, eo.id ASC`,
        [cutoff],
      );
      for (const row of stuck.rows) {
        const claimed = rowToOutbox(row);
        const update = await transaction.execute(
          `UPDATE email_outbox
              SET status = 'error', terminal_outcome = 'unknown', next_attempt_at = NULL,
                  last_error = ?, updated_at = ?
            WHERE id = ? AND status = 'sending' AND attempt_count = ?`,
          [UNKNOWN_OUTCOME_MESSAGE, nowIso, claimed.id, claimed.attempt_count],
        );
        if (update.rowsAffected !== 1) continue;
        await this.insertEvent(
          transaction,
          claimed,
          "unknown_outcome",
          null,
          UNKNOWN_OUTCOME_MESSAGE,
          nowIso,
        );
        await audit(
          transaction,
          this.clock,
          normalizedActor,
          "email_outbox",
          claimed.id,
          "unknown_outcome",
          normalizedRequestId,
          nowIso,
        );
      }
      return stuck.rows.length;
    });
  }

  async enqueueCampaign(
    campaignId: string,
    actor: string,
    requestId: string,
  ): Promise<EmailEnqueueResult> {
    const id = requiredText(campaignId, "La campaña");
    const normalizedActor = requiredText(actor, "El actor");
    const normalizedRequestId = requiredText(requestId, "La solicitud");
    const now = this.clock.nowIso();
    if (!isIsoDateTime(now))
      throw new EmailPolicyValidationError("El reloj no devolvió una fecha válida.");

    return inTransaction(this.executor, async (transaction) => {
      const campaign = await transaction.execute(
        "SELECT id FROM marketing_campaigns WHERE id = ?",
        [id],
      );
      if (!campaign.rows[0]) throw new RecordNotFoundError();
      await transaction.execute(
        `UPDATE email_campaign_dispatches
            SET state = 'paused', paused_at = ?, paused_reason = ?, updated_at = ?, updated_by = ?
          WHERE campaign_id = ? AND state = 'armed'`,
        [now, "La campaña fue preparada de nuevo.", now, normalizedActor, id],
      );
      const allRecipients = await transaction.execute(
        `SELECT customer_id FROM campaign_recipients WHERE campaign_id = ? ORDER BY customer_id ASC`,
        [id],
      );
      const eligibleRecipients = await transaction.execute(
        `SELECT cr.customer_id
         FROM campaign_recipients cr
         INNER JOIN email_consents ec
           ON ec.customer_id = cr.customer_id AND ec.status = 'subscribed'
         WHERE cr.campaign_id = ?
         ORDER BY cr.customer_id ASC`,
        [id],
      );
      const eligibleIds = new Set(eligibleRecipients.rows.map((row) => String(row.customer_id)));
      const skippedCustomerIds = allRecipients.rows
        .map((row) => String(row.customer_id))
        .filter((customerId) => !eligibleIds.has(customerId));
      let queuedCount = 0;
      for (const row of eligibleRecipients.rows) {
        const recipientId = String(row.customer_id);
        const result = await transaction.execute(
          `INSERT OR IGNORE INTO email_outbox
           (id, campaign_id, recipient_id, provider_id, status, attempt_count,
            next_attempt_at, last_error, provider_message_id, created_at, updated_at)
           VALUES (?, ?, ?, NULL, 'queued', 0, NULL, NULL, NULL, ?, ?)`,
          [this.clock.uuid(), id, recipientId, now, now],
        );
        if (result.rowsAffected === 1) queuedCount += 1;
      }
      await audit(
        transaction,
        this.clock,
        normalizedActor,
        "marketing_campaign",
        id,
        "enqueue_email",
        normalizedRequestId,
        now,
      );
      return {
        campaign_id: id,
        queued_count: queuedCount,
        skipped_count: skippedCustomerIds.length,
        skipped_customer_ids: skippedCustomerIds,
      };
    });
  }

  async get(id: string): Promise<EmailOutboxRecord> {
    const normalizedId = requiredText(id, "El envío");
    const result = await this.executor.execute(
      `SELECT id, campaign_id, recipient_id, provider_id, status, attempt_count,
              next_attempt_at, last_error, provider_message_id, created_at, updated_at,
              terminal_outcome
       FROM email_outbox WHERE id = ?`,
      [normalizedId],
    );
    const row = result.rows[0];
    if (!row) throw new RecordNotFoundError();
    return rowToOutbox(row);
  }

  async getCampaignResults(campaignId: string): Promise<MarketingCampaignResults> {
    const id = requiredText(campaignId, "La campaña");
    const campaign = await this.executor.execute(
      "SELECT id FROM marketing_campaigns WHERE id = ?",
      [id],
    );
    if (!campaign.rows[0]) throw new RecordNotFoundError();

    const counts = await this.executor.execute(
      `SELECT COUNT(cr.customer_id) AS recipient_count,
              COALESCE(SUM(CASE WHEN eo.status = 'queued' THEN 1 ELSE 0 END), 0) AS queued_count,
              COALESCE(SUM(CASE WHEN eo.status = 'sending' THEN 1 ELSE 0 END), 0) AS sending_count,
              COALESCE(SUM(CASE WHEN eo.status = 'sent' THEN 1 ELSE 0 END), 0) AS sent_count,
              COALESCE(SUM(CASE WHEN eo.status = 'error' AND
                                   (eo.terminal_outcome IS NULL OR eo.terminal_outcome = 'error') AND
                                   eo.next_attempt_at IS NULL
                                 THEN 1 ELSE 0 END), 0) AS error_count,
              COALESCE(SUM(CASE WHEN eo.status = 'error' AND
                                   (eo.terminal_outcome IS NULL OR eo.terminal_outcome = 'error') AND
                                   eo.next_attempt_at IS NOT NULL
                                 THEN 1 ELSE 0 END), 0) AS retry_count,
              COALESCE(SUM(CASE WHEN eo.status = 'error' AND eo.terminal_outcome = 'unknown'
                                 THEN 1 ELSE 0 END), 0) AS unknown_count,
              COALESCE(SUM(CASE WHEN eo.id IS NULL THEN 1 ELSE 0 END), 0) AS not_queued_count
         FROM campaign_recipients cr
         LEFT JOIN email_outbox eo
           ON eo.campaign_id = cr.campaign_id AND eo.recipient_id = cr.customer_id
        WHERE cr.campaign_id = ?`,
      [id],
    );
    const events = await this.executor.execute(
      `SELECT
          COALESCE(SUM(CASE WHEN kind = 'accepted' THEN 1 ELSE 0 END), 0) AS accepted_event_count,
          COALESCE(SUM(CASE WHEN kind = 'temporary_failure' AND kind_override IS NULL THEN 1 ELSE 0 END), 0) AS temporary_failure_event_count,
          COALESCE(SUM(CASE WHEN kind = 'permanent_failure' THEN 1 ELSE 0 END), 0) AS permanent_failure_event_count,
          COALESCE(SUM(CASE WHEN kind_override = 'unknown_outcome' THEN 1 ELSE 0 END), 0) AS unknown_event_count
         FROM email_delivery_events
        WHERE campaign_id = ?`,
      [id],
    );
    const activity = await this.executor.execute(
      `SELECT MAX(activity_at) AS last_activity_at
         FROM (
           SELECT updated_at AS activity_at FROM email_outbox WHERE campaign_id = ?
           UNION ALL
           SELECT occurred_at AS activity_at FROM email_delivery_events WHERE campaign_id = ?
         )`,
      [id, id],
    );
    const countRow = counts.rows[0] ?? {};
    const eventRow = events.rows[0] ?? {};
    const activityRow = activity.rows[0] ?? {};
    const result: MarketingCampaignResults = {
      campaign_id: id,
      recipient_count: Number(countRow.recipient_count ?? 0),
      queued_count: Number(countRow.queued_count ?? 0),
      sending_count: Number(countRow.sending_count ?? 0),
      sent_count: Number(countRow.sent_count ?? 0),
      error_count: Number(countRow.error_count ?? 0),
      retry_count: Number(countRow.retry_count ?? 0),
      unknown_count: Number(countRow.unknown_count ?? 0),
      not_queued_count: Number(countRow.not_queued_count ?? 0),
      accepted_event_count: Number(eventRow.accepted_event_count ?? 0),
      temporary_failure_event_count: Number(eventRow.temporary_failure_event_count ?? 0),
      permanent_failure_event_count: Number(eventRow.permanent_failure_event_count ?? 0),
      unknown_event_count: Number(eventRow.unknown_event_count ?? 0),
      last_activity_at:
        activityRow.last_activity_at === null || activityRow.last_activity_at === undefined
          ? null
          : String(activityRow.last_activity_at),
    };
    if (!isMarketingCampaignResults(result)) {
      throw new EmailPolicyValidationError("Los resultados de la campaña no son válidos.");
    }
    return result;
  }

  async listEvents(outboxId: string): Promise<readonly EmailDeliveryEvent[]> {
    const id = requiredText(outboxId, "El envío");
    const result = await this.executor.execute(
      `SELECT id, outbox_id, campaign_id, recipient_id, kind, provider_message_id,
              error, occurred_at, expires_at, kind_override
       FROM email_delivery_events WHERE outbox_id = ? ORDER BY occurred_at ASC, id ASC`,
      [id],
    );
    return result.rows.map(rowToEvent);
  }

  async deliverNext(
    provider: EmailDeliveryProvider,
    actor: string,
    requestId: string,
    nowIso = this.clock.nowIso(),
  ): Promise<EmailDeliveryResult | null> {
    const providerId = requiredText(provider.id, "El proveedor", 100);
    const normalizedActor = requiredText(actor, "El actor");
    const normalizedRequestId = requiredText(requestId, "La solicitud");
    if (!isIsoDateTime(nowIso))
      throw new EmailPolicyValidationError("La fecha de envío no es válida.");
    await this.recoverStuckSending(normalizedActor, `${normalizedRequestId}:recover`, nowIso);
    const claimed = await inTransaction(this.executor, async (transaction) => {
      const attemptsUsed = await countAttemptBudget(transaction, nowIso);
      if (attemptsUsed >= EMAIL_DAILY_ATTEMPT_LIMIT) return null;
      const result = await transaction.execute(
        `SELECT eo.id AS id, eo.campaign_id AS campaign_id, eo.recipient_id AS recipient_id,
                eo.provider_id AS provider_id, eo.status AS status, eo.attempt_count AS attempt_count,
                eo.next_attempt_at AS next_attempt_at, eo.last_error AS last_error,
                eo.provider_message_id AS provider_message_id, eo.created_at AS created_at,
                eo.updated_at AS updated_at, eo.terminal_outcome AS terminal_outcome
         FROM email_outbox eo
         INNER JOIN email_campaign_dispatches d ON d.campaign_id = eo.campaign_id
                AND d.state = 'armed'
         WHERE eo.attempt_count < ?
           AND (eo.status = 'queued' OR
                (eo.status = 'error' AND (eo.terminal_outcome IS NULL OR eo.terminal_outcome = 'error')
                 AND eo.next_attempt_at IS NOT NULL AND eo.next_attempt_at <= ?))
         ORDER BY CASE WHEN eo.status = 'queued' THEN 0 ELSE 1 END,
                  COALESCE(eo.next_attempt_at, eo.created_at) ASC, eo.id ASC
         LIMIT 1`,
        [EMAIL_MAX_ATTEMPTS, nowIso],
      );
      const row = result.rows[0];
      if (!row) return null;
      const currentAttempt = Number(row.attempt_count);
      const update = await transaction.execute(
        `UPDATE email_outbox
         SET status = 'sending', provider_id = ?, attempt_count = attempt_count + 1,
             next_attempt_at = NULL, terminal_outcome = NULL, updated_at = ?
         WHERE id = ? AND status = ? AND attempt_count = ?`,
        [providerId, nowIso, String(row.id), String(row.status), currentAttempt],
      );
      if (update.rowsAffected !== 1) return null;
      return rowToOutbox({
        ...row,
        status: "sending",
        provider_id: providerId,
        attempt_count: currentAttempt + 1,
        next_attempt_at: null,
        updated_at: nowIso,
      });
    });
    if (!claimed) return null;

    const messageResult = await this.executor.execute(
      `SELECT mc.subject, mc.message, cr.name_snapshot, cr.email_snapshot, ec.status AS consent_status
       FROM marketing_campaigns mc
       INNER JOIN campaign_recipients cr
         ON cr.campaign_id = mc.id AND cr.customer_id = ?
       LEFT JOIN email_consents ec ON ec.customer_id = cr.customer_id
       WHERE mc.id = ?`,
      [claimed.recipient_id, claimed.campaign_id],
    );
    const messageRow = messageResult.rows[0];
    if (
      !messageRow ||
      !isEmailSendableConsent(String(messageRow.consent_status) as EmailConsentStatus)
    ) {
      return this.finalizeFailure(
        claimed,
        { outcome: "rejected", kind: "permanent", message: "Consentimiento no habilita el envío." },
        normalizedActor,
        normalizedRequestId,
        nowIso,
      );
    }
    const message: EmailMessage = {
      outbox_id: claimed.id,
      campaign_id: claimed.campaign_id,
      recipient_id: claimed.recipient_id,
      to: String(messageRow.email_snapshot),
      recipient_name: String(messageRow.name_snapshot),
      subject: String(messageRow.subject),
      text: String(messageRow.message),
    };
    let providerResult: EmailProviderResult;
    try {
      providerResult = await provider.send(message);
    } catch {
      providerResult = {
        outcome: "rejected",
        kind: "temporary",
        message: "El proveedor no respondió.",
      };
    }
    if (!isEmailProviderResult(providerResult)) {
      providerResult = {
        outcome: "rejected",
        kind: "temporary",
        message: "El proveedor devolvió un resultado inválido.",
      };
    }
    if (providerResult.outcome === "accepted") {
      return this.finalizeAccepted(
        claimed,
        providerResult.provider_message_id,
        normalizedActor,
        normalizedRequestId,
        nowIso,
      );
    }
    return this.finalizeFailure(
      claimed,
      providerResult,
      normalizedActor,
      normalizedRequestId,
      nowIso,
    );
  }

  async purgeExpired(nowIso: string): Promise<number> {
    if (!isIsoDateTime(nowIso))
      throw new EmailPolicyValidationError("La fecha de limpieza no es válida.");
    const result = await this.executor.execute(
      "DELETE FROM email_delivery_events WHERE expires_at <= ?",
      [nowIso],
    );
    return result.rowsAffected;
  }

  private async finalizeAccepted(
    claimed: EmailOutboxRecord,
    providerMessageId: string | null,
    actor: string,
    requestId: string,
    nowIso: string,
  ): Promise<EmailDeliveryResult> {
    return inTransaction(this.executor, async (transaction) => {
      const update = await transaction.execute(
        `UPDATE email_outbox
         SET status = 'sent', terminal_outcome = NULL, next_attempt_at = NULL, last_error = NULL,
             provider_message_id = ?, updated_at = ?
         WHERE id = ? AND status = 'sending' AND attempt_count = ?`,
        [providerMessageId, nowIso, claimed.id, claimed.attempt_count],
      );
      if (update.rowsAffected !== 1) throw new TursoUnavailableError();
      await this.insertEvent(transaction, claimed, "accepted", providerMessageId, null, nowIso);
      await audit(
        transaction,
        this.clock,
        actor,
        "email_outbox",
        claimed.id,
        "sent",
        requestId,
        nowIso,
      );
      return {
        status: "sent",
        outbox: {
          ...claimed,
          status: "sent",
          next_attempt_at: null,
          last_error: null,
          provider_message_id: providerMessageId,
          updated_at: nowIso,
        },
      };
    });
  }

  private async finalizeFailure(
    claimed: EmailOutboxRecord,
    result: Extract<EmailProviderResult, { outcome: "rejected" }>,
    actor: string,
    requestId: string,
    nowIso: string,
  ): Promise<EmailDeliveryResult> {
    const error =
      result.kind === "permanent"
        ? "El destinatario no puede recibir este correo."
        : safeProviderError(result);
    const nextAttemptAt =
      result.kind === "temporary" ? emailRetryAt(claimed.attempt_count, nowIso) : null;
    const deliveryStatus: EmailDeliveryStatus = nextAttemptAt ? "retry_scheduled" : "error";
    // Terminal marker only when no further retry is scheduled; keep NULL while retrying.
    const terminalOutcome = nextAttemptAt ? null : "error";
    return inTransaction(this.executor, async (transaction) => {
      const update = await transaction.execute(
        `UPDATE email_outbox
         SET status = 'error', terminal_outcome = ?, next_attempt_at = ?, last_error = ?, updated_at = ?
         WHERE id = ? AND status = 'sending' AND attempt_count = ?`,
        [terminalOutcome, nextAttemptAt, error, nowIso, claimed.id, claimed.attempt_count],
      );
      if (update.rowsAffected !== 1) throw new TursoUnavailableError();
      await this.insertEvent(
        transaction,
        claimed,
        result.kind === "temporary" ? "temporary_failure" : "permanent_failure",
        null,
        error,
        nowIso,
      );
      await audit(
        transaction,
        this.clock,
        actor,
        "email_outbox",
        claimed.id,
        result.kind === "temporary" ? "retry" : result.kind === "configuration" ? "pause" : "error",
        requestId,
        nowIso,
      );
      if (result.kind === "configuration") {
        await transaction.execute(
          `UPDATE email_campaign_dispatches
              SET state = 'paused', paused_at = ?, paused_reason = ?, updated_at = ?, updated_by = ?
            WHERE campaign_id = ?`,
          [nowIso, CONFIGURATION_FAILURE_MESSAGE, nowIso, actor, claimed.campaign_id],
        );
      }
      return {
        status: deliveryStatus,
        outbox: {
          ...claimed,
          status: "error",
          next_attempt_at: nextAttemptAt,
          last_error: error,
          updated_at: nowIso,
        },
      };
    });
  }

  private async insertEvent(
    transaction: TursoExecutor,
    claimed: EmailOutboxRecord,
    kind: EmailDeliveryEvent["kind"],
    providerMessageId: string | null,
    error: string | null,
    occurredAt: string,
  ): Promise<void> {
    const storedKind = kind === "unknown_outcome" ? "temporary_failure" : kind;
    const kindOverride = kind === "unknown_outcome" ? "unknown_outcome" : null;
    await transaction.execute(
      `INSERT INTO email_delivery_events
       (id, outbox_id, campaign_id, recipient_id, kind, provider_message_id, error, occurred_at, expires_at,
        kind_override)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        this.clock.uuid(),
        claimed.id,
        claimed.campaign_id,
        claimed.recipient_id,
        storedKind,
        providerMessageId,
        error,
        occurredAt,
        emailDeliveryEventExpiry(occurredAt),
        kindOverride,
      ],
    );
  }
}
