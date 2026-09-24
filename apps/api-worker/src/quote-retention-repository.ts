import {
  isQuoteRetentionGraceDays,
  isQuoteRetentionMonths,
  type QuoteRetentionGraceDays,
  type QuoteRetentionMonths,
  type QuoteRetentionSettingsResponse,
} from "@publiex/api-contract";

import { inTransaction, RevisionConflictError, TursoUnavailableError } from "./turso";
import type { SqlRow, TursoClock, TursoExecutor } from "./turso";

export const QUOTE_RETENTION_DEFAULT_MONTHS = 3 as const;
export const QUOTE_RETENTION_DEFAULT_GRACE_DAYS = 30 as const;
export const QUOTE_RETENTION_BATCH_SIZE = 50 as const;
export const QUOTE_RETENTION_SYSTEM_ACTOR = "system:quote-retention" as const;

export class QuoteRetentionValidationError extends Error {
  constructor(message = "La configuración de retención no es válida.") {
    super(message);
    this.name = "QuoteRetentionValidationError";
  }
}

export interface QuoteRetentionRunSummary {
  readonly skipped: boolean;
  readonly marked_count: number;
  readonly purged_count: number;
  readonly next_execution_at: string;
}

interface StoredQuoteRetentionSettings {
  readonly retention_months: QuoteRetentionMonths;
  readonly grace_days: QuoteRetentionGraceDays;
  readonly revision: number;
  readonly updated_at: string;
  readonly updated_by: string;
  readonly last_run_day: string | null;
  readonly last_run_at: string | null;
}

interface RetentionCandidate {
  readonly id: string;
  readonly closed_at: string;
  readonly retention_state: "active" | "pending_purge";
  readonly revision: number;
}

function rowText(row: SqlRow, key: string): string {
  const value = row[key];
  if (typeof value !== "string" || !value.trim()) throw new TursoUnavailableError();
  return value;
}

function rowNullableText(row: SqlRow, key: string): string | null {
  const value = row[key];
  return value === null || value === undefined ? null : String(value);
}

function minimizedActor(value: string | null): string | null {
  if (!value) return null;
  const normalized = value.trim();
  // Subjects such as auth0|... or system:... are pseudonymous identifiers.
  // Email addresses, whitespace and arbitrary free text are omitted from the
  // retained ledger so a permanent record does not become a PII archive.
  return /^[A-Za-z0-9:_|.-]{1,128}$/.test(normalized) ? normalized : null;
}

function asMonths(value: unknown): QuoteRetentionMonths {
  const normalized = value === null || value === undefined ? null : Number(value);
  if (!isQuoteRetentionMonths(normalized)) throw new TursoUnavailableError();
  return normalized;
}

function asGraceDays(value: unknown): QuoteRetentionGraceDays {
  const normalized = Number(value);
  if (!isQuoteRetentionGraceDays(normalized)) throw new TursoUnavailableError();
  return normalized;
}

function asPositiveInteger(value: unknown): number {
  const normalized = Number(value);
  if (!Number.isSafeInteger(normalized) || normalized < 1) throw new TursoUnavailableError();
  return normalized;
}

function asCandidateState(value: unknown): "active" | "pending_purge" {
  if (value === "active" || value === "pending_purge") return value;
  throw new TursoUnavailableError();
}

function timestamp(value: string): number {
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) throw new QuoteRetentionValidationError("La fecha no es válida.");
  return parsed;
}

/** Adds calendar months in UTC, clamping an end-of-month date to the target month. */
export function addCalendarMonthsUtc(iso: string, months: number): string {
  if (!Number.isSafeInteger(months) || months < 0) {
    throw new QuoteRetentionValidationError("Los meses deben ser un entero no negativo.");
  }
  const source = new Date(timestamp(iso));
  const sourceMonth = source.getUTCMonth();
  const absoluteMonth = source.getUTCFullYear() * 12 + sourceMonth + months;
  const year = Math.floor(absoluteMonth / 12);
  const month = absoluteMonth % 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const day = Math.min(source.getUTCDate(), lastDay);
  return new Date(
    Date.UTC(
      year,
      month,
      day,
      source.getUTCHours(),
      source.getUTCMinutes(),
      source.getUTCSeconds(),
      source.getUTCMilliseconds(),
    ),
  ).toISOString();
}

export function retentionDueAt(
  closedAt: string,
  now: string,
  months: QuoteRetentionMonths,
): boolean {
  return months !== null && timestamp(retentionPurgeAt(closedAt, months)) <= timestamp(now);
}

/** The final deletion date is the closed_at timestamp plus the total period. */
export function retentionPurgeAt(
  closedAt: string,
  months: Exclude<QuoteRetentionMonths, null>,
): string {
  return addCalendarMonthsUtc(closedAt, months);
}

/**
 * The notice date is inside the total period. If grace is longer than the
 * period, notice is clamped to the close timestamp so the quote is never
 * advertised as having a negative retention window.
 */
export function retentionNoticeAt(
  closedAt: string,
  months: Exclude<QuoteRetentionMonths, null>,
  graceDays: QuoteRetentionGraceDays,
): string {
  if (!isQuoteRetentionGraceDays(graceDays)) {
    throw new QuoteRetentionValidationError("La gracia no es válida.");
  }
  const closedAtMs = timestamp(closedAt);
  const purgeAtMs = timestamp(retentionPurgeAt(closedAt, months));
  const noticeAtMs = Math.max(closedAtMs, purgeAtMs - graceDays * 24 * 60 * 60 * 1000);
  return new Date(noticeAtMs).toISOString();
}

export function retentionNoticeDueAt(
  closedAt: string,
  now: string,
  months: Exclude<QuoteRetentionMonths, null>,
  graceDays: QuoteRetentionGraceDays,
): boolean {
  return timestamp(retentionNoticeAt(closedAt, months, graceDays)) <= timestamp(now);
}

export function retentionGraceElapsedAt(purgeAt: string, now: string): boolean {
  return timestamp(purgeAt) <= timestamp(now);
}

function nextUtcDayStart(iso: string): string {
  const date = new Date(timestamp(iso));
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1),
  ).toISOString();
}

function utcDay(iso: string): string {
  return new Date(timestamp(iso)).toISOString().slice(0, 10);
}

function closedMonth(closedAt: string): string {
  const date = new Date(timestamp(closedAt));
  return `${date.getUTCFullYear().toString().padStart(4, "0")}-${(date.getUTCMonth() + 1)
    .toString()
    .padStart(2, "0")}`;
}

function candidate(row: SqlRow): RetentionCandidate {
  return {
    id: rowText(row, "id"),
    closed_at: rowText(row, "closed_at"),
    retention_state: asCandidateState(row.retention_state),
    revision: asPositiveInteger(row.revision),
  };
}

export class QuoteRetentionRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock,
  ) {}

  async get(requestId = "internal"): Promise<QuoteRetentionSettingsResponse> {
    const now = this.clock.nowIso();
    return this.toResponse(await this.readView(this.executor, now), requestId);
  }

  async put(
    retentionMonths: QuoteRetentionMonths,
    graceDays: QuoteRetentionGraceDays,
    expectedRevision: number,
    actor: string,
    requestId: string,
  ): Promise<QuoteRetentionSettingsResponse> {
    if (!isQuoteRetentionMonths(retentionMonths)) {
      throw new QuoteRetentionValidationError();
    }
    if (!isQuoteRetentionGraceDays(graceDays)) {
      throw new QuoteRetentionValidationError("La gracia no es válida.");
    }
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1) {
      throw new QuoteRetentionValidationError("La revisión no es válida.");
    }
    const normalizedActor = actor.trim();
    const normalizedRequestId = requestId.trim();
    if (!normalizedActor || !normalizedRequestId) throw new QuoteRetentionValidationError();
    const now = this.clock.nowIso();

    return inTransaction(this.executor, async (transaction) => {
      const current = await this.readSettings(transaction);
      if (current.revision !== expectedRevision) throw new RevisionConflictError();
      const result = await transaction.execute(
        `UPDATE quote_retention_settings
            SET retention_months = ?, grace_days = ?, revision = revision + 1,
                updated_at = ?, updated_by = ?
          WHERE id = 'default' AND revision = ?`,
        [retentionMonths, graceDays, now, normalizedActor, expectedRevision],
      );
      if (result.rowsAffected !== 1) throw new RevisionConflictError();
      await transaction.execute(
        `INSERT INTO audit_log
           (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id, meta)
         VALUES (?, ?, 'quote_retention_settings', 'default', 'update', ?, ?, ?)`,
        [
          this.clock.uuid(),
          normalizedActor,
          now,
          normalizedRequestId,
          JSON.stringify({ retention_months: retentionMonths, grace_days: graceDays }),
        ],
      );
      return this.toResponse(await this.readView(transaction, now), normalizedRequestId);
    });
  }

  async runDaily(
    actor: string = QUOTE_RETENTION_SYSTEM_ACTOR,
    requestId = `cron:${this.clock.uuid()}`,
  ): Promise<QuoteRetentionRunSummary> {
    const now = this.clock.nowIso();
    const today = utcDay(now);
    const normalizedActor = minimizedActor(actor) ?? QUOTE_RETENTION_SYSTEM_ACTOR;
    return inTransaction(this.executor, async (transaction) => {
      const settings = await this.readSettings(transaction);
      const guard = await transaction.execute(
        `UPDATE quote_retention_settings
            SET last_run_day = ?, last_run_at = ?
          WHERE id = 'default'
            AND (last_run_day IS NULL OR last_run_day <> ?)`,
        [today, now, today],
      );
      if (guard.rowsAffected !== 1) {
        return {
          skipped: true,
          marked_count: 0,
          purged_count: 0,
          next_execution_at: (await this.readView(transaction, now)).next_execution_at,
        };
      }

      const markedCount =
        settings.retention_months === null
          ? 0
          : await this.markEligible(
              transaction,
              settings.retention_months,
              settings.grace_days,
              now,
              normalizedActor,
              requestId,
            );
      const purgedCount =
        settings.retention_months === null
          ? 0
          : await this.purgeEligible(transaction, now, normalizedActor, requestId);
      return {
        skipped: false,
        marked_count: markedCount,
        purged_count: purgedCount,
        next_execution_at: nextUtcDayStart(now),
      };
    });
  }

  private async readSettings(executor: TursoExecutor): Promise<StoredQuoteRetentionSettings> {
    const result = await executor.execute(
      `SELECT retention_months, grace_days, revision, updated_at, updated_by, last_run_day, last_run_at
         FROM quote_retention_settings
        WHERE id = 'default'
        LIMIT 1`,
    );
    const row = result.rows[0];
    if (!row) throw new TursoUnavailableError();
    return {
      retention_months: asMonths(row.retention_months),
      grace_days: asGraceDays(row.grace_days),
      revision: asPositiveInteger(row.revision),
      updated_at: rowText(row, "updated_at"),
      updated_by: rowText(row, "updated_by"),
      last_run_day: rowNullableText(row, "last_run_day"),
      last_run_at: rowNullableText(row, "last_run_at"),
    };
  }

  private async readView(
    executor: TursoExecutor,
    now: string,
  ): Promise<
    StoredQuoteRetentionSettings & {
      readonly eligible_count: number;
      readonly pending_purge_count: number;
      readonly next_execution_at: string;
      readonly next_purge_at: string | null;
    }
  > {
    const settings = await this.readSettings(executor);
    const eligible = await executor.execute(
      `SELECT q.id, q.closed_at, q.retention_state, q.retention_purge_at
         FROM quotes q
        WHERE q.status = 'closed'
          AND q.closed_at IS NOT NULL
          AND q.retention_state IN ('active', 'pending_purge')
          AND NOT EXISTS (
            SELECT 1 FROM orders o WHERE o.source_quote_id = q.id
          )
        ORDER BY q.closed_at ASC, q.id ASC`,
    );
    const retentionMonths = settings.retention_months;
    const pendingPurgeCount = eligible.rows.reduce(
      (count, row) => (row.retention_state === "pending_purge" ? count + 1 : count),
      0,
    );
    const eligibleCount =
      retentionMonths === null
        ? 0
        : eligible.rows.reduce((count, row) => {
            const closedAt = rowNullableText(row, "closed_at");
            const state = row.retention_state;
            if (state === "pending_purge") return count + 1;
            if (
              closedAt &&
              retentionNoticeDueAt(closedAt, now, retentionMonths, settings.grace_days)
            ) {
              return count + 1;
            }
            return count;
          }, 0);
    const nextPurgeAt = eligible.rows.reduce<string | null>((next, row) => {
      if (row.retention_state !== "pending_purge") return next;
      const purgeAt = rowNullableText(row, "retention_purge_at");
      if (!purgeAt || !Number.isFinite(Date.parse(purgeAt))) return next;
      if (next === null || timestamp(purgeAt) < timestamp(next)) return purgeAt;
      return next;
    }, null);
    return {
      ...settings,
      eligible_count: eligibleCount,
      pending_purge_count: pendingPurgeCount,
      next_execution_at: settings.last_run_day === utcDay(now) ? nextUtcDayStart(now) : now,
      next_purge_at: nextPurgeAt,
    };
  }

  private toResponse(
    view: StoredQuoteRetentionSettings & {
      readonly eligible_count: number;
      readonly pending_purge_count: number;
      readonly next_execution_at: string;
      readonly next_purge_at: string | null;
    },
    requestId: string,
  ): QuoteRetentionSettingsResponse {
    return {
      retention_months: view.retention_months,
      grace_days: view.grace_days,
      retention_paused: view.retention_months === null,
      pending_purge_count: view.pending_purge_count,
      revision: view.revision,
      updated_at: view.updated_at,
      eligible_count: view.eligible_count,
      next_execution_at: view.next_execution_at,
      next_purge_at: view.next_purge_at,
      request_id: requestId,
    };
  }

  private async markEligible(
    transaction: TursoExecutor,
    retentionMonths: Exclude<QuoteRetentionMonths, null>,
    graceDays: QuoteRetentionGraceDays,
    now: string,
    actor: string,
    requestId: string,
  ): Promise<number> {
    const result = await transaction.execute(
      `SELECT q.id, q.closed_at, q.retention_state, q.revision
         FROM quotes q
        WHERE q.status = 'closed'
          AND q.closed_at IS NOT NULL
          AND q.retention_state = 'active'
          AND NOT EXISTS (
            SELECT 1 FROM orders o WHERE o.source_quote_id = q.id
          )
        ORDER BY q.closed_at ASC, q.id ASC`,
    );
    let markedCount = 0;
    for (const row of result.rows) {
      const item = candidate(row);
      if (!retentionNoticeDueAt(item.closed_at, now, retentionMonths, graceDays)) continue;
      const noticeAt = retentionNoticeAt(item.closed_at, retentionMonths, graceDays);
      const purgeAt = retentionPurgeAt(item.closed_at, retentionMonths);
      const update = await transaction.execute(
        `UPDATE quotes
            SET retention_state = 'pending_purge', retention_marked_at = ?, retention_purge_at = ?,
                revision = revision + 1, updated_by = ?, updated_at = ?
          WHERE id = ? AND status = 'closed' AND retention_state = 'active'
            AND revision = ? AND NOT EXISTS (
              SELECT 1 FROM orders o WHERE o.source_quote_id = quotes.id
            )`,
        [now, purgeAt, actor, now, item.id, item.revision],
      );
      if (update.rowsAffected !== 1) continue;
      await transaction.execute(
        `INSERT INTO audit_log
           (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id, meta)
         VALUES (?, ?, 'quotes', ?, 'retention_marked', ?, ?, ?)`,
        [
          this.clock.uuid(),
          actor,
          item.id,
          now,
          requestId,
          JSON.stringify({
            retention_months: retentionMonths,
            grace_days: graceDays,
            notice_at: noticeAt,
            purge_after: purgeAt,
          }),
        ],
      );
      markedCount += 1;
    }
    return markedCount;
  }

  private async purgeEligible(
    transaction: TursoExecutor,
    now: string,
    actor: string,
    requestId: string,
  ): Promise<number> {
    const result = await transaction.execute(
      `SELECT q.id, q.closed_at, q.retention_state, q.revision, q.retention_marked_at,
              q.retention_purge_at
         FROM quotes q
        WHERE q.status = 'closed'
          AND q.closed_at IS NOT NULL
          AND q.retention_state = 'pending_purge'
          AND q.retention_marked_at IS NOT NULL
          AND NOT EXISTS (
            SELECT 1 FROM orders o WHERE o.source_quote_id = q.id
          )
        ORDER BY q.retention_marked_at ASC, q.id ASC`,
    );
    let purgedCount = 0;
    for (const row of result.rows) {
      if (purgedCount >= QUOTE_RETENTION_BATCH_SIZE) break;
      const item = candidate(row);
      const markedAt = rowNullableText(row, "retention_marked_at");
      const purgeAt = rowNullableText(row, "retention_purge_at");
      if (!markedAt || !purgeAt || !retentionGraceElapsedAt(purgeAt, now)) continue;

      const quoteResult = await transaction.execute(
        `SELECT q.document_number, q.closed_at, q.total_minor, q.updated_by
           FROM quotes q
          WHERE q.id = ? AND q.status = 'closed' AND q.retention_state = 'pending_purge'
            AND q.closed_at IS NOT NULL
            AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.source_quote_id = q.id)
          LIMIT 1`,
        [item.id],
      );
      const quote = quoteResult.rows[0];
      if (!quote) continue;
      const documentNumber = rowText(quote, "document_number");
      const closedAt = rowText(quote, "closed_at");
      const totalMinor = Number(quote.total_minor);
      if (!Number.isSafeInteger(totalMinor) || totalMinor < 0) throw new TursoUnavailableError();
      const closedEvent = await transaction.execute(
        `SELECT actor FROM quote_events
          WHERE quote_id = ? AND event_type = 'closed'
          ORDER BY occurred_at DESC, id DESC LIMIT 1`,
        [item.id],
      );
      const closedBy = minimizedActor(
        closedEvent.rows[0]
          ? rowNullableText(closedEvent.rows[0]!, "actor")
          : rowNullableText(quote, "updated_by"),
      );
      const purgeAfter = purgeAt;
      const ledger = await transaction.execute(
        `INSERT INTO quote_retention_ledger
           (id, quote_id, document_number, closed_at, closed_by, total_minor, closed_month,
            marked_at, purge_after, purged_at, purge_actor)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          this.clock.uuid(),
          item.id,
          documentNumber,
          closedAt,
          closedBy,
          totalMinor,
          closedMonth(closedAt),
          markedAt,
          purgeAfter,
          now,
          actor,
        ],
      );
      if (ledger.rowsAffected !== 1) throw new TursoUnavailableError();

      await transaction.execute(
        `INSERT INTO quote_retention_monthly
           (closed_month, purged_count, total_minor, last_purged_at)
         VALUES (?, 1, ?, ?)
         ON CONFLICT(closed_month) DO UPDATE SET
           purged_count = purged_count + 1,
           total_minor = total_minor + excluded.total_minor,
           last_purged_at = excluded.last_purged_at`,
        [closedMonth(closedAt), totalMinor, now],
      );
      await transaction.execute(
        `UPDATE document_files
            SET status = 'pending_delete', deleted_at = COALESCE(deleted_at, ?), updated_at = ?
          WHERE document_type = 'quote' AND document_id = ? AND status = 'ready'`,
        [now, now, item.id],
      );
      await transaction.execute(
        `INSERT INTO audit_log
           (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id, meta)
         VALUES (?, ?, 'quotes', ?, 'retention_purged', ?, ?, ?)`,
        [
          this.clock.uuid(),
          actor,
          item.id,
          now,
          requestId,
          JSON.stringify({
            document_number: documentNumber,
            closed_at: closedAt,
            purge_after: purgeAfter,
          }),
        ],
      );
      // Keep the deletion invariant explicit so the cleanup remains correct
      // even if a legacy connection has foreign-key enforcement disabled.
      await transaction.execute("DELETE FROM quote_items WHERE quote_id = ?", [item.id]);
      await transaction.execute("DELETE FROM quote_events WHERE quote_id = ?", [item.id]);
      await transaction.execute("DELETE FROM public_quote_duplicate_guards WHERE quote_id = ?", [
        item.id,
      ]);
      const deleted = await transaction.execute(
        `DELETE FROM quotes
          WHERE id = ? AND status = 'closed' AND retention_state = 'pending_purge'`,
        [item.id],
      );
      if (deleted.rowsAffected !== 1) throw new TursoUnavailableError();
      purgedCount += 1;
    }
    return purgedCount;
  }
}
