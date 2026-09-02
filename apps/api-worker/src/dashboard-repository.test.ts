import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { DashboardRepository } from "./dashboard-repository";
import { applyMigrations } from "./migrate";
import type { TursoExecutor } from "./turso";

class QueueExecutor implements TursoExecutor {
  readonly calls: Array<{ sql: string; args: readonly unknown[] }> = [];

  constructor(private readonly queue: readonly Record<string, unknown>[][]) {}

  async execute(sql: string, args: readonly unknown[] = []) {
    this.calls.push({ sql, args });
    const rows = this.queue[this.calls.length - 1] ?? [];
    return { rows, rowsAffected: rows.length };
  }
}

const clock = {
  nowIso: () => "2026-08-26T12:00:00.000Z",
  uuid: () => "unused",
};

function sqliteExecutor(): TursoExecutor {
  const db = new DatabaseSync(":memory:");
  const execute = async (sql: string, args: readonly unknown[] = []) => {
    const trimmed = sql.trimStart().toUpperCase();
    if (trimmed.startsWith("SELECT") || trimmed.startsWith("WITH")) {
      const rows = db.prepare(sql).all(...(args as SQLInputValue[])) as unknown as Record<
        string,
        unknown
      >[];
      return { rows, rowsAffected: rows.length };
    }
    const result = db.prepare(sql).run(...(args as SQLInputValue[]));
    return { rows: [], rowsAffected: Number(result.changes) };
  };
  const executor: TursoExecutor = {
    execute,
    async transaction<T>(callback: (transaction: TursoExecutor) => Promise<T>) {
      db.exec("BEGIN");
      try {
        const result = await callback(executor);
        db.exec("COMMIT");
        return result;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
  return executor;
}

function loadMigrations() {
  const directory = fileURLToPath(new URL("../turso/migrations", import.meta.url));
  return readdirSync(directory)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => ({
      version: name.slice(0, 4),
      sql: readFileSync(path.join(directory, name), "utf8"),
    }));
}

describe("DashboardRepository", () => {
  it("agrega métricas, días, pendientes, atención y actividad con fechas deterministas", async () => {
    const executor = new QueueExecutor([
      [{ sales_minor: 12300, receivable_minor: 4500, pending_orders: 2, ready_orders: 1 }],
      [
        { day: 1, sales_minor: 10000, order_count: 1 },
        { day: 26, sales_minor: 2300, order_count: 1 },
      ],
      [
        {
          document_number: "00001",
          customer_name: "Cliente",
          item_count: 2,
          total_minor: 12300,
          paid_minor: 7800,
          balance_minor: 4500,
          cut_requested: 1,
        },
      ],
      [{ count: 3 }],
      [{ count: 2 }],
      [{ count: 1 }],
      [{ count: 4 }],
      [
        {
          kind: "payment_recorded",
          document_number: "00001",
          amount_minor: 7800,
          occurred_at: "2026-08-26T11:00:00.000Z",
          event_id: "event-1",
        },
      ],
    ]);

    const result = await new DashboardRepository(executor, clock).get("2026-08");

    expect(result.period).toEqual({ key: "2026-08", label: "Agosto 2026", days: 31 });
    expect(result.metrics).toEqual({
      sales_minor: 12300,
      receivable_minor: 4500,
      pending_orders: 2,
      ready_orders: 1,
    });
    expect(result.daily_sales).toHaveLength(31);
    expect(result.daily_sales[0]).toEqual({ day: 1, sales_minor: 10000, order_count: 1 });
    expect(result.daily_sales[25]).toEqual({ day: 26, sales_minor: 2300, order_count: 1 });
    expect(result.pending_orders[0]).toMatchObject({
      document_number: "00001",
      item_count: 2,
      cut_requested: true,
      status: "pending",
    });
    expect(result.attention).toEqual([
      { key: "done-undelivered", count: 3, action: "Ver", target: "Pedidos" },
      { key: "outstanding-balances", count: 2, action: "Ver", target: "Clientes" },
      { key: "stale-quotes", count: 1, action: "Revisar", target: "Cotizaciones" },
      { key: "inactive-customers", count: 4, action: "Ver", target: "Clientes" },
    ]);
    expect(result.opportunities).toEqual([
      { key: "inactive-customers", count: 4, target: "Clientes" },
    ]);
    expect(result.activity[0]).toMatchObject({
      kind: "payment_recorded",
      document_number: "00001",
      amount_minor: 7800,
    });
    expect(executor.calls[0]?.args).toEqual(["2026-08-01", "2026-09-01"]);
  });

  it("rechaza meses inválidos antes de consultar la base", async () => {
    const executor = new QueueExecutor([]);
    await expect(new DashboardRepository(executor, clock).get("2026-13")).rejects.toThrow(/mes/i);
    expect(executor.calls).toHaveLength(0);
  });

  it("coincide con consultas de control independientes sobre Turso", async () => {
    const executor = sqliteExecutor();
    await applyMigrations(executor, loadMigrations());

    await executor.execute(
      `INSERT INTO customers (
         id, type, name, revision, created_at, updated_at
       ) VALUES
         ('customer-active', 'persona', 'Cliente activo', 1, '2026-01-01', '2026-08-25'),
         ('customer-debtor', 'persona', 'Cliente deudor', 1, '2026-01-01', '2026-08-25'),
         ('customer-inactive', 'persona', 'Cliente inactivo', 1, '2026-01-01', '2026-08-25')`,
    );
    await executor.execute(
      `INSERT INTO orders (
         id, document_number, source_quote_id, status, cut_requested, customer_id,
         customer_name_snapshot, contact_phone_snapshot, contact_email_snapshot,
         document_snapshot, address_snapshot, currency, business_date, expires_at,
         items_subtotal_minor, general_discount_minor, tax_enabled, tax_rate_basis_points,
         tax_minor, total_minor, paid_minor, balance_minor, payment_terms_snapshot,
         delivery_terms_snapshot, conditions_snapshot, notes, revision, created_by,
         updated_by, created_at, updated_at
       ) VALUES
         ('order-pending', '00001', NULL, 'pending', 0, 'customer-active',
          'Cliente activo', NULL, 'activo@example.test', NULL, NULL, 'USD', '2026-08-01', NULL,
          1000, 0, 0, 0, 0, 1000, 750, 250, NULL, NULL, NULL, NULL, 1,
          'seed', 'seed', '2026-08-01T10:00:00.000Z', '2026-08-25T10:00:00.000Z'),
         ('order-done', '00002', NULL, 'done', 0, 'customer-active',
          'Cliente activo', NULL, 'activo@example.test', NULL, NULL, 'USD', '2026-08-26', NULL,
          2000, 0, 0, 0, 0, 2000, 2000, 0, NULL, NULL, NULL, NULL, 1,
          'seed', 'seed', '2026-08-20T10:00:00.000Z', '2026-08-20T10:00:00.000Z'),
         ('order-prior', '00003', NULL, 'delivered', 0, 'customer-debtor',
          'Cliente deudor', NULL, 'deudor@example.test', NULL, NULL, 'USD', '2026-07-31', NULL,
          9000, 0, 0, 0, 0, 9000, 8300, 700, NULL, NULL, NULL, NULL, 1,
          'seed', 'seed', '2026-07-31T10:00:00.000Z', '2026-08-25T10:00:00.000Z')`,
    );
    await executor.execute(
      `INSERT INTO order_items (
         id, order_id, sort_order, product_id, product_variant_id,
         category_name_snapshot, product_name_snapshot, variant_name_snapshot,
         description_snapshot, quantity, listed_unit_price_minor, applied_unit_price_minor,
         quantity_discount_per_unit_minor, manual_line_discount_minor, gross_minor,
         quantity_discount_total_minor, manual_line_discount_total_minor,
         allocated_general_discount_minor, taxable_minor, tax_minor, line_total_minor,
         is_custom, created_at
       ) VALUES (
         'item-pending', 'order-pending', 0, NULL, NULL, 'Categoría', 'Producto', NULL,
         NULL, 1, 1000, 1000, 0, 0, 1000, 0, 0, 0, 1000, 0, 1000, 0,
         '2026-08-01T10:00:00.000Z'
       )`,
    );
    await executor.execute(
      `INSERT INTO quotes (
         id, document_number, status, customer_id, customer_name_snapshot,
         contact_phone_snapshot, contact_email_snapshot, currency, business_date,
         items_subtotal_minor, general_discount_minor, tax_enabled, tax_rate_basis_points,
         tax_minor, total_minor, revision, created_by, updated_by, created_at, updated_at
       ) VALUES (
         'quote-stale', '00001', 'open', 'customer-active', 'Cliente activo', NULL,
         'activo@example.test', 'USD', '2026-08-10', 500, 0, 0, 0, 0, 500, 1,
         'seed', 'seed', '2026-08-10T10:00:00.000Z', '2026-08-20T10:00:00.000Z'
       )`,
    );

    const result = await new DashboardRepository(executor, clock).get("2026-08");
    const [sales, receivable, pending, done] = await Promise.all([
      executor.execute(
        "SELECT COALESCE(SUM(total_minor), 0) AS value FROM orders WHERE business_date >= ? AND business_date < ?",
        ["2026-08-01", "2026-09-01"],
      ),
      executor.execute(
        "SELECT COALESCE(SUM(balance_minor), 0) AS value FROM orders WHERE balance_minor > 0",
      ),
      executor.execute("SELECT COUNT(*) AS value FROM orders WHERE status = 'pending'"),
      executor.execute("SELECT COUNT(*) AS value FROM orders WHERE status = 'done'"),
    ]);

    expect(result.metrics).toEqual({
      sales_minor: Number(sales.rows[0]?.value),
      receivable_minor: Number(receivable.rows[0]?.value),
      pending_orders: Number(pending.rows[0]?.value),
      ready_orders: Number(done.rows[0]?.value),
    });
    expect(result.metrics).toEqual({
      sales_minor: 3000,
      receivable_minor: 950,
      pending_orders: 1,
      ready_orders: 1,
    });
    expect(result.daily_sales.filter((entry) => entry.sales_minor > 0)).toEqual([
      { day: 1, sales_minor: 1000, order_count: 1 },
      { day: 26, sales_minor: 2000, order_count: 1 },
    ]);
    expect(result.pending_orders[0]).toMatchObject({
      document_number: "00001",
      item_count: 1,
      total_minor: 1000,
      paid_minor: 750,
      balance_minor: 250,
    });
    expect(result.attention).toEqual([
      { key: "done-undelivered", count: 1, action: "Ver", target: "Pedidos" },
      { key: "outstanding-balances", count: 2, action: "Ver", target: "Clientes" },
      { key: "stale-quotes", count: 1, action: "Revisar", target: "Cotizaciones" },
      { key: "inactive-customers", count: 1, action: "Ver", target: "Clientes" },
    ]);
  });
});
