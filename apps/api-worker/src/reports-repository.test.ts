import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { ReportsRepository } from "./reports-repository";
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

describe("ReportsRepository", () => {
  it("agrega ventas, serie diaria y diferencia por comparación sin floats", async () => {
    const executor = new QueueExecutor([
      [
        {
          key: "2026-08-01",
          sold_minor: 9500,
          collected_minor: 6000,
          pending_minor: 3500,
          order_count: 3,
        },
      ],
      [{ total_sold_minor: 8000 }],
    ]);

    const result = await new ReportsRepository(executor).get({
      report: "sales",
      from: "2026-08-01",
      to: "2026-08-31",
      compare: ["2026-07"],
    });

    expect(result.report).toBe("sales");
    if (result.report !== "sales") throw new Error("Se esperaba informe de ventas");
    expect(result.kpis).toEqual({
      total_sold_minor: 9500,
      total_collected_minor: 6000,
      total_pending_minor: 3500,
      order_count: 3,
    });
    expect(result.series).toEqual([
      { key: "2026-08-01", label: "1 ago", value_minor: 9500, order_count: 3 },
    ]);
    expect(result.comparisons).toEqual([
      {
        key: "2026-07",
        label: "Julio 2026",
        total_sold_minor: 8000,
        difference_minor: 1500,
        difference_percent_basis_points: 1875,
      },
    ]);
    expect(executor.calls[0]?.args).toEqual(["2026-08-01", "2026-09-01"]);
    expect(executor.calls[1]?.args).toEqual(["2026-07-01", "2026-08-01"]);
  });

  it("mapea productos y respeta el limite de filas", async () => {
    const executor = new QueueExecutor([
      [
        {
          product_id: "product-1",
          product_name: "Hablador",
          category_name: "Habladores",
          unit_count: 4,
          revenue_minor: 6000,
          quantity_discount_uses: 2,
        },
      ],
    ]);

    const result = await new ReportsRepository(executor).get({
      report: "products",
      from: "2026-08-01",
      to: "2026-08-31",
      category_id: "cat-1",
    });

    expect(result.report).toBe("products");
    if (result.report !== "products") throw new Error("Se esperaba informe de productos");
    expect(result.filters).toEqual({ category_id: "cat-1" });
    expect(result.kpis).toEqual({ product_count: 1, unit_count: 4, revenue_minor: 6000 });
    expect(result.rows[0]).toEqual({
      product_id: "product-1",
      product_name: "Hablador",
      category_name: "Habladores",
      unit_count: 4,
      revenue_minor: 6000,
      quantity_discount_uses: 2,
    });
    expect(executor.calls[0]?.args).toEqual(["2026-08-01", "2026-09-01", "cat-1", "cat-1"]);
  });

  it("mapea clientes nuevos/inactivos y saldos", async () => {
    const executor = new QueueExecutor([
      [
        {
          customer_id: "customer-1",
          customer_name: "Cliente Uno",
          spent_minor: 12000,
          order_count: 2,
          unit_count: 5,
          balance_minor: 3000,
          last_order_date: "2026-08-20",
          is_new: 1,
        },
        {
          customer_id: "customer-2",
          customer_name: "Cliente Dos",
          spent_minor: 0,
          order_count: 0,
          unit_count: 0,
          balance_minor: 0,
          last_order_date: null,
          is_new: 1,
        },
      ],
    ]);

    const result = await new ReportsRepository(executor).get({
      report: "customers",
      from: "2026-08-01",
      to: "2026-08-31",
    });

    expect(result.kpis).toEqual({
      customer_count: 2,
      new_customer_count: 2,
      inactive_customer_count: 1,
      balance_minor: 3000,
    });
    expect(result.rows).toEqual([
      {
        customer_id: "customer-1",
        customer_name: "Cliente Uno",
        spent_minor: 12000,
        order_count: 2,
        unit_count: 5,
        balance_minor: 3000,
        last_order_date: "2026-08-20",
        is_new: true,
        is_inactive: false,
      },
      {
        customer_id: "customer-2",
        customer_name: "Cliente Dos",
        spent_minor: 0,
        order_count: 0,
        unit_count: 0,
        balance_minor: 0,
        last_order_date: null,
        is_new: true,
        is_inactive: true,
      },
    ]);
  });

  it("no duplica el total del pedido cuando un cliente tiene varias lineas", async () => {
    const executor = sqliteExecutor();
    await applyMigrations(executor, loadMigrationSql());
    await executor.execute(
      `INSERT INTO customers (id, type, name, created_at, updated_at)
       VALUES (?, 'persona', ?, ?, ?)`,
      ["customer-1", "Cliente Uno", "2026-08-01T00:00:00.000Z", "2026-08-01T00:00:00.000Z"],
    );
    await executor.execute(
      `INSERT INTO orders (
         id, document_number, status, cut_requested, customer_id, customer_name_snapshot,
         currency, business_date, items_subtotal_minor, general_discount_minor,
         tax_enabled, tax_rate_basis_points, tax_minor, total_minor, paid_minor,
         balance_minor, created_by, updated_by, created_at, updated_at
       ) VALUES (?, ?, 'pending', 0, ?, ?, 'USD', ?, 10000, 0, 0, 0, 0, 10000, 2000, 8000,
                 'test', 'test', ?, ?)`,
      [
        "order-1",
        "00001",
        "customer-1",
        "Cliente Uno",
        "2026-08-10",
        "2026-08-10T00:00:00.000Z",
        "2026-08-10T00:00:00.000Z",
      ],
    );
    for (const [id, sortOrder, quantity, lineTotal] of [
      ["item-1", 0, 1, 4000],
      ["item-2", 1, 2, 6000],
    ] as const) {
      await executor.execute(
        `INSERT INTO order_items (
           id, order_id, sort_order, category_name_snapshot, product_name_snapshot,
           quantity, listed_unit_price_minor, applied_unit_price_minor,
           quantity_discount_per_unit_minor, manual_line_discount_minor, gross_minor,
           quantity_discount_total_minor, manual_line_discount_total_minor,
           allocated_general_discount_minor, taxable_minor, tax_minor, line_total_minor,
           is_custom, created_at
         ) VALUES (?, ?, ?, 'Categoría', ?, ?, ?, ?, 0, 0, ?, 0, 0, 0, ?, 0, ?, 0, ?)`,
        [
          id,
          "order-1",
          sortOrder,
          id === "item-1" ? "Producto uno" : "Producto dos",
          quantity,
          lineTotal / quantity,
          lineTotal / quantity,
          lineTotal,
          lineTotal,
          lineTotal,
          "2026-08-10T00:00:00.000Z",
        ],
      );
    }

    const result = await new ReportsRepository(executor).get({
      report: "customers",
      from: "2026-08-01",
      to: "2026-08-31",
    });

    expect(result.report).toBe("customers");
    if (result.report !== "customers") throw new Error("Se esperaba informe de clientes");
    expect(result.rows[0]).toMatchObject({
      spent_minor: 10000,
      order_count: 1,
      unit_count: 3,
      balance_minor: 8000,
    });
  });

  it("separa pagos USD y VES por método", async () => {
    const executor = new QueueExecutor([
      [
        {
          method_code: "CASH_USD",
          method_label: "Efectivo USD",
          currency: "USD",
          amount_minor: 5000,
          payment_count: 2,
        },
        {
          method_code: "TRANSFER",
          method_label: "Transferencia bancaria",
          currency: "VES",
          amount_minor: 120000,
          payment_count: 1,
        },
      ],
    ]);

    const result = await new ReportsRepository(executor).get({
      report: "payments",
      from: "2026-08-01",
      to: "2026-08-31",
    });

    expect(result.kpis).toEqual({ payment_count: 3, usd_minor: 5000, ves_minor: 120000 });
    if (result.report !== "payments") throw new Error("Se esperaba informe de pagos");
    expect(result.rows).toHaveLength(2);
    expect(result.rows[1]?.currency).toBe("VES");
  });

  it("filtra pagos por los métodos seleccionados sin alterar snapshots", async () => {
    const executor = new QueueExecutor([
      [
        {
          method_code: "CASH_USD",
          method_label: "Efectivo USD",
          currency: "USD",
          amount_minor: 5000,
          payment_count: 2,
        },
      ],
    ]);

    const result = await new ReportsRepository(executor).get({
      report: "payments",
      from: "2026-08-01",
      to: "2026-08-31",
      payment_method_codes: ["CASH_USD", "TRANSFER"],
    });

    expect(result.filters).toEqual({
      category_id: null,
      payment_method_codes: ["CASH_USD", "TRANSFER"],
    });
    expect(executor.calls[0]?.args).toEqual([
      "2026-08-01T00:00:00.000Z",
      "2026-09-01T00:00:00.000Z",
      "CASH_USD",
      "TRANSFER",
    ]);
    expect(executor.calls[0]?.sql).toContain("p.payment_method_code IN (?, ?)");
  });

  it("rechaza rangos invalidos antes de consultar Turso", async () => {
    const executor = new QueueExecutor([]);
    await expect(
      new ReportsRepository(executor).get({
        report: "sales",
        from: "2026-08-31",
        to: "2026-08-01",
      }),
    ).rejects.toThrow(/periodo/i);
    expect(executor.calls).toHaveLength(0);
  });

  it.each(["sales", "products", "customers", "payments"] as const)(
    "ejecuta SQL valido para el informe %s sobre el esquema vigente",
    async (report) => {
      const executor = sqliteExecutor();
      await applyMigrations(executor, loadMigrationSql());

      const result = await new ReportsRepository(executor).get({
        report,
        from: "2026-08-01",
        to: "2026-08-31",
      });

      expect(result.report).toBe(report);
    },
  );
});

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
  const transactionExecutor: TursoExecutor = {
    execute,
    async transaction<T>(callback: (executor: TursoExecutor) => Promise<T>) {
      return callback(transactionExecutor);
    },
  };
  return { execute, transaction: transactionExecutor.transaction };
}

function loadMigrationSql() {
  const dir = fileURLToPath(new URL("../turso/migrations", import.meta.url));
  return readdirSync(dir)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => ({
      version: name.slice(0, 4),
      sql: readFileSync(path.join(dir, name), "utf8"),
    }));
}
