import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { applyMigrations } from "./migrate";
import { QuoteRepository } from "./quote-repository";
import {
  addCalendarMonthsUtc,
  QuoteRetentionRepository,
  retentionNoticeAt,
  retentionNoticeDueAt,
  retentionPurgeAt,
  retentionDueAt,
  retentionGraceElapsedAt,
} from "./quote-retention-repository";
import type { TursoExecutor } from "./turso";

function sqliteExecutor(): TursoExecutor {
  const db = new DatabaseSync(":memory:");
  let transactionTail = Promise.resolve();
  const execute = async (sql: string, args: readonly unknown[] = []) => {
    if (sql.trimStart().toUpperCase().startsWith("SELECT")) {
      const rows = db.prepare(sql).all(...(args as SQLInputValue[])) as unknown as Record<
        string,
        unknown
      >[];
      return { rows, rowsAffected: rows.length };
    }
    const result = db.prepare(sql).run(...(args as SQLInputValue[]));
    return { rows: [], rowsAffected: Number(result.changes) };
  };
  const transactionExecutor: TursoExecutor = {
    execute,
    async transaction<T>(callback: (executor: TursoExecutor) => Promise<T>) {
      return callback(transactionExecutor);
    },
  };
  return {
    execute,
    async transaction<T>(callback: (executor: TursoExecutor) => Promise<T>) {
      const previous = transactionTail;
      let release!: () => void;
      transactionTail = new Promise<void>((resolve) => {
        release = resolve;
      });
      await previous;
      try {
        db.exec("BEGIN");
        try {
          const result = await callback(transactionExecutor);
          db.exec("COMMIT");
          return result;
        } catch (error) {
          db.exec("ROLLBACK");
          throw error;
        }
      } finally {
        release();
      }
    },
  };
}

function loadMigrations() {
  const directory = fileURLToPath(new URL("../turso/migrations", import.meta.url));
  return readdirSync(directory)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => ({
      version: name.split("_")[0] ?? "",
      sql: readFileSync(path.join(directory, name), "utf8"),
    }));
}

async function setup() {
  const executor = sqliteExecutor();
  await applyMigrations(executor, loadMigrations());
  let now = "2026-09-14T12:00:00.000Z";
  let sequence = 0;
  const clock = {
    nowIso: () => now,
    uuid: () => `retention-${++sequence}`,
  };
  const repository = new QuoteRetentionRepository(executor, clock);
  return { executor, repository, clock, setNow: (value: string) => (now = value) };
}

async function insertQuote(
  executor: TursoExecutor,
  input: {
    id: string;
    documentNumber: string;
    status?: "open" | "closed" | "converted";
    closedAt?: string | null;
    retentionState?: "active" | "pending_purge";
    markedAt?: string | null;
    purgeAt?: string | null;
    totalMinor?: number;
  },
) {
  const status = input.status ?? "closed";
  const closedAt = status === "closed" ? (input.closedAt ?? "2025-01-01T12:00:00.000Z") : null;
  const convertedOrderId = status === "converted" ? `order-for-${input.id}` : null;
  await executor.execute(
    `INSERT INTO quotes (
       id, document_number, status, customer_id, customer_name_snapshot,
       contact_phone_snapshot, contact_email_snapshot, document_snapshot, address_snapshot,
       currency, business_date, expires_at, items_subtotal_minor, general_discount_minor,
       tax_enabled, tax_rate_basis_points, tax_minor, total_minor, payment_terms_snapshot,
       delivery_terms_snapshot, conditions_snapshot, notes, converted_order_id, closed_at,
       close_reason, revision, created_by, updated_by, created_at, updated_at, source,
       retention_state, retention_marked_at, retention_purge_at
     ) VALUES (?, ?, ?, NULL, NULL, NULL, NULL, NULL, NULL, 'USD', ?, NULL, 100, 0,
       0, 0, 0, ?, NULL, NULL, NULL, NULL, ?, ?, NULL, 1, 'owner', 'owner', ?, ?, 'admin', ?, ?, ?)`,
    [
      input.id,
      input.documentNumber,
      status,
      closedAt?.slice(0, 10) ?? "2026-09-14",
      input.totalMinor ?? 100,
      convertedOrderId,
      closedAt,
      closedAt ?? "2026-09-14T12:00:00.000Z",
      closedAt ?? "2026-09-14T12:00:00.000Z",
      input.retentionState ?? "active",
      input.markedAt ?? null,
      input.purgeAt ?? null,
    ],
  );
  await executor.execute(
    `INSERT INTO quote_items (
       id, quote_id, sort_order, product_id, product_variant_id, category_name_snapshot,
       product_name_snapshot, variant_name_snapshot, description_snapshot, quantity,
       listed_unit_price_minor, applied_unit_price_minor, quantity_discount_per_unit_minor,
       manual_line_discount_minor, gross_minor, quantity_discount_total_minor,
       manual_line_discount_total_minor, allocated_general_discount_minor, taxable_minor,
       tax_minor, line_total_minor, is_custom, created_at
     ) VALUES (?, ?, 0, NULL, NULL, 'Categoría', 'Producto', NULL, NULL, 1,
       100, 100, 0, 0, 100, 0, 0, 0, 100, 0, 100, 0, ?)`,
    [`item-${input.id}`, input.id, closedAt ?? "2026-09-14T12:00:00.000Z"],
  );
  if (closedAt) {
    await executor.execute(
      `INSERT INTO quote_events (id, quote_id, event_type, actor, request_id, occurred_at, meta)
       VALUES (?, ?, 'closed', 'closer-subject', ?, ?, NULL)`,
      [`event-${input.id}`, input.id, `close-${input.id}`, closedAt],
    );
  }
  await executor.execute(
    `INSERT INTO quote_number_history
       (id, quote_id, document_number, assigned_at, actor, request_id, reason, change_type)
     VALUES (?, ?, ?, ?, 'owner', ?, 'fixture', 'issued')`,
    [
      `history-${input.id}`,
      input.id,
      input.documentNumber,
      closedAt ?? "2026-09-14T12:00:00.000Z",
      `issue-${input.id}`,
    ],
  );
}

async function insertGuard(executor: TursoExecutor, quoteId: string) {
  await executor.execute(
    `INSERT INTO public_quote_duplicate_guards
       (visitor_hash, fingerprint_hash, quote_id, result_json, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      "a".repeat(64),
      "b".repeat(64),
      quoteId,
      JSON.stringify({ reference: "00001" }),
      "2025-01-01T12:00:00.000Z",
      "2025-02-01T12:00:00.000Z",
    ],
  );
}

async function insertDocumentFile(executor: TursoExecutor, quoteId: string) {
  await executor.execute(
    `INSERT INTO document_files
       (id, document_type, document_id, r2_key, bucket_scope, mime_type, size_bytes,
        checksum_sha256, original_filename, status, created_by, created_at, updated_at, deleted_at)
     VALUES (?, 'quote', ?, ?, 'staging-private', 'application/pdf', 10, ?, ?, 'ready',
       'owner', ?, ?, NULL)`,
    [
      `file-${quoteId}`,
      quoteId,
      `documents/quotes/${quoteId}.pdf`,
      "c".repeat(64),
      `${quoteId}.pdf`,
      "2025-01-01T12:00:00.000Z",
      "2025-01-01T12:00:00.000Z",
    ],
  );
}

async function linkOrder(executor: TursoExecutor, quoteId: string) {
  await executor.execute(
    `INSERT INTO orders (
       id, document_number, source_quote_id, status, cut_requested, customer_id,
       customer_name_snapshot, contact_phone_snapshot, contact_email_snapshot,
       document_snapshot, address_snapshot, currency, business_date, expires_at,
       items_subtotal_minor, general_discount_minor, tax_enabled, tax_rate_basis_points,
       tax_minor, total_minor, paid_minor, balance_minor, payment_terms_snapshot, delivery_terms_snapshot,
       conditions_snapshot, notes, revision, created_by, updated_by, created_at, updated_at
     ) VALUES (?, ?, ?, 'pending', 0, NULL, NULL, NULL, NULL, NULL, NULL, 'USD', ?, NULL,
       100, 0, 0, 0, 0, 100, 0, 100, NULL, NULL, NULL, NULL, 1, 'owner', 'owner', ?, ?)`,
    [
      `order-${quoteId}`,
      `ORD-${quoteId}`,
      quoteId,
      "2026-09-14",
      "2026-09-14T12:00:00.000Z",
      "2026-09-14T12:00:00.000Z",
    ],
  );
}

describe("QuoteRetentionRepository", () => {
  it("calculates the total calendar period and the notice inside it", () => {
    expect(addCalendarMonthsUtc("2024-01-31T12:34:56.000Z", 1)).toBe("2024-02-29T12:34:56.000Z");
    expect(addCalendarMonthsUtc("2025-01-31T12:34:56.000Z", 1)).toBe("2025-02-28T12:34:56.000Z");
    expect(retentionPurgeAt("2025-01-31T12:00:00.000Z", 1)).toBe("2025-02-28T12:00:00.000Z");
    expect(retentionDueAt("2025-01-31T12:00:00.000Z", "2025-02-28T11:59:59.999Z", 1)).toBe(false);
    expect(retentionDueAt("2025-01-31T12:00:00.000Z", "2025-02-28T12:00:00.000Z", 1)).toBe(true);
    expect(retentionNoticeAt("2025-01-31T12:00:00.000Z", 1, 7)).toBe("2025-02-21T12:00:00.000Z");
    expect(retentionNoticeAt("2025-01-31T12:00:00.000Z", 1, 60)).toBe("2025-01-31T12:00:00.000Z");
    expect(retentionNoticeDueAt("2025-01-31T12:00:00.000Z", "2025-02-21T11:59:59.999Z", 1, 7)).toBe(
      false,
    );
    expect(retentionNoticeDueAt("2025-01-31T12:00:00.000Z", "2025-02-21T12:00:00.000Z", 1, 7)).toBe(
      true,
    );
    expect(retentionGraceElapsedAt("2025-01-08T00:00:00.000Z", "2025-01-07T23:59:59.999Z")).toBe(
      false,
    );
    expect(retentionGraceElapsedAt("2025-01-08T00:00:00.000Z", "2025-01-08T00:00:00.000Z")).toBe(
      true,
    );
  });

  it("shows the default, owner-editable policy and eligible count", async () => {
    const { repository, executor, setNow } = await setup();
    await insertQuote(executor, {
      id: "eligible",
      documentNumber: "00001",
      closedAt: "2025-01-31T12:00:00.000Z",
    });
    setNow("2026-09-14T12:00:00.000Z");
    await expect(repository.get()).resolves.toMatchObject({
      retention_months: 3,
      grace_days: 30,
      retention_paused: false,
      pending_purge_count: 0,
      eligible_count: 1,
      revision: 1,
      next_execution_at: "2026-09-14T12:00:00.000Z",
      next_purge_at: null,
    });
    const changed = await repository.put(3, 15, 1, "owner", "settings-1");
    expect(changed).toMatchObject({ retention_months: 3, grace_days: 15, revision: 2 });
    await expect(
      repository.put(2 as unknown as null | 1 | 3 | 6 | 12 | 24, 15, 2, "owner", "settings-2"),
    ).rejects.toThrow();
  });

  it("marks due closed quotes once per UTC day and never marks open/converted/order-linked rows", async () => {
    const { repository, executor, setNow } = await setup();
    await repository.put(1, 30, 1, "owner", "settings-1");
    await insertQuote(executor, {
      id: "due",
      documentNumber: "00001",
      closedAt: "2026-08-31T00:00:00.000Z",
    });
    await insertQuote(executor, { id: "open", documentNumber: "00002", status: "open" });
    await insertQuote(executor, { id: "converted", documentNumber: "00003", status: "converted" });
    await insertQuote(executor, {
      id: "linked",
      documentNumber: "00004",
      closedAt: "2026-08-31T00:00:00.000Z",
    });
    await linkOrder(executor, "linked");

    setNow("2026-09-14T12:00:00.000Z");
    await expect(repository.runDaily()).resolves.toMatchObject({
      skipped: false,
      marked_count: 1,
      purged_count: 0,
    });
    await expect(
      executor.execute(
        "SELECT json_extract(meta, '$.notice_at') AS notice_at FROM audit_log WHERE action = 'retention_marked'",
      ),
    ).resolves.toMatchObject({ rows: [{ notice_at: "2026-08-31T00:00:00.000Z" }] });
    await expect(repository.runDaily()).resolves.toMatchObject({
      skipped: true,
      marked_count: 0,
      purged_count: 0,
    });
    const states = await executor.execute("SELECT id, retention_state FROM quotes ORDER BY id");
    expect(states.rows).toEqual([
      { id: "converted", retention_state: "active" },
      { id: "due", retention_state: "pending_purge" },
      { id: "linked", retention_state: "active" },
      { id: "open", retention_state: "active" },
    ]);
    expect(
      (await executor.execute("SELECT retention_purge_at FROM quotes WHERE id = 'due'")).rows[0],
    ).toEqual({ retention_purge_at: "2026-09-30T00:00:00.000Z" });
  });

  it("fixes the effective purge date at marking and preserves it after a grace change", async () => {
    const { repository, executor, setNow } = await setup();
    await repository.put(1, 15, 1, "owner", "settings-1");
    await insertQuote(executor, {
      id: "grace-change",
      documentNumber: "00001",
      closedAt: "2026-08-31T00:00:00.000Z",
    });
    setNow("2026-09-14T12:00:00.000Z");
    await expect(repository.runDaily()).resolves.toMatchObject({ marked_count: 0 });
    setNow("2026-09-15T12:00:00.000Z");
    await expect(repository.runDaily()).resolves.toMatchObject({ marked_count: 1 });
    expect(
      (await executor.execute("SELECT retention_purge_at FROM quotes WHERE id = 'grace-change'"))
        .rows[0],
    ).toEqual({ retention_purge_at: "2026-09-30T00:00:00.000Z" });
    const changed = await repository.put(1, 60, 2, "owner", "settings-2");
    expect(changed).toMatchObject({
      grace_days: 60,
      retention_paused: false,
      pending_purge_count: 1,
      revision: 3,
      next_purge_at: "2026-09-30T00:00:00.000Z",
    });
    setNow("2026-09-16T12:00:00.000Z");
    await expect(repository.runDaily()).resolves.toMatchObject({
      marked_count: 0,
      purged_count: 0,
    });
    expect(
      (await executor.execute("SELECT retention_purge_at FROM quotes WHERE id = 'grace-change'"))
        .rows[0],
    ).toEqual({ retention_purge_at: "2026-09-30T00:00:00.000Z" });
  });

  it("reopens a marked quote safely before the next purge window", async () => {
    const { repository, executor, setNow } = await setup();
    await repository.put(1, 30, 1, "owner", "settings-1");
    await insertQuote(executor, {
      id: "reopened",
      documentNumber: "00001",
      closedAt: "2026-08-31T00:00:00.000Z",
    });
    setNow("2026-09-15T12:00:00.000Z");
    await repository.runDaily();
    await new QuoteRepository(executor, {
      nowIso: () => "2026-09-14T12:00:00.000Z",
      uuid: () => "reopen-event-id",
    }).reopen("reopened", 2, "owner", "reopen-request");
    setNow("2026-09-22T12:00:00.000Z");
    const result = await repository.runDaily();
    expect(result.purged_count).toBe(0);
    expect(
      (await executor.execute("SELECT id, retention_purge_at FROM quotes WHERE id = 'reopened'"))
        .rows,
    ).toHaveLength(1);
    expect(
      (await executor.execute("SELECT retention_purge_at FROM quotes WHERE id = 'reopened'"))
        .rows[0],
    ).toEqual({ retention_purge_at: null });
  });

  it("purges after grace in a deterministic batch, preserves history and aggregates monthly totals", async () => {
    const { repository, executor, setNow } = await setup();
    await repository.put(1, 30, 1, "owner", "settings-1");
    for (let index = 0; index < 55; index += 1) {
      await insertQuote(executor, {
        id: `quote-${index.toString().padStart(2, "0")}`,
        documentNumber: `Q${index.toString().padStart(2, "0")}`,
        closedAt: "2025-01-01T00:00:00.000Z",
        retentionState: "pending_purge",
        markedAt: "2026-09-01T12:00:00.000Z",
        purgeAt: "2026-09-08T12:00:00.000Z",
        totalMinor: index + 1,
      });
    }
    setNow("2026-09-08T12:00:00.000Z");
    const result = await repository.runDaily();
    expect(result).toMatchObject({ skipped: false, marked_count: 0, purged_count: 50 });
    expect((await executor.execute("SELECT COUNT(*) AS count FROM quotes")).rows[0]?.count).toBe(5);
    expect(
      (await executor.execute("SELECT COUNT(*) AS count FROM quote_retention_ledger")).rows[0]
        ?.count,
    ).toBe(50);
    expect(
      (
        await executor.execute(
          "SELECT purged_count, total_minor FROM quote_retention_monthly WHERE closed_month = '2025-01'",
        )
      ).rows,
    ).toEqual([{ purged_count: 50, total_minor: 1275 }]);
    expect(
      (
        await executor.execute(
          "SELECT document_number FROM quote_number_history WHERE document_number = 'Q00'",
        )
      ).rows,
    ).toEqual([{ document_number: "Q00" }]);
  });

  it("cascades quote items/events/duplicate guards and leaves document tombstones for R2 cleanup", async () => {
    const { repository, executor, setNow } = await setup();
    await repository.put(1, 30, 1, "owner", "settings-1");
    await insertQuote(executor, {
      id: "purge-me",
      documentNumber: "00001",
      closedAt: "2025-01-01T00:00:00.000Z",
      retentionState: "pending_purge",
      markedAt: "2026-09-01T12:00:00.000Z",
      purgeAt: "2026-09-08T12:00:00.000Z",
    });
    await insertGuard(executor, "purge-me");
    await insertDocumentFile(executor, "purge-me");
    await executor.execute(
      "UPDATE quote_events SET actor = 'owner@example.com' WHERE quote_id = 'purge-me'",
    );
    setNow("2026-09-08T12:00:00.000Z");
    await repository.runDaily();
    expect(
      (
        await executor.execute(
          "SELECT COUNT(*) AS count FROM quote_items WHERE quote_id = 'purge-me'",
        )
      ).rows[0]?.count,
    ).toBe(0);
    expect(
      (
        await executor.execute(
          "SELECT COUNT(*) AS count FROM quote_events WHERE quote_id = 'purge-me'",
        )
      ).rows[0]?.count,
    ).toBe(0);
    expect(
      (
        await executor.execute(
          "SELECT COUNT(*) AS count FROM public_quote_duplicate_guards WHERE quote_id = 'purge-me'",
        )
      ).rows[0]?.count,
    ).toBe(0);
    expect(
      (
        await executor.execute(
          "SELECT status, deleted_at FROM document_files WHERE document_id = 'purge-me'",
        )
      ).rows[0],
    ).toMatchObject({ status: "pending_delete" });
    expect(
      (
        await executor.execute(
          "SELECT closed_by FROM quote_retention_ledger WHERE quote_id = 'purge-me'",
        )
      ).rows[0],
    ).toEqual({ closed_by: null });
  });

  it("suspends marks and purges when policy is Never", async () => {
    const { repository, executor, setNow } = await setup();
    await repository.put(null, 30, 1, "owner", "settings-1");
    await insertQuote(executor, {
      id: "never",
      documentNumber: "00001",
      closedAt: "2025-01-01T00:00:00.000Z",
    });
    await insertQuote(executor, {
      id: "pending-never",
      documentNumber: "00002",
      closedAt: "2025-01-01T00:00:00.000Z",
      retentionState: "pending_purge",
      markedAt: "2025-01-01T00:00:00.000Z",
      purgeAt: "2026-09-01T00:00:00.000Z",
    });
    setNow("2026-09-14T12:00:00.000Z");
    const result = await repository.runDaily();
    expect(result).toMatchObject({ marked_count: 0, purged_count: 0 });
    expect(
      (
        await executor.execute(
          "SELECT id, retention_state, retention_purge_at FROM quotes ORDER BY id",
        )
      ).rows,
    ).toEqual([
      { id: "never", retention_state: "active", retention_purge_at: null },
      {
        id: "pending-never",
        retention_state: "pending_purge",
        retention_purge_at: "2026-09-01T00:00:00.000Z",
      },
    ]);
    await expect(repository.get()).resolves.toMatchObject({
      retention_paused: true,
      eligible_count: 0,
      pending_purge_count: 1,
      next_purge_at: "2026-09-01T00:00:00.000Z",
    });
  });

  it("preserves a pending date while Never is active and resumes it after reactivation", async () => {
    const { repository, executor, setNow } = await setup();
    await repository.put(1, 30, 1, "owner", "settings-1");
    await insertQuote(executor, {
      id: "pending-before-never",
      documentNumber: "00001",
      closedAt: "2026-08-01T00:00:00.000Z",
      retentionState: "pending_purge",
      markedAt: "2026-08-15T00:00:00.000Z",
      purgeAt: "2026-09-20T00:00:00.000Z",
    });
    await repository.put(null, 60, 2, "owner", "settings-2");
    await expect(repository.get()).resolves.toMatchObject({
      retention_paused: true,
      pending_purge_count: 1,
      next_purge_at: "2026-09-20T00:00:00.000Z",
    });
    setNow("2026-09-19T23:59:59.999Z");
    await expect(repository.runDaily()).resolves.toMatchObject({ purged_count: 0 });
    setNow("2026-09-20T00:00:00.000Z");
    await expect(repository.runDaily()).resolves.toMatchObject({ purged_count: 0 });
    expect(
      (await executor.execute("SELECT retention_state, retention_purge_at FROM quotes")).rows[0],
    ).toEqual({ retention_state: "pending_purge", retention_purge_at: "2026-09-20T00:00:00.000Z" });
    await repository.put(1, 60, 3, "owner", "settings-3");
    setNow("2026-09-21T00:00:00.000Z");
    await expect(repository.runDaily()).resolves.toMatchObject({ purged_count: 1 });
  });

  it("does not double count a rerun after the daily guard commits", async () => {
    const { repository, executor, setNow } = await setup();
    await repository.put(1, 30, 1, "owner", "settings-1");
    await insertQuote(executor, {
      id: "once",
      documentNumber: "00001",
      closedAt: "2025-01-01T00:00:00.000Z",
    });
    setNow("2026-09-14T12:00:00.000Z");
    const first = await repository.runDaily();
    const second = await repository.runDaily();
    expect(first.marked_count).toBe(1);
    expect(second.skipped).toBe(true);
    expect(
      (
        await executor.execute(
          "SELECT COUNT(*) AS count FROM audit_log WHERE action = 'retention_marked'",
        )
      ).rows[0]?.count,
    ).toBe(1);
  });

  it("serializes concurrent daily invocations through the UTC guard", async () => {
    const { repository, executor, setNow } = await setup();
    await repository.put(1, 30, 1, "owner", "settings-1");
    await insertQuote(executor, {
      id: "concurrent",
      documentNumber: "00001",
      closedAt: "2025-01-01T00:00:00.000Z",
    });
    setNow("2026-09-14T12:00:00.000Z");

    const results = await Promise.all([
      repository.runDaily("system:one", "cron:one"),
      repository.runDaily("system:two", "cron:two"),
    ]);

    expect(results.filter((result) => result.skipped)).toHaveLength(1);
    expect(results.filter((result) => result.marked_count === 1)).toHaveLength(1);
    expect(
      (
        await executor.execute(
          "SELECT COUNT(*) AS count FROM audit_log WHERE action = 'retention_marked'",
        )
      ).rows[0]?.count,
    ).toBe(1);
  });
});
