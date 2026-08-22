import {
  isCreateMarketingCampaignRequest,
  isPatchMarketingCampaignRequest,
  type CreateMarketingCampaignRequest,
  type MarketingCampaign,
  type MarketingCampaignRecipient,
  type MarketingCampaignSelection,
  type MarketingCampaignSummary,
  type PatchMarketingCampaignRequest,
} from "@publiex/api-contract";

import {
  inTransaction,
  RecordNotFoundError,
  RevisionConflictError,
  systemClock,
  TursoUnavailableError,
} from "./turso";
import type { SqlRow, TursoClock, TursoExecutor } from "./turso";

export class MarketingValidationError extends Error {
  constructor() {
    super("La campaña de marketing no tiene datos validos.");
    this.name = "MarketingValidationError";
  }
}

interface RecipientSeed {
  readonly customer_id: string;
  readonly name_snapshot: string;
  readonly email_snapshot: string;
}

function normalizeCampaignText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeCustomerIds(ids: readonly string[] | undefined): string[] {
  const normalized = (ids ?? []).map((id) => (typeof id === "string" ? id.trim() : ""));
  if (normalized.some((id) => id.length === 0) || new Set(normalized).size !== normalized.length) {
    throw new MarketingValidationError();
  }
  return normalized;
}

function rowToRecipient(row: SqlRow): MarketingCampaignRecipient {
  return {
    campaign_id: String(row.campaign_id),
    customer_id: String(row.customer_id),
    name_snapshot: String(row.name_snapshot),
    email_snapshot: String(row.email_snapshot),
    status: "draft",
    error: row.error === null || row.error === undefined ? null : String(row.error),
  };
}

function rowToSummary(row: SqlRow): MarketingCampaignSummary {
  return {
    id: String(row.id),
    name: String(row.name),
    subject: String(row.subject),
    channel: "email",
    status: "draft",
    selection: String(row.selection) as MarketingCampaignSelection,
    recipient_count: Number(row.recipient_count ?? 0),
    revision: Number(row.revision),
    created_by: String(row.created_by),
    updated_by: String(row.updated_by),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function rowToCampaign(
  row: SqlRow,
  recipients: readonly MarketingCampaignRecipient[],
): MarketingCampaign {
  return {
    ...rowToSummary({ ...row, recipient_count: recipients.length }),
    message: String(row.message),
    recipients,
  };
}

const CUSTOMER_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidEmail(value: string): boolean {
  return value.length <= 320 && CUSTOMER_EMAIL_PATTERN.test(value);
}

function snapshotFromCustomer(row: SqlRow | undefined): RecipientSeed | undefined {
  if (!row) return undefined;
  const email = typeof row.email === "string" ? row.email.trim() : "";
  if (!email || !isValidEmail(email)) return undefined;
  const nameCandidates = [row.name, row.legal_name, row.trade_name];
  const name = nameCandidates.find((value) => typeof value === "string" && value.trim().length > 0);
  return {
    customer_id: String(row.id),
    name_snapshot: typeof name === "string" ? name.trim() : "Cliente",
    email_snapshot: email,
  };
}

export class MarketingCampaignRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock = systemClock,
  ) {}

  async create(
    input: CreateMarketingCampaignRequest,
    actor: string,
    requestId: string,
  ): Promise<MarketingCampaign> {
    if (!isCreateMarketingCampaignRequest(input)) throw new MarketingValidationError();
    const name = normalizeCampaignText(input.name);
    const subject = normalizeCampaignText(input.subject);
    const message = normalizeCampaignText(input.message);
    if (!name || !subject || !message) throw new MarketingValidationError();
    const customerIds = normalizeCustomerIds(input.customer_ids);
    if (input.selection === "manual" && customerIds.length === 0)
      throw new MarketingValidationError();

    return inTransaction(this.executor, async (transaction) => {
      const recipients = await this.resolveRecipients(transaction, input.selection, customerIds);
      const now = this.clock.nowIso();
      const id = this.clock.uuid();
      const insert = await transaction.execute(
        `INSERT INTO marketing_campaigns (
           id, name, subject, message, channel, status, selection, revision,
           created_by, updated_by, created_at, updated_at
         ) VALUES (?, ?, ?, ?, 'email', 'draft', ?, 1, ?, ?, ?, ?)`,
        [id, name, subject, message, input.selection, actor, actor, now, now],
      );
      if (insert.rowsAffected !== 1) throw new TursoUnavailableError();
      await this.insertRecipients(transaction, id, recipients);
      await this.audit(actor, id, "create", requestId, now, transaction);
      return this.getWithExecutor(transaction, id);
    });
  }

  async update(
    id: string,
    patch: PatchMarketingCampaignRequest,
    expectedRevision: number,
    actor: string,
    requestId: string,
  ): Promise<MarketingCampaign> {
    if (!isPatchMarketingCampaignRequest(patch)) throw new MarketingValidationError();
    return inTransaction(this.executor, async (transaction) => {
      const current = await this.getRowWithExecutor(transaction, id);
      if (!current) throw new RecordNotFoundError();
      const currentRecipients = await transaction.execute(
        "SELECT customer_id FROM campaign_recipients WHERE campaign_id = ? ORDER BY customer_id ASC",
        [id],
      );
      const selection =
        patch.selection ?? (String(current.selection) as MarketingCampaignSelection);
      const customerIds = normalizeCustomerIds(
        patch.customer_ids ?? currentRecipients.rows.map((row) => String(row.customer_id)),
      );
      if (selection === "all" && patch.customer_ids !== undefined && customerIds.length > 0) {
        throw new MarketingValidationError();
      }
      if (selection === "manual" && customerIds.length === 0) throw new MarketingValidationError();
      const recipients = await this.resolveRecipients(transaction, selection, customerIds);
      const assignments: string[] = [];
      const values: unknown[] = [];
      for (const field of ["name", "subject", "message"] as const) {
        if (Object.prototype.hasOwnProperty.call(patch, field)) {
          const value = normalizeCampaignText(patch[field]);
          if (!value) throw new MarketingValidationError();
          assignments.push(`${field} = ?`);
          values.push(value);
        }
      }
      if (Object.prototype.hasOwnProperty.call(patch, "selection")) {
        assignments.push("selection = ?");
        values.push(selection);
      }
      const now = this.clock.nowIso();
      const result = await transaction.execute(
        `UPDATE marketing_campaigns
            SET ${assignments.length > 0 ? `${assignments.join(", ")}, ` : ""}
                revision = revision + 1, updated_by = ?, updated_at = ?
          WHERE id = ? AND revision = ?`,
        [...values, actor, now, id, expectedRevision],
      );
      if (result.rowsAffected !== 1) {
        if (!(await this.getRowWithExecutor(transaction, id))) throw new RecordNotFoundError();
        throw new RevisionConflictError();
      }
      await transaction.execute("DELETE FROM campaign_recipients WHERE campaign_id = ?", [id]);
      await this.insertRecipients(transaction, id, recipients);
      await this.audit(actor, id, "update", requestId, now, transaction);
      return this.getWithExecutor(transaction, id);
    });
  }

  async list(): Promise<readonly MarketingCampaignSummary[]> {
    const result = await this.executor.execute(
      `SELECT c.id, c.name, c.subject, c.channel, c.status, c.selection,
              c.revision, c.created_by, c.updated_by, c.created_at, c.updated_at,
              COUNT(cr.customer_id) AS recipient_count
         FROM marketing_campaigns c
         LEFT JOIN campaign_recipients cr ON cr.campaign_id = c.id
        GROUP BY c.id, c.name, c.subject, c.channel, c.status, c.selection,
                 c.revision, c.created_by, c.updated_by, c.created_at, c.updated_at
        ORDER BY c.updated_at DESC, c.id ASC`,
    );
    return result.rows.map(rowToSummary);
  }

  async get(id: string): Promise<MarketingCampaign> {
    return this.getWithExecutor(this.executor, id);
  }

  private async getWithExecutor(executor: TursoExecutor, id: string): Promise<MarketingCampaign> {
    const row = await this.getRowWithExecutor(executor, id);
    if (!row) throw new RecordNotFoundError();
    const result = await executor.execute(
      `SELECT campaign_id, customer_id, name_snapshot, email_snapshot, status, error
         FROM campaign_recipients WHERE campaign_id = ? ORDER BY customer_id ASC`,
      [id],
    );
    return rowToCampaign(row, result.rows.map(rowToRecipient));
  }

  private async getRowWithExecutor(
    executor: TursoExecutor,
    id: string,
  ): Promise<SqlRow | undefined> {
    const result = await executor.execute(
      `SELECT id, name, subject, message, channel, status, selection, revision,
              created_by, updated_by, created_at, updated_at
         FROM marketing_campaigns WHERE id = ?`,
      [id],
    );
    return result.rows[0];
  }

  private async resolveRecipients(
    executor: TursoExecutor,
    selection: MarketingCampaignSelection,
    customerIds: readonly string[],
  ): Promise<RecipientSeed[]> {
    if (selection === "all") {
      const result = await executor.execute(
        `SELECT id, name, legal_name, trade_name, email
           FROM customers WHERE deleted_at IS NULL ORDER BY id ASC`,
      );
      return result.rows.flatMap((row) => {
        const snapshot = snapshotFromCustomer(row);
        return snapshot ? [snapshot] : [];
      });
    }
    if (customerIds.length === 0) throw new MarketingValidationError();
    const placeholders = customerIds.map(() => "?").join(", ");
    const result = await executor.execute(
      `SELECT id, name, legal_name, trade_name, email
         FROM customers WHERE deleted_at IS NULL AND id IN (${placeholders})`,
      customerIds,
    );
    const byId = new Map(result.rows.map((row) => [String(row.id), row]));
    if (byId.size !== customerIds.length) throw new MarketingValidationError();
    return customerIds.map((id) => {
      const snapshot = snapshotFromCustomer(byId.get(id));
      if (!snapshot) throw new MarketingValidationError();
      return snapshot;
    });
  }

  private async insertRecipients(
    executor: TursoExecutor,
    campaignId: string,
    recipients: readonly RecipientSeed[],
  ): Promise<void> {
    for (const recipient of recipients) {
      const insert = await executor.execute(
        `INSERT INTO campaign_recipients (
           campaign_id, customer_id, name_snapshot, email_snapshot, status, error
         ) VALUES (?, ?, ?, ?, 'draft', NULL)`,
        [campaignId, recipient.customer_id, recipient.name_snapshot, recipient.email_snapshot],
      );
      if (insert.rowsAffected !== 1) throw new TursoUnavailableError();
    }
  }

  private async audit(
    actor: string,
    campaignId: string,
    action: "create" | "update",
    requestId: string,
    occurredAt: string,
    executor: TursoExecutor,
  ): Promise<void> {
    await executor.execute(
      `INSERT INTO audit_log
       (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [this.clock.uuid(), actor, "marketing_campaigns", campaignId, action, occurredAt, requestId],
    );
  }
}
