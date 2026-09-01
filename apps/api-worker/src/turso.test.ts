import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import {
  applyMigrations,
  MigrationDriftError,
  planMigrations,
  splitMigrationStatements,
  type Migration,
} from "./migrate";
import {
  inTransaction,
  RevisionConflictError,
  SettingsRepository,
  TursoUnavailableError,
  type TursoExecutor,
} from "./turso";

function sqliteExecutor(): TursoExecutor {
  const db = new DatabaseSync(":memory:");
  const execute = async (sql: string, args: readonly unknown[] = []) => {
    const trimmed = sql.trimStart().toUpperCase();
    if (sql.trim().includes(";")) {
      throw new Error("executor solo acepta una sentencia");
    }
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

let idCounter = 0;
const clock = {
  nowIso: () => "2026-08-15T00:00:00.000Z",
  uuid: () => `uuid-${(idCounter += 1)}`,
};

describe("applyMigrations", () => {
  it("separa statements antes de usar el ejecutor de una sentencia", () => {
    expect(splitMigrationStatements("CREATE TABLE a (id TEXT); CREATE INDEX i ON a(id);")).toEqual([
      "CREATE TABLE a (id TEXT)",
      "CREATE INDEX i ON a(id)",
    ]);
  });

  it("rechaza drift antes de ejecutar migraciones pendientes", async () => {
    const executor = sqliteExecutor();
    const migrations = [
      { version: "0001", sql: "CREATE TABLE first (id TEXT);" },
      { version: "0002", sql: "CREATE TABLE second (id TEXT);" },
    ];
    await applyMigrations(executor, migrations.slice(0, 1));
    await executor.execute("UPDATE schema_migrations SET checksum = ? WHERE version = ?", [
      "tampered",
      "0001",
    ]);

    await expect(applyMigrations(executor, migrations)).rejects.toBeInstanceOf(MigrationDriftError);
    await expect(
      executor.execute("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'second'"),
    ).resolves.toMatchObject({ rows: [] });
  });

  it("genera un plan de solo lectura para una base nueva", async () => {
    const executor = sqliteExecutor();
    const plan = await planMigrations(executor, [
      { version: "0001", sql: "CREATE TABLE first (id TEXT);" },
    ]);
    expect(plan).toEqual({ applied: [], pending: ["0001"] });
    await expect(
      executor.execute(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'schema_migrations'",
      ),
    ).resolves.toMatchObject({ rows: [] });
  });

  it("planifica todas las migraciones locales sin escribir en una base nueva", async () => {
    const executor = sqliteExecutor();
    const migrations = loadMigrations();
    const plan = await planMigrations(executor, migrations);

    expect(plan.applied).toEqual([]);
    expect(plan.pending).toHaveLength(migrations.length);
    expect(plan.pending[0]).toBe("0001");
    expect(plan.pending.at(-1)).toBe(migrations.at(-1)?.version);
    await expect(
      executor.execute(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'schema_migrations'",
      ),
    ).resolves.toMatchObject({ rows: [] });
  });

  it("aplica las migraciones reales una sola vez y las omite al repetir", async () => {
    const executor = sqliteExecutor();
    const migrations = loadMigrations();
    expect(migrations.length).toBeGreaterThanOrEqual(5);

    const first = await applyMigrations(executor, migrations);
    expect(first.applied).toEqual(migrations.map((migration) => migration.version));
    expect(first.skipped).toEqual([]);

    const second = await applyMigrations(executor, migrations);
    expect(second.applied).toEqual([]);
    expect(second.skipped).toEqual(migrations.map((migration) => migration.version));
  });
});

describe("inTransaction", () => {
  it("rechaza ejecutores sin transaccion en vez de ejecutar parcialmente", async () => {
    const executor: TursoExecutor = {
      async execute() {
        return { rows: [], rowsAffected: 1 };
      },
    };

    await expect(inTransaction(executor, async () => "no")).rejects.toBeInstanceOf(
      TursoUnavailableError,
    );
  });
});

describe("SettingsRepository", () => {
  async function repository() {
    const executor = sqliteExecutor();
    await applyMigrations(executor, loadMigrations());
    return { executor, repository: new SettingsRepository(executor, clock) };
  }

  it("crea, lee y audita una configuracion", async () => {
    const { executor, repository: repo } = await repository();

    const written = await repo.put("tasa", "100.50", "owner", "req-1");
    expect(written).toEqual({ key: "tasa", value: "100.50", revision: 1 });

    const read = await repo.get("tasa");
    expect(read).toEqual({ key: "tasa", value: "100.50", revision: 1 });

    const audit = await executor.execute("SELECT * FROM audit_log");
    expect(audit.rows).toHaveLength(1);
  });

  it("incrementa la revision en una actualizacion", async () => {
    const { repository: repo } = await repository();

    await repo.put("clave", "v1", "owner", "req-1");
    const second = await repo.put("clave", "v2", "owner", "req-2");
    expect(second.revision).toBe(2);
  });

  it("rechaza una escritura cuando la revision cambio antes de guardar", async () => {
    const fakeExecutor: TursoExecutor = {
      async execute(sql) {
        const trimmed = sql.trimStart().toUpperCase();
        if (trimmed.startsWith("SELECT VALUE, REVISION FROM APP_SETTINGS")) {
          return { rows: [{ value: "v1", revision: 1 }], rowsAffected: 1 };
        }
        if (trimmed.startsWith("UPDATE APP_SETTINGS")) {
          return { rows: [], rowsAffected: 0 };
        }
        throw new Error(`SQL inesperado: ${sql}`);
      },
      async transaction<T>(callback: (executor: TursoExecutor) => Promise<T>) {
        return callback(fakeExecutor);
      },
    };
    const repo = new SettingsRepository(fakeExecutor, clock);

    await expect(repo.put("clave", "v2", "owner", "req-1")).rejects.toBeInstanceOf(
      RevisionConflictError,
    );
  });
});
