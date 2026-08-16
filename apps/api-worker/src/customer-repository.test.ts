import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { CustomerRepository } from "./customer-repository";
import { applyMigrations } from "./migrate";
import type { TursoExecutor } from "./turso";

function sqliteExecutor(): TursoExecutor {
  const db = new DatabaseSync(":memory:");

  return {
    async execute(sql, args = []) {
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

describe("CustomerRepository", () => {
  async function repository() {
    const executor = sqliteExecutor();
    await applyMigrations(executor, loadMigrations());
    return { executor, repository: new CustomerRepository(executor) };
  }

  it("crea y lista una persona con los campos normalizados", async () => {
    const { repository: repo } = await repository();

    const created = await repo.create(
      { type: "persona", name: "  Carlos Martínez  ", phone: "0414-301 22 10" },
      "owner",
      "req-1",
    );

    expect(created.type).toBe("persona");
    expect(created.name).toBe("Carlos Martínez");
    expect(created.phone).toBe("0414-301 22 10");
    expect(created.revision).toBe(1);

    const list = await repo.list();
    expect(list).toHaveLength(1);
    expect(list[0]?.id).toBe(created.id);
  });

  it("crea una empresa con razon social y recupera por id", async () => {
    const { repository: repo } = await repository();

    const created = await repo.create(
      { type: "empresa", legal_name: "Inversiones Valmore", document_type: "rif" },
      "owner",
      "req-2",
    );

    const got = await repo.get(created.id);
    expect(got?.type).toBe("empresa");
    expect(got?.legal_name).toBe("Inversiones Valmore");
    expect(got?.document_type).toBe("rif");
  });

  it("audita la creacion en la tabla audit_log", async () => {
    const { executor, repository: repo } = await repository();

    const created = await repo.create({ type: "persona", name: "Ana Torres" }, "owner", "req-3");
    const audit = await executor.execute(
      "SELECT * FROM audit_log WHERE entity_type = 'customers' AND entity_id = ?",
      [created.id],
    );

    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0]?.action).toBe("create");
  });
});
