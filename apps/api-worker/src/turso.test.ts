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

  it("aplica el default total de RET-A2 solo si la política aún no fue elegida", async () => {
    const migrations = loadMigrations();
    const beforeRetA2 = migrations.filter((migration) => migration.version <= "0042");
    const untouched = sqliteExecutor();
    await applyMigrations(untouched, beforeRetA2);
    await expect(
      untouched.execute(
        "SELECT retention_months, updated_by FROM quote_retention_settings WHERE id = 'default'",
      ),
    ).resolves.toMatchObject({ rows: [{ retention_months: 12, updated_by: "migration:0041" }] });
    await applyMigrations(untouched, migrations);
    await expect(
      untouched.execute(
        "SELECT retention_months, updated_by FROM quote_retention_settings WHERE id = 'default'",
      ),
    ).resolves.toMatchObject({ rows: [{ retention_months: 3, updated_by: "migration:0041" }] });
    await expect(
      untouched.execute(
        "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'idx_quotes_created_at'",
      ),
    ).resolves.toMatchObject({ rows: [{ name: "idx_quotes_created_at" }] });

    const chosen = sqliteExecutor();
    await applyMigrations(chosen, beforeRetA2);
    await chosen.execute(
      "UPDATE quote_retention_settings SET retention_months = 12, updated_by = 'owner' WHERE id = 'default'",
    );
    await applyMigrations(chosen, migrations);
    await expect(
      chosen.execute(
        "SELECT retention_months, updated_by FROM quote_retention_settings WHERE id = 'default'",
      ),
    ).resolves.toMatchObject({ rows: [{ retention_months: 12, updated_by: "owner" }] });
  });

  it("conserva operaciones históricas e integridad al flexibilizar la identidad comercial", async () => {
    const executor = sqliteExecutor();
    const migrations = loadMigrations();
    const beforeNullableIdentity = migrations.filter((migration) => migration.version < "0035");

    await applyMigrations(executor, beforeNullableIdentity);
    await executor.execute(
      `INSERT INTO quotes (
         id, document_number, status, customer_id, customer_name_snapshot,
         contact_phone_snapshot, contact_email_snapshot, currency, business_date,
         items_subtotal_minor, general_discount_minor, tax_enabled,
         tax_rate_basis_points, tax_minor, total_minor, revision, created_by,
         updated_by, created_at, updated_at
       ) VALUES (?, ?, 'open', NULL, ?, ?, NULL, 'USD', ?, ?, 0, 0, 0, 0, ?, 1, ?, ?, ?, ?)`,
      [
        "quote-historical",
        "COT-00001",
        "Cliente Histórico",
        "+584120000001",
        "2026-09-10",
        1000,
        1000,
        "owner",
        "owner",
        "2026-09-10T00:00:00.000Z",
        "2026-09-10T00:00:00.000Z",
      ],
    );
    await executor.execute(
      `INSERT INTO quote_items (
         id, quote_id, sort_order, product_id, product_variant_id,
         category_name_snapshot, product_name_snapshot, variant_name_snapshot,
         description_snapshot, quantity, listed_unit_price_minor,
         applied_unit_price_minor, quantity_discount_per_unit_minor,
         manual_line_discount_minor, gross_minor, quantity_discount_total_minor,
         manual_line_discount_total_minor, allocated_general_discount_minor,
         taxable_minor, tax_minor, line_total_minor, is_custom, created_at
       ) VALUES (?, ?, 0, NULL, NULL, ?, ?, NULL, NULL, 1, 1000, 1000, 0, 0,
         1000, 0, 0, 0, 1000, 0, 1000, 1, ?)`,
      [
        "quote-item-historical",
        "quote-historical",
        "Categoría",
        "Producto",
        "2026-09-10T00:00:00.000Z",
      ],
    );
    await executor.execute(
      `INSERT INTO quote_events (id, quote_id, event_type, actor, request_id, occurred_at)
       VALUES (?, ?, 'created', ?, ?, ?)`,
      [
        "quote-event-historical",
        "quote-historical",
        "owner",
        "migration-test",
        "2026-09-10T00:00:00.000Z",
      ],
    );
    await executor.execute(
      `INSERT INTO orders (
         id, document_number, source_quote_id, status, cut_requested, customer_id,
         customer_name_snapshot, contact_phone_snapshot, contact_email_snapshot,
         currency, business_date, items_subtotal_minor, general_discount_minor,
         tax_enabled, tax_rate_basis_points, tax_minor, total_minor, paid_minor,
         balance_minor, revision, created_by, updated_by, created_at, updated_at
       ) VALUES (?, ?, NULL, 'pending', 0, NULL, ?, ?, NULL, 'USD', ?, 1000, 0,
         0, 0, 0, 1000, 0, 1000, 1, ?, ?, ?, ?)`,
      [
        "order-historical",
        "PED-00001",
        "Cliente Histórico",
        "+584120000001",
        "2026-09-10",
        "owner",
        "owner",
        "2026-09-10T00:00:00.000Z",
        "2026-09-10T00:00:00.000Z",
      ],
    );
    await executor.execute(
      `INSERT INTO order_items (
         id, order_id, sort_order, product_id, product_variant_id,
         category_name_snapshot, product_name_snapshot, variant_name_snapshot,
         description_snapshot, quantity, listed_unit_price_minor,
         applied_unit_price_minor, quantity_discount_per_unit_minor,
         manual_line_discount_minor, gross_minor, quantity_discount_total_minor,
         manual_line_discount_total_minor, allocated_general_discount_minor,
         taxable_minor, tax_minor, line_total_minor, is_custom, created_at
       ) VALUES (?, ?, 0, NULL, NULL, ?, ?, NULL, NULL, 1, 1000, 1000, 0, 0,
         1000, 0, 0, 0, 1000, 0, 1000, 1, ?)`,
      [
        "order-item-historical",
        "order-historical",
        "Categoría",
        "Producto",
        "2026-09-10T00:00:00.000Z",
      ],
    );
    await executor.execute(
      `INSERT INTO order_events (id, order_id, event_type, actor, request_id, occurred_at)
       VALUES (?, ?, 'created', ?, ?, ?)`,
      [
        "order-event-historical",
        "order-historical",
        "owner",
        "migration-test",
        "2026-09-10T00:00:00.000Z",
      ],
    );
    await executor.execute(
      `INSERT INTO receipts (
         id, document_number, order_id, order_document_number, order_status,
         customer_id, customer_name_snapshot, contact_phone_snapshot,
         contact_email_snapshot, currency, business_date, items_subtotal_minor,
         general_discount_minor, tax_enabled, tax_rate_basis_points, tax_minor,
         total_minor, paid_minor, balance_minor, created_by, created_at
       ) VALUES (?, ?, ?, ?, 'pending', NULL, ?, ?, NULL, 'USD', ?, 1000, 0, 0,
         0, 0, 1000, 0, 1000, ?, ?)`,
      [
        "receipt-historical",
        "REC-00001",
        "order-historical",
        "PED-00001",
        "Cliente Histórico",
        "+584120000001",
        "2026-09-10",
        "owner",
        "2026-09-10T00:00:00.000Z",
      ],
    );
    await executor.execute(
      `INSERT INTO receipt_items (
         id, receipt_id, sort_order, category_name_snapshot, product_name_snapshot,
         variant_name_snapshot, description_snapshot, quantity, unit_price_minor,
         discount_minor, line_total_minor
       ) VALUES (?, ?, 0, ?, ?, NULL, NULL, 1, 1000, 0, 1000)`,
      ["receipt-item-historical", "receipt-historical", "Categoría", "Producto"],
    );

    const beforeCounts = await Promise.all(
      [
        "quotes",
        "quote_items",
        "quote_events",
        "orders",
        "order_items",
        "order_events",
        "receipts",
        "receipt_items",
      ].map(
        async (table) =>
          (await executor.execute(`SELECT COUNT(*) AS count FROM ${table}`)).rows[0]?.count,
      ),
    );

    await applyMigrations(executor, migrations);

    const afterCounts = await Promise.all(
      [
        "quotes",
        "quote_items",
        "quote_events",
        "orders",
        "order_items",
        "order_events",
        "receipts",
        "receipt_items",
      ].map(
        async (table) =>
          (await executor.execute(`SELECT COUNT(*) AS count FROM ${table}`)).rows[0]?.count,
      ),
    );
    expect(afterCounts).toEqual(beforeCounts);
    await expect(
      executor.execute("SELECT id, customer_name_snapshot, total_minor FROM quotes WHERE id = ?", [
        "quote-historical",
      ]),
    ).resolves.toMatchObject({
      rows: [
        { id: "quote-historical", customer_name_snapshot: "Cliente Histórico", total_minor: 1000 },
      ],
    });
    await expect(
      executor.execute(
        "SELECT name FROM sqlite_master WHERE type = 'index' AND name IN (?, ?, ?, ?, ?, ?)",
        [
          "idx_quotes_status_updated",
          "idx_quote_items_quote_order",
          "idx_quote_events_quote_time",
          "idx_orders_status_updated",
          "idx_order_items_order_order",
          "idx_receipts_order_created",
        ],
      ),
    ).resolves.toMatchObject({
      rows: expect.arrayContaining([
        { name: "idx_quotes_status_updated" },
        { name: "idx_orders_status_updated" },
        { name: "idx_receipts_order_created" },
      ]),
    });
    await expect(executor.execute("SELECT * FROM pragma_foreign_key_check")).resolves.toMatchObject(
      { rows: [] },
    );
    await expect(executor.execute("SELECT * FROM pragma_integrity_check")).resolves.toMatchObject({
      rows: [{ integrity_check: "ok" }],
    });
    await expect(
      executor.execute(
        "SELECT quote_id, document_number, change_type, actor, request_id, reason FROM quote_number_history",
      ),
    ).resolves.toMatchObject({
      rows: [
        {
          quote_id: "quote-historical",
          document_number: "COT-00001",
          change_type: "backfill",
          actor: "owner",
          request_id: "migration:0040",
          reason: "Backfill del historial existente",
        },
      ],
    });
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
