import {
  validateExportSettingsRequest,
  type ExportSettings,
  type UpdateExportSettingsRequest,
} from "@publiex/api-contract";

import {
  inTransaction,
  RecordNotFoundError,
  RevisionConflictError,
  systemClock,
  TursoUnavailableError,
} from "./turso";
import type { SqlRow, TursoClock, TursoExecutor } from "./turso";

const EXPORT_SETTINGS_ID = "default";

export class ExportSettingsValidationError extends Error {
  constructor(message = "La configuración de exportes no es válida.") {
    super(message);
    this.name = "ExportSettingsValidationError";
  }
}

function rowToExportSettings(row: SqlRow): ExportSettings {
  return {
    default_folder: String(row.default_folder ?? ""),
    revision: Number(row.revision),
    updated_at: String(row.updated_at ?? ""),
  };
}

export class ExportSettingsRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock = systemClock,
  ) {}

  async get(): Promise<ExportSettings | undefined> {
    return this.getWithExecutor(this.executor);
  }

  async put(
    input: UpdateExportSettingsRequest,
    actor: string,
    requestId: string,
  ): Promise<ExportSettings> {
    const validationMessage = validateExportSettingsRequest(input);
    if (validationMessage) throw new ExportSettingsValidationError(validationMessage);

    return inTransaction(this.executor, async (transaction) => {
      const current = await this.getWithExecutor(transaction);
      if (!current) throw new RecordNotFoundError();
      if (input.revision !== current.revision) throw new RevisionConflictError();

      const now = this.clock.nowIso();
      const result = await transaction.execute(
        `UPDATE export_settings
            SET default_folder = ?, revision = revision + 1, updated_at = ?, updated_by = ?
          WHERE id = ? AND revision = ?`,
        [input.default_folder, now, actor, EXPORT_SETTINGS_ID, current.revision],
      );
      if (result.rowsAffected !== 1) throw new RevisionConflictError();

      await transaction.execute(
        `INSERT INTO audit_log
         (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [this.clock.uuid(), actor, "export_settings", EXPORT_SETTINGS_ID, "update", now, requestId],
      );

      const updated = await this.getWithExecutor(transaction);
      if (!updated) throw new TursoUnavailableError();
      return updated;
    });
  }

  private async getWithExecutor(executor: TursoExecutor): Promise<ExportSettings | undefined> {
    const result = await executor.execute(
      `SELECT default_folder, revision, updated_at
         FROM export_settings WHERE id = ?`,
      [EXPORT_SETTINGS_ID],
    );
    const row = result.rows[0];
    return row ? rowToExportSettings(row) : undefined;
  }
}
