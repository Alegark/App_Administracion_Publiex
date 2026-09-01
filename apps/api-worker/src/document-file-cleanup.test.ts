import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { applyMigrations, type Migration } from "./migrate";
import {
  listDocumentFileDeletionTargets,
  reconcileDocumentFileDeletions,
} from "./document-file-cleanup";
import type { MediaObjectStore } from "./media-upload";
import type { TursoExecutor } from "./turso";

function sqliteExecutor(): TursoExecutor {
  const db = new DatabaseSync(":memory:");
  const execute = async (sql: string, args: readonly unknown[] = []) => {
    const trimmed = sql.trimStart().toUpperCase();
    if (trimmed.startsWith("SELECT")) {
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
      db.exec("BEGIN");
      try {
        const result = await callback(transactionExecutor);
        db.exec("COMMIT");
        return result;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

function loadMigrations(): Migration[] {
  const directory = fileURLToPath(new URL("../turso/migrations", import.meta.url));
  return readdirSync(directory)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => ({
      version: name.split("_")[0] ?? "",
      sql: readFileSync(path.join(directory, name), "utf8"),
    }));
}

const clock = {
  nowIso: () => "2026-09-01T00:00:00.000Z",
  uuid: () => "document-cleanup-test-id",
};

async function seededExecutor(): Promise<TursoExecutor> {
  const executor = sqliteExecutor();
  await applyMigrations(executor, loadMigrations());

  const rows = [
    [
      "pending-old",
      "documents/quote/quote-1/pending-old.pdf",
      "staging-private",
      "pending_delete",
      "2026-08-30T00:00:00.000Z",
      "2026-08-30T00:00:00.000Z",
    ],
    [
      "failed-new",
      "documents/receipt/receipt-1/failed-new.pdf",
      "staging-private",
      "delete_failed",
      "2026-08-31T00:00:00.000Z",
      "2026-09-02T00:00:00.000Z",
    ],
    [
      "foreign-scope",
      "documents/quote/quote-2/foreign-scope.pdf",
      "other-scope",
      "pending_delete",
      "2026-08-29T00:00:00.000Z",
      "2026-08-29T00:00:00.000Z",
    ],
    [
      "ready",
      "documents/quote/quote-1/ready.pdf",
      "staging-private",
      "ready",
      "2026-08-31T00:00:00.000Z",
      "2026-08-31T00:00:00.000Z",
    ],
  ] as const;

  for (const [id, key, scope, status, createdAt, updatedAt] of rows) {
    await executor.execute(
      `INSERT INTO document_files (
         id, document_type, document_id, r2_key, bucket_scope, mime_type,
         size_bytes, checksum_sha256, original_filename, status, created_by,
         created_at, updated_at, deleted_at
       ) VALUES (?, ?, ?, ?, ?, 'application/pdf', 8, ?, 'file.pdf', ?, 'test', ?, ?, ?)`,
      [
        id,
        id.startsWith("failed") ? "receipt" : "quote",
        id.startsWith("failed") ? "receipt-1" : "quote-1",
        key,
        scope,
        "a".repeat(64),
        status,
        createdAt,
        updatedAt,
        status === "ready" ? null : updatedAt,
      ],
    );
  }
  return executor;
}

function storeThatFails(keys: string[], failures = 0): MediaObjectStore {
  let remainingFailures = failures;
  return {
    async put() {
      throw new Error("not used");
    },
    async delete(key) {
      keys.push(key);
      if (remainingFailures > 0) {
        remainingFailures -= 1;
        throw new Error("R2 unavailable");
      }
    },
  };
}

describe("document file cleanup reconciliation", () => {
  it("lists only in-scope tombstones in stable order and respects the batch limit", async () => {
    const executor = await seededExecutor();

    await expect(listDocumentFileDeletionTargets(executor, "staging-private", 1)).resolves.toEqual([
      {
        file_id: "pending-old",
        r2_key: "documents/quote/quote-1/pending-old.pdf",
      },
    ]);

    await expect(listDocumentFileDeletionTargets(executor, "other-scope", 25)).resolves.toEqual([
      {
        file_id: "foreign-scope",
        r2_key: "documents/quote/quote-2/foreign-scope.pdf",
      },
    ]);
  });

  it("reconciles pending and failed tombstones without touching ready or foreign files", async () => {
    const executor = await seededExecutor();
    const deleted: string[] = [];

    await expect(
      reconcileDocumentFileDeletions(
        storeThatFails(deleted),
        executor,
        clock,
        "staging-private",
        25,
      ),
    ).resolves.toEqual({ scanned: 2, completed: 2, failed: 0, deferred: 0 });
    expect(deleted).toEqual([
      "documents/quote/quote-1/pending-old.pdf",
      "documents/receipt/receipt-1/failed-new.pdf",
    ]);
    await expect(
      executor.execute("SELECT id, status FROM document_files ORDER BY id ASC"),
    ).resolves.toMatchObject({
      rows: [
        { id: "failed-new", status: "pending_delete" },
        { id: "foreign-scope", status: "pending_delete" },
        { id: "pending-old", status: "pending_delete" },
        { id: "ready", status: "ready" },
      ],
    });
  });

  it("keeps a failed tombstone retryable and succeeds on the next invocation", async () => {
    const executor = await seededExecutor();
    const deleted: string[] = [];
    const store = storeThatFails(deleted, 1);

    await expect(
      reconcileDocumentFileDeletions(store, executor, clock, "staging-private", 1),
    ).resolves.toEqual({ scanned: 1, completed: 0, failed: 1, deferred: 0 });
    await expect(
      executor.execute("SELECT status FROM document_files WHERE id = ?", ["pending-old"]),
    ).resolves.toMatchObject({ rows: [{ status: "delete_failed" }] });

    await expect(
      reconcileDocumentFileDeletions(store, executor, clock, "staging-private", 1),
    ).resolves.toEqual({ scanned: 1, completed: 1, failed: 0, deferred: 0 });
    expect(deleted).toEqual([
      "documents/quote/quote-1/pending-old.pdf",
      "documents/quote/quote-1/pending-old.pdf",
    ]);
  });

  it("does not claim cleanup when the R2 binding is unavailable", async () => {
    const executor = await seededExecutor();

    await expect(
      reconcileDocumentFileDeletions(undefined, executor, clock, "staging-private", 25),
    ).resolves.toEqual({ scanned: 0, completed: 0, failed: 0, deferred: 1 });
  });

  it("rejects invalid scopes before issuing SQL", async () => {
    let calls = 0;
    const executor: TursoExecutor = {
      async execute() {
        calls += 1;
        throw new Error("SQL should not run");
      },
    };

    await expect(listDocumentFileDeletionTargets(executor, "\u0000bad")).rejects.toThrow(
      "Invalid document cleanup scope",
    );
    expect(calls).toBe(0);
  });
});
