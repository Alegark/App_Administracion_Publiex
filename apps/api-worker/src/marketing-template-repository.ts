import {
  isCreateMarketingTemplateRequest,
  isPatchMarketingTemplateRequest,
  type CreateMarketingTemplateRequest,
  type MarketingTemplate,
  type PatchMarketingTemplateRequest,
} from "@publiex/api-contract";

import {
  inTransaction,
  RecordNotFoundError,
  RevisionConflictError,
  systemClock,
  TursoUnavailableError,
} from "./turso";
import type { SqlRow, TursoClock, TursoExecutor } from "./turso";

export class MarketingTemplateValidationError extends Error {
  constructor(message = "La plantilla de correo no tiene datos válidos.") {
    super(message);
    this.name = "MarketingTemplateValidationError";
  }
}

const TEMPLATE_SELECT = `
  SELECT id, name, subject_template, body_template, is_active, revision,
         created_at, updated_at, archived_at
    FROM email_templates`;

function rowToTemplate(row: SqlRow): MarketingTemplate {
  const id = row.id;
  const name = row.name;
  const subject = row.subject_template;
  const body = row.body_template;
  const revision = Number(row.revision);
  const isActive = Number(row.is_active);
  if (
    typeof id !== "string" ||
    typeof name !== "string" ||
    typeof subject !== "string" ||
    typeof body !== "string" ||
    !Number.isSafeInteger(revision) ||
    revision < 1 ||
    (isActive !== 0 && isActive !== 1) ||
    typeof row.created_at !== "string" ||
    typeof row.updated_at !== "string"
  ) {
    throw new TursoUnavailableError();
  }
  return {
    id,
    name,
    subject_template: subject,
    body_template: body,
    is_active: isActive === 1,
    revision,
    created_at: row.created_at,
    updated_at: row.updated_at,
    archived_at:
      row.archived_at === null || row.archived_at === undefined ? null : String(row.archived_at),
  };
}

function normalizeText(value: string): string {
  const normalized = value.trim();
  if (!normalized) throw new MarketingTemplateValidationError();
  return normalized;
}

function normalizeCreate(input: CreateMarketingTemplateRequest): {
  name: string;
  subjectTemplate: string;
  bodyTemplate: string;
  isActive: boolean;
} {
  if (!isCreateMarketingTemplateRequest(input)) throw new MarketingTemplateValidationError();
  return {
    name: normalizeText(input.name),
    subjectTemplate: normalizeText(input.subject_template),
    bodyTemplate: normalizeText(input.body_template),
    isActive: input.is_active !== false,
  };
}

function normalizePatch(input: PatchMarketingTemplateRequest): Partial<{
  name: string;
  subjectTemplate: string;
  bodyTemplate: string;
  isActive: boolean;
}> {
  if (!isPatchMarketingTemplateRequest(input)) throw new MarketingTemplateValidationError();
  const patch: Partial<{
    name: string;
    subjectTemplate: string;
    bodyTemplate: string;
    isActive: boolean;
  }> = {};
  if (input.name !== undefined) patch.name = normalizeText(input.name);
  if (input.subject_template !== undefined) {
    patch.subjectTemplate = normalizeText(input.subject_template);
  }
  if (input.body_template !== undefined) patch.bodyTemplate = normalizeText(input.body_template);
  if (input.is_active !== undefined) patch.isActive = input.is_active;
  if (Object.keys(patch).length === 0) throw new MarketingTemplateValidationError();
  return patch;
}

export class MarketingTemplateRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock = systemClock,
  ) {}

  async list(): Promise<readonly MarketingTemplate[]> {
    const result = await this.executor.execute(
      `${TEMPLATE_SELECT}
       WHERE archived_at IS NULL
       ORDER BY is_active DESC, updated_at DESC, id ASC`,
    );
    return result.rows.map(rowToTemplate);
  }

  async get(id: string): Promise<MarketingTemplate> {
    const result = await this.executor.execute(
      `${TEMPLATE_SELECT}
       WHERE id = ? AND archived_at IS NULL`,
      [id],
    );
    const row = result.rows[0];
    if (!row) throw new RecordNotFoundError();
    return rowToTemplate(row);
  }

  async create(
    input: CreateMarketingTemplateRequest,
    actor: string,
    requestId: string,
  ): Promise<MarketingTemplate> {
    const normalized = normalizeCreate(input);
    return inTransaction(this.executor, async (transaction) => {
      const id = this.clock.uuid();
      const now = this.clock.nowIso();
      const inserted = await transaction.execute(
        `INSERT INTO email_templates
           (id, name, subject_template, body_template, is_active, revision, created_at, updated_at, archived_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?, NULL)`,
        [
          id,
          normalized.name,
          normalized.subjectTemplate,
          normalized.bodyTemplate,
          normalized.isActive ? 1 : 0,
          now,
          now,
        ],
      );
      if (inserted.rowsAffected !== 1) throw new TursoUnavailableError();
      await this.audit(transaction, actor, id, "create", requestId, now);
      const created = await this.getWithExecutor(transaction, id);
      if (!created) throw new TursoUnavailableError();
      return created;
    });
  }

  async update(
    id: string,
    input: PatchMarketingTemplateRequest,
    expectedRevision: number,
    actor: string,
    requestId: string,
  ): Promise<MarketingTemplate> {
    const patch = normalizePatch(input);
    return inTransaction(this.executor, async (transaction) => {
      const current = await this.getWithExecutor(transaction, id);
      if (!current) throw new RecordNotFoundError();

      const assignments: string[] = [];
      const values: unknown[] = [];
      const entries: Array<[keyof typeof patch, string]> = [
        ["name", "name"],
        ["subjectTemplate", "subject_template"],
        ["bodyTemplate", "body_template"],
      ];
      for (const [key, column] of entries) {
        if (patch[key] !== undefined) {
          assignments.push(`${column} = ?`);
          values.push(patch[key]);
        }
      }
      if (patch.isActive !== undefined) {
        assignments.push("is_active = ?");
        values.push(patch.isActive ? 1 : 0);
      }
      if (assignments.length === 0) throw new MarketingTemplateValidationError();

      const now = this.clock.nowIso();
      const result = await transaction.execute(
        `UPDATE email_templates
            SET ${assignments.join(", ")}, revision = revision + 1, updated_at = ?
          WHERE id = ? AND archived_at IS NULL AND revision = ?`,
        [...values, now, id, expectedRevision],
      );
      if (result.rowsAffected !== 1) {
        if (!(await this.getWithExecutor(transaction, id))) throw new RecordNotFoundError();
        throw new RevisionConflictError();
      }
      await this.audit(transaction, actor, id, "update", requestId, now);
      const updated = await this.getWithExecutor(transaction, id);
      if (!updated) throw new TursoUnavailableError();
      return updated;
    });
  }

  async archive(
    id: string,
    expectedRevision: number,
    actor: string,
    requestId: string,
  ): Promise<MarketingTemplate> {
    return inTransaction(this.executor, async (transaction) => {
      const now = this.clock.nowIso();
      const result = await transaction.execute(
        `UPDATE email_templates
            SET is_active = 0, archived_at = ?, updated_at = ?, revision = revision + 1
          WHERE id = ? AND archived_at IS NULL AND revision = ?`,
        [now, now, id, expectedRevision],
      );
      if (result.rowsAffected !== 1) {
        const current = await this.getWithExecutor(transaction, id);
        if (!current) throw new RecordNotFoundError();
        throw new RevisionConflictError();
      }
      await this.audit(transaction, actor, id, "archive", requestId, now);
      const archived = await this.getWithExecutor(transaction, id);
      if (!archived) throw new TursoUnavailableError();
      return archived;
    });
  }

  private async getWithExecutor(
    executor: TursoExecutor,
    id: string,
  ): Promise<MarketingTemplate | undefined> {
    const result = await executor.execute(`${TEMPLATE_SELECT} WHERE id = ?`, [id]);
    const row = result.rows[0];
    return row ? rowToTemplate(row) : undefined;
  }

  private async audit(
    executor: TursoExecutor,
    actor: string,
    templateId: string,
    action: "create" | "update" | "archive",
    requestId: string,
    occurredAt: string,
  ): Promise<void> {
    await executor.execute(
      `INSERT INTO audit_log
       (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [this.clock.uuid(), actor, "email_templates", templateId, action, occurredAt, requestId],
    );
  }
}
