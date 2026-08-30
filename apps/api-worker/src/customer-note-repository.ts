import type {
  CreateCustomerNoteRequest,
  CustomerNote,
  PatchCustomerNoteRequest,
} from "@publiex/api-contract";

import {
  inTransaction,
  RecordNotFoundError,
  RevisionConflictError,
  systemClock,
  TursoUnavailableError,
} from "./turso";
import type { SqlRow, TursoClock, TursoExecutor } from "./turso";

function rowToNote(row: SqlRow): CustomerNote {
  return {
    id: String(row.id),
    customer_id: String(row.customer_id),
    text: String(row.text),
    is_important: Number(row.is_important) === 1,
    revision: Number(row.revision),
    created_by: String(row.created_by),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export class CustomerNoteRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock = systemClock,
  ) {}

  async list(customerId: string): Promise<CustomerNote[]> {
    const result = await this.executor.execute(
      `SELECT * FROM customer_notes
       WHERE customer_id = ? AND deleted_at IS NULL
       ORDER BY created_at DESC`,
      [customerId],
    );
    return result.rows.map(rowToNote);
  }

  async latestImportant(customerId: string): Promise<CustomerNote | null> {
    const result = await this.executor.execute(
      `SELECT * FROM customer_notes
       WHERE customer_id = ? AND deleted_at IS NULL AND is_important = 1
       ORDER BY updated_at DESC, id DESC LIMIT 1`,
      [customerId],
    );
    const row = result.rows[0];
    return row ? rowToNote(row) : null;
  }

  async get(id: string): Promise<CustomerNote | undefined> {
    const result = await this.executor.execute(
      "SELECT * FROM customer_notes WHERE id = ? AND deleted_at IS NULL",
      [id],
    );
    return result.rows[0] ? rowToNote(result.rows[0]) : undefined;
  }

  async create(
    customerId: string,
    input: CreateCustomerNoteRequest,
    actor: string,
    requestId: string,
  ): Promise<CustomerNote> {
    return inTransaction(this.executor, async (transaction) => {
      const now = this.clock.nowIso();
      const id = this.clock.uuid();
      const result = await transaction.execute(
        `INSERT INTO customer_notes
         (id, customer_id, text, is_important, revision, created_by, created_at, updated_at, deleted_at)
         SELECT ?, ?, ?, ?, 1, ?, ?, ?, NULL
         WHERE EXISTS (SELECT 1 FROM customers WHERE id = ? AND deleted_at IS NULL)`,
        [
          id,
          customerId,
          input.text.trim(),
          input.is_important ? 1 : 0,
          actor,
          now,
          now,
          customerId,
        ],
      );
      if (result.rowsAffected !== 1) throw new RecordNotFoundError();
      await this.audit(transaction, actor, id, "create", requestId, now);
      const note = await this.getWithExecutor(transaction, customerId, id);
      if (!note) throw new TursoUnavailableError();
      return note;
    });
  }

  async update(
    customerId: string,
    id: string,
    patch: PatchCustomerNoteRequest,
    expectedRevision: number,
    actor: string,
    requestId: string,
  ): Promise<CustomerNote> {
    return inTransaction(this.executor, async (transaction) => {
      const fields = Object.keys(patch) as Array<keyof PatchCustomerNoteRequest>;
      const assignments = fields.map((field) => `${field} = ?`);
      const values = fields.map((field) => {
        const value = patch[field];
        if (field === "is_important") return value ? 1 : 0;
        return String(value).trim();
      });
      const now = this.clock.nowIso();
      const result = await transaction.execute(
        `UPDATE customer_notes SET ${assignments.join(", ")}, revision = revision + 1, updated_at = ?
         WHERE id = ? AND customer_id = ? AND deleted_at IS NULL AND revision = ?`,
        [...values, now, id, customerId, expectedRevision],
      );
      if (result.rowsAffected !== 1) {
        const current = await this.getWithExecutor(transaction, customerId, id);
        if (!current) throw new RecordNotFoundError();
        throw new RevisionConflictError();
      }
      await this.audit(transaction, actor, id, "update", requestId, now);
      const note = await this.getWithExecutor(transaction, customerId, id);
      if (!note) throw new TursoUnavailableError();
      return note;
    });
  }

  private async getWithExecutor(
    executor: TursoExecutor,
    customerId: string,
    id: string,
  ): Promise<CustomerNote | undefined> {
    const result = await executor.execute(
      "SELECT * FROM customer_notes WHERE id = ? AND customer_id = ? AND deleted_at IS NULL",
      [id, customerId],
    );
    return result.rows[0] ? rowToNote(result.rows[0]) : undefined;
  }

  private async audit(
    executor: TursoExecutor,
    actor: string,
    entityId: string,
    action: "create" | "update",
    requestId: string,
    occurredAt: string,
  ): Promise<void> {
    await executor.execute(
      `INSERT INTO audit_log
       (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [this.clock.uuid(), actor, "customer_notes", entityId, action, occurredAt, requestId],
    );
  }
}
