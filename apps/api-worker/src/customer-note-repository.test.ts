import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { applyMigrations } from "./migrate";
import { CustomerNoteRepository } from "./customer-note-repository";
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

function loadMigrations() {
  const dir = fileURLToPath(new URL("../turso/migrations", import.meta.url));
  return readdirSync(dir)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => ({
      version: name.split("_")[0] ?? "",
      sql: readFileSync(path.join(dir, name), "utf8"),
    }));
}

describe("CustomerNoteRepository", () => {
  it("crea y edita notas importantes en orden cronologico", async () => {
    const executor = sqliteExecutor();
    await applyMigrations(executor, loadMigrations());
    await executor.execute(
      "INSERT INTO customers (id, type, name, revision, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?)",
      ["c-1", "persona", "Ana", "2026-01-01", "2026-01-01"],
    );
    let uuidCounter = 0;
    const repo = new CustomerNoteRepository(executor, {
      nowIso: () => "2026-01-02T00:00:00.000Z",
      uuid: () => `n-${++uuidCounter}`,
    });

    const created = await repo.create(
      "c-1",
      { text: "Llamar", is_important: true },
      "owner",
      "req-1",
    );
    expect(created.revision).toBe(1);
    const updated = await repo.update(
      "c-1",
      created.id,
      { text: "Llamar hoy", is_important: false },
      1,
      "owner",
      "req-2",
    );
    expect(updated.revision).toBe(2);
    expect((await repo.list("c-1"))[0]?.text).toBe("Llamar hoy");
  });
});
