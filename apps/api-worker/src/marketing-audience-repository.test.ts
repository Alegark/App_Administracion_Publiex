import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { applyMigrations } from "./migrate";
import { MarketingAudienceRepository } from "./marketing-audience-repository";
import type { TursoExecutor } from "./turso";

function sqliteExecutor(): TursoExecutor {
  const db = new DatabaseSync(":memory:");
  const execute = async (sql: string, args: readonly unknown[] = []) => {
    const normalized = sql.trimStart().toUpperCase();
    if (normalized.startsWith("SELECT") || normalized.startsWith("WITH")) {
      const rows = db.prepare(sql).all(...(args as SQLInputValue[])) as unknown as Record<
        string,
        unknown
      >[];
      return { rows, rowsAffected: rows.length };
    }
    const result = db.prepare(sql).run(...(args as SQLInputValue[]));
    return { rows: [], rowsAffected: Number(result.changes) };
  };
  const executor: TursoExecutor = { execute };
  return executor;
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

async function seed() {
  const executor = sqliteExecutor();
  await applyMigrations(executor, loadMigrations());
  const customers = [
    ["customer-recent", "Cliente Reciente", "recent@example.com"],
    ["customer-3m", "Cliente Trimestral", "three@example.com"],
    ["customer-6m", "Cliente Semestral", "six@example.com"],
    ["customer-never", "Cliente Nuevo", "never@example.com"],
    ["customer-invalid", "Cliente Inválido", "bad address"],
  ];
  for (const [id, name, email] of customers) {
    await executor.execute(
      `INSERT INTO customers (
         id, type, name, email, revision, deleted_at, created_at, updated_at
       ) VALUES (?, 'persona', ?, ?, 1, NULL, ?, ?)`,
      [id, name, email, "2026-01-01T00:00:00.000Z", "2026-01-01T00:00:00.000Z"],
    );
  }
  const orders = [
    ["order-recent", "00001", "customer-recent", "2026-08-01", 10000],
    ["order-three", "00002", "customer-3m", "2026-04-01", 25000],
    ["order-six", "00003", "customer-6m", "2025-12-01", 9000],
  ];
  for (const [id, documentNumber, customerId, businessDate, totalMinor] of orders) {
    await executor.execute(
      `INSERT INTO orders (
         id, document_number, status, cut_requested, customer_id,
         customer_name_snapshot, currency, business_date,
         items_subtotal_minor, general_discount_minor, tax_enabled,
         tax_rate_basis_points, tax_minor, total_minor, paid_minor, balance_minor,
         revision, created_by, updated_by, created_at, updated_at
       ) VALUES (?, ?, 'pending', 0, ?, 'Snapshot', 'USD', ?, ?, 0, 0, 0, 0, ?, 0, ?,
                 1, 'owner', 'owner', ?, ?)`,
      [
        id,
        documentNumber,
        customerId,
        businessDate,
        totalMinor,
        totalMinor,
        totalMinor,
        "2026-08-27T00:00:00.000Z",
        "2026-08-27T00:00:00.000Z",
      ],
    );
  }
  const clock = { nowIso: () => "2026-08-27T12:00:00.000Z", uuid: () => "unused" };
  return { executor, repository: new MarketingAudienceRepository(executor, clock) };
}

const baseQuery = {
  segment: "all" as const,
  inactive_days: null,
  min_spend_minor: 0,
  min_orders: 0,
  limit: 50,
  offset: 0,
};

describe("MarketingAudienceRepository", () => {
  it("agrega clientes con correo válido, orden estable y cero compras", async () => {
    const { repository } = await seed();
    const result = await repository.preview(baseQuery, "request-1");

    expect(result.as_of).toBe("2026-08-27");
    expect(result.total).toBe(4);
    expect(result.audience.map((customer) => customer.id)).toEqual([
      "customer-never",
      "customer-6m",
      "customer-3m",
      "customer-recent",
    ]);
    expect(result.audience[0]).toMatchObject({
      name: "Cliente Nuevo",
      last_purchase_date: null,
      total_spend_minor: 0,
      order_count: 0,
    });
  });

  it("combina inactividad, gasto y pedidos y mantiene la paginación", async () => {
    const { repository } = await seed();
    const filtered = await repository.preview(
      {
        ...baseQuery,
        segment: "inactive_3m",
        min_spend_minor: 20000,
        min_orders: 1,
      },
      "request-2",
    );
    expect(filtered.total).toBe(1);
    expect(filtered.audience[0]).toMatchObject({
      id: "customer-3m",
      total_spend_minor: 25000,
      order_count: 1,
    });

    const paged = await repository.preview({ ...baseQuery, limit: 2, offset: 1 }, "request-3");
    expect(paged.total).toBe(4);
    expect(paged.audience.map((customer) => customer.id)).toEqual(["customer-6m", "customer-3m"]);
  });

  it("resuelve meses calendario y días personalizados sin usar el reloj del navegador", async () => {
    const { repository } = await seed();
    const twelveMonths = await repository.preview(
      { ...baseQuery, segment: "inactive_12m" },
      "request-4",
    );
    expect(twelveMonths.audience.map((customer) => customer.id)).toEqual(["customer-never"]);

    const custom = await repository.preview(
      { ...baseQuery, segment: "inactive_custom", inactive_days: 30 },
      "request-5",
    );
    expect(custom.audience.map((customer) => customer.id)).toEqual([
      "customer-never",
      "customer-6m",
      "customer-3m",
    ]);
  });
});
