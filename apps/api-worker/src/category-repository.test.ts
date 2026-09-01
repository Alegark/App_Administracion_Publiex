import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { applyMigrations } from "./migrate";
import { CategoryRepository } from "./category-repository";
import type { TursoExecutor } from "./turso";

function sqliteExecutor(): TursoExecutor {
  const db = new DatabaseSync(":memory:");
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

describe("CategoryRepository", () => {
  it("crea categorias con slug derivado y las lista activas primero", async () => {
    const executor = sqliteExecutor();
    await applyMigrations(executor, loadMigrations());
    let uuidCounter = 0;
    const repository = new CategoryRepository(executor, {
      nowIso: () => "2026-08-20T00:00:00.000Z",
      uuid: () => `category-${++uuidCounter}`,
    });

    const created = await repository.create({ name: " Habladores y Acrílicos " }, "owner", "req-1");

    expect(created.slug).toBe("habladores-y-acrilicos");
    expect(created.is_active).toBe(true);
    expect(created.revision).toBe(1);
    await repository.update(created.id, { is_active: false }, 1, "owner", "req-2");

    const list = await repository.list();
    expect(list).toHaveLength(1);
    expect(list[0]?.is_active).toBe(false);
  });

  it("rechaza actualizar una categoria con revision obsoleta", async () => {
    const executor = sqliteExecutor();
    await applyMigrations(executor, loadMigrations());
    const repository = new CategoryRepository(executor, {
      nowIso: () => "2026-08-20T00:00:00.000Z",
      uuid: () => crypto.randomUUID(),
    });
    const created = await repository.create({ name: "Carteleras" }, "owner", "req-3");

    await expect(
      repository.update(created.id, { name: "Carteleras nuevas" }, 9, "owner", "req-4"),
    ).rejects.toThrow("modificado");
  });
});
