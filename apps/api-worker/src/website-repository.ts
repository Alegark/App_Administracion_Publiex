import {
  validateWebsiteRateRequest,
  type UpdateWebsitePublicationRequest,
  type UpdateWebsiteRateRequest,
  type WebsitePublication,
  type WebsiteRate,
} from "@publiex/api-contract";

import {
  inTransaction,
  RecordNotFoundError,
  RevisionConflictError,
  systemClock,
  TursoUnavailableError,
} from "./turso";
import type { SqlRow, TursoClock, TursoExecutor } from "./turso";

const WEBSITE_SETTINGS_ID = "default";

export class WebsiteValidationError extends Error {
  constructor(message = "La configuración web no es válida.") {
    super(message);
    this.name = "WebsiteValidationError";
  }
}

function rowText(row: SqlRow, field: string): string {
  const value = row[field];
  if (value === null || value === undefined) throw new TursoUnavailableError();
  return String(value);
}

function rowNullableText(row: SqlRow, field: string): string | null {
  const value = row[field];
  return value === null || value === undefined ? null : String(value);
}

function rowNumber(row: SqlRow, field: string): number {
  const value = Number(row[field]);
  if (!Number.isSafeInteger(value) || value < 0) throw new TursoUnavailableError();
  return value;
}

function rowToRate(row: SqlRow): WebsiteRate {
  const rate = rowNumber(row, "ves_minor_per_usd");
  if (rate < 1) throw new TursoUnavailableError();
  return {
    id: rowText(row, "id"),
    ves_minor_per_usd: rate,
    source: rowText(row, "source"),
    effective_at: rowText(row, "effective_at"),
    revision: Math.max(1, rowNumber(row, "revision")),
    created_at: rowText(row, "created_at"),
  };
}

function rowToPublication(row: SqlRow): WebsitePublication {
  const productsTotal = rowNumber(row, "products_total");
  const productsVisible = rowNumber(row, "products_visible");
  if (productsVisible > productsTotal) throw new TursoUnavailableError();

  const status = rowText(row, "status");
  if (
    status !== "published" &&
    status !== "processing" &&
    status !== "error" &&
    status !== "offline"
  ) {
    throw new TursoUnavailableError();
  }

  return {
    status,
    automatic_publish: Number(row.automatic_publish) === 1,
    products_total: productsTotal,
    products_visible: productsVisible,
    images_total: rowNumber(row, "images_total"),
    pending_changes: rowNumber(row, "pending_changes"),
    error_count: rowNumber(row, "error_count"),
    last_published_at: rowNullableText(row, "last_published_at"),
    last_error: rowNullableText(row, "last_error"),
    revision: Math.max(1, rowNumber(row, "revision")),
    updated_at: rowText(row, "updated_at"),
  };
}

export class WebsiteRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock = systemClock,
  ) {}

  async getCurrentRate(): Promise<WebsiteRate | undefined> {
    const result = await this.executor.execute(
      `SELECT id, ves_minor_per_usd, source, effective_at, revision, created_at
         FROM exchange_rates
        WHERE is_current = 1
        LIMIT 1`,
    );
    const row = result.rows[0];
    return row ? rowToRate(row) : undefined;
  }

  async getRateHistory(): Promise<WebsiteRate[]> {
    const result = await this.executor.execute(
      `SELECT id, ves_minor_per_usd, source, effective_at, revision, created_at
         FROM exchange_rates
        ORDER BY effective_at DESC, revision DESC
        LIMIT 50`,
    );
    return result.rows.map(rowToRate);
  }

  async getPublication(): Promise<WebsitePublication | undefined> {
    const result = await this.executor.execute(
      `SELECT ws.publication_status AS status,
              ws.automatic_publish,
              ws.pending_changes,
              ws.error_count,
              ws.last_published_at,
              ws.last_error,
              ws.revision,
              ws.updated_at,
              (SELECT COUNT(*) FROM products) AS products_total,
              (SELECT COUNT(*) FROM products WHERE is_active = 1 AND is_web_visible = 1) AS products_visible,
              (SELECT COUNT(*) FROM media_objects WHERE status = 'ready') AS images_total
         FROM website_settings ws
        WHERE ws.id = ?`,
      [WEBSITE_SETTINGS_ID],
    );
    const row = result.rows[0];
    return row ? rowToPublication(row) : undefined;
  }

  async updateRate(
    input: UpdateWebsiteRateRequest,
    actor: string,
    requestId: string,
  ): Promise<WebsiteRate> {
    const validationMessage = validateWebsiteRateRequest(input);
    if (validationMessage) throw new WebsiteValidationError(validationMessage);

    return inTransaction(this.executor, async (transaction) => {
      const current = await new WebsiteRepository(transaction, this.clock).getCurrentRate();
      const expected = input.expected_revision;
      if (current ? expected !== current.revision : expected !== null) {
        throw new RevisionConflictError();
      }

      const now = this.clock.nowIso();
      if (current) {
        const retired = await transaction.execute(
          `UPDATE exchange_rates SET is_current = 0 WHERE id = ? AND is_current = 1`,
          [current.id],
        );
        if (retired.rowsAffected !== 1) throw new RevisionConflictError();
      }

      const nextRevision = current ? current.revision + 1 : 1;
      const id = this.clock.uuid();
      const inserted = await transaction.execute(
        `INSERT INTO exchange_rates
           (id, ves_minor_per_usd, source, effective_at, revision, created_at, created_by, is_current)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
        [id, input.ves_minor_per_usd, input.source.trim(), now, nextRevision, now, actor],
      );
      if (inserted.rowsAffected !== 1) throw new TursoUnavailableError();

      await transaction.execute(
        `INSERT INTO audit_log
         (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [this.clock.uuid(), actor, "exchange_rates", id, "create", now, requestId],
      );

      const created = await transaction.execute(
        `SELECT id, ves_minor_per_usd, source, effective_at, revision, created_at
           FROM exchange_rates WHERE id = ?`,
        [id],
      );
      const row = created.rows[0];
      if (!row) throw new TursoUnavailableError();
      return rowToRate(row);
    });
  }

  async updatePublication(
    input: UpdateWebsitePublicationRequest,
    actor: string,
    requestId: string,
  ): Promise<WebsitePublication> {
    return inTransaction(this.executor, async (transaction) => {
      const current = await new WebsiteRepository(transaction, this.clock).getPublication();
      if (!current) throw new RecordNotFoundError();
      if (input.revision !== current.revision) throw new RevisionConflictError();

      const now = this.clock.nowIso();
      const result = await transaction.execute(
        `UPDATE website_settings
            SET automatic_publish = ?, revision = revision + 1, updated_at = ?, updated_by = ?
          WHERE id = ? AND revision = ?`,
        [input.automatic_publish ? 1 : 0, now, actor, WEBSITE_SETTINGS_ID, current.revision],
      );
      if (result.rowsAffected !== 1) throw new RevisionConflictError();

      await transaction.execute(
        `INSERT INTO audit_log
         (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          this.clock.uuid(),
          actor,
          "website_settings",
          WEBSITE_SETTINGS_ID,
          "update",
          now,
          requestId,
        ],
      );

      const updated = await new WebsiteRepository(transaction, this.clock).getPublication();
      if (!updated) throw new TursoUnavailableError();
      return updated;
    });
  }
}
