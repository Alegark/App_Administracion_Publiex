import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { applyMigrations, type Migration } from "./migrate";
import { listMediaDeletionTargets, reconcileMediaDeletions } from "./media-cleanup";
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
  const dir = fileURLToPath(new URL("../turso/migrations", import.meta.url));
  return readdirSync(dir)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => ({
      version: name.split("_")[0] ?? "",
      sql: readFileSync(path.join(dir, name), "utf8"),
    }));
}

const clock = {
  nowIso: () => "2026-09-01T00:00:00.000Z",
  uuid: () => "cleanup-test-id",
};

async function seededExecutor() {
  const executor = sqliteExecutor();
  await applyMigrations(executor, loadMigrations());
  const rows = [
    [
      "pending-old",
      "products/pending-old/file.webp",
      "pending_delete",
      "2026-08-30T00:00:00.000Z",
      "2026-08-30T00:00:00.000Z",
    ],
    [
      "failed-new",
      "products/failed-new/file.webp",
      "delete_failed",
      "2026-09-02T00:00:00.000Z",
      "2026-09-02T00:00:00.000Z",
    ],
    ["ready", "products/ready/file.webp", "ready", null, "2026-08-31T00:00:00.000Z"],
  ] as const;
  for (const [id, key, status, deletedAt, updatedAt] of rows) {
    await executor.execute(
      `INSERT INTO media_objects (
         id, r2_key, bucket_scope, mime_type, size_bytes, width, height,
         checksum_sha256, original_filename, status, created_by, created_at,
         updated_at, deleted_at
       ) VALUES (?, ?, 'staging-private', 'image/webp', 1, 1, 1, ?, 'file.webp', ?, 'test', ?, ?, ?)`,
      [id, key, "a".repeat(64), status, "2026-08-31T00:00:00.000Z", updatedAt, deletedAt],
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

describe("media cleanup reconciliation", () => {
  it("lists only tombstones in stable order and respects the batch limit", async () => {
    const executor = await seededExecutor();

    await expect(listMediaDeletionTargets(executor, "staging-private", 1)).resolves.toEqual([
      { media_id: "pending-old", r2_key: "products/pending-old/file.webp" },
    ]);

    await expect(listMediaDeletionTargets(executor, "private", 25)).resolves.toEqual([]);
  });

  it("reconciles pending and failed tombstones without touching ready media", async () => {
    const executor = await seededExecutor();
    const deleted: string[] = [];

    await expect(
      reconcileMediaDeletions(storeThatFails(deleted), executor, clock, "staging-private", 25),
    ).resolves.toEqual({ scanned: 2, completed: 2, failed: 0, deferred: 0 });
    expect(deleted).toEqual(["products/pending-old/file.webp", "products/failed-new/file.webp"]);
    await expect(
      executor.execute("SELECT id, status FROM media_objects ORDER BY id ASC"),
    ).resolves.toMatchObject({
      rows: [
        { id: "failed-new", status: "pending_delete" },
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
      reconcileMediaDeletions(store, executor, clock, "staging-private", 1),
    ).resolves.toEqual({
      scanned: 1,
      completed: 0,
      failed: 1,
      deferred: 0,
    });
    await expect(
      executor.execute("SELECT status FROM media_objects WHERE id = ?", ["pending-old"]),
    ).resolves.toMatchObject({ rows: [{ status: "delete_failed" }] });

    await expect(
      reconcileMediaDeletions(store, executor, clock, "staging-private", 1),
    ).resolves.toEqual({
      scanned: 1,
      completed: 1,
      failed: 0,
      deferred: 0,
    });
    expect(deleted).toEqual(["products/pending-old/file.webp", "products/pending-old/file.webp"]);
  });

  it("does not claim cleanup when the R2 binding is unavailable", async () => {
    const executor = await seededExecutor();

    await expect(
      reconcileMediaDeletions(undefined, executor, clock, "staging-private", 25),
    ).resolves.toEqual({
      scanned: 0,
      completed: 0,
      failed: 0,
      deferred: 1,
    });
  });
});
