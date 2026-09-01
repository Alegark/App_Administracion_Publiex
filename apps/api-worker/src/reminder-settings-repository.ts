import {
  validateReminderSettingsRequest,
  type ReminderSettings,
  type UpdateReminderSettingsRequest,
} from "@publiex/api-contract";

import {
  inTransaction,
  RecordNotFoundError,
  RevisionConflictError,
  systemClock,
  TursoUnavailableError,
} from "./turso";
import type { SqlRow, TursoClock, TursoExecutor } from "./turso";

const REMINDER_SETTINGS_ID = "default";

export class ReminderSettingsValidationError extends Error {
  constructor(message = "La configuración de recordatorios no es válida.") {
    super(message);
    this.name = "ReminderSettingsValidationError";
  }
}

function rowToReminderSettings(row: SqlRow): ReminderSettings {
  return {
    order_done_not_delivered_days: Number(row.order_done_not_delivered_days),
    quote_review_days: Number(row.quote_review_days),
    inactive_customer_months: Number(row.inactive_customer_months),
    email_after_done_enabled: Number(row.email_after_done_enabled) === 1,
    revision: Number(row.revision),
    updated_at: String(row.updated_at ?? ""),
  };
}

export class ReminderSettingsRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock = systemClock,
  ) {}

  async get(): Promise<ReminderSettings | undefined> {
    return this.getWithExecutor(this.executor);
  }

  async put(
    input: UpdateReminderSettingsRequest,
    actor: string,
    requestId: string,
  ): Promise<ReminderSettings> {
    const validationMessage = validateReminderSettingsRequest(input);
    if (validationMessage) throw new ReminderSettingsValidationError(validationMessage);

    return inTransaction(this.executor, async (transaction) => {
      const current = await this.getWithExecutor(transaction);
      if (!current) throw new RecordNotFoundError();
      if (input.revision !== current.revision) throw new RevisionConflictError();

      const now = this.clock.nowIso();
      const result = await transaction.execute(
        `UPDATE reminder_settings
            SET order_done_not_delivered_days = ?, quote_review_days = ?,
                inactive_customer_months = ?, email_after_done_enabled = ?,
                revision = revision + 1, updated_at = ?, updated_by = ?
          WHERE id = ? AND revision = ?`,
        [
          input.order_done_not_delivered_days,
          input.quote_review_days,
          input.inactive_customer_months,
          input.email_after_done_enabled ? 1 : 0,
          now,
          actor,
          REMINDER_SETTINGS_ID,
          current.revision,
        ],
      );
      if (result.rowsAffected !== 1) throw new RevisionConflictError();

      await transaction.execute(
        `INSERT INTO audit_log
         (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          this.clock.uuid(),
          actor,
          "reminder_settings",
          REMINDER_SETTINGS_ID,
          "update",
          now,
          requestId,
        ],
      );
      const updated = await this.getWithExecutor(transaction);
      if (!updated) throw new TursoUnavailableError();
      return updated;
    });
  }

  private async getWithExecutor(executor: TursoExecutor): Promise<ReminderSettings | undefined> {
    const result = await executor.execute(
      `SELECT order_done_not_delivered_days, quote_review_days, inactive_customer_months,
              email_after_done_enabled, revision, updated_at
         FROM reminder_settings WHERE id = ?`,
      [REMINDER_SETTINGS_ID],
    );
    const row = result.rows[0];
    return row ? rowToReminderSettings(row) : undefined;
  }
}
