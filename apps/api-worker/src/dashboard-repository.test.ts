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

const wideClock = {
  nowIso: () => "2026-03-31T12:00:00.000Z",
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

  it("mantiene métricas, alertas y actividad con un fixture amplio y controles independientes", async () => {
    const executor = sqliteExecutor();
    await applyMigrations(executor, loadMigrations());
    await seedWideDashboardFixture(executor);

    const repository = new DashboardRepository(executor, wideClock);
    const result = await repository.get("2026-03");

    expect(result.period).toEqual({ key: "2026-03", label: "Marzo 2026", days: 31 });

    const metricsControl = await executor.execute(
      `SELECT COALESCE(SUM(CASE WHEN business_date >= ? AND business_date < ? THEN total_minor ELSE 0 END), 0) AS sales_minor,
              COALESCE(SUM(CASE WHEN balance_minor > 0 THEN balance_minor ELSE 0 END), 0) AS receivable_minor,
              COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pending_orders,
              COALESCE(SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END), 0) AS ready_orders
       FROM orders`,
      ["2026-03-01", "2026-04-01"],
    );
    const metrics = metricsControl.rows[0] ?? {};
    expect(result.metrics).toEqual({
      sales_minor: Number(metrics.sales_minor),
      receivable_minor: Number(metrics.receivable_minor),
      pending_orders: Number(metrics.pending_orders),
      ready_orders: Number(metrics.ready_orders),
    });
    expect(result.metrics).toEqual({
      sales_minor: 24500,
      receivable_minor: 16500,
      pending_orders: 3,
      ready_orders: 3,
    });

    const dailyControl = await executor.execute(
      `SELECT CAST(strftime('%d', business_date) AS INTEGER) AS day,
              COALESCE(SUM(total_minor), 0) AS sales_minor,
              COUNT(*) AS order_count
       FROM orders
       WHERE business_date >= ? AND business_date < ?
       GROUP BY day
       ORDER BY day ASC`,
      ["2026-03-01", "2026-04-01"],
    );
    expect(result.daily_sales).toHaveLength(31);
    expect(result.daily_sales.filter((entry) => entry.sales_minor > 0)).toEqual(
      dailyControl.rows.map((row) => ({
        day: Number(row.day),
        sales_minor: Number(row.sales_minor),
        order_count: Number(row.order_count),
      })),
    );
    expect(result.daily_sales[0]).toEqual({ day: 1, sales_minor: 11500, order_count: 2 });
    expect(result.daily_sales[14]).toEqual({ day: 15, sales_minor: 6000, order_count: 1 });
    expect(result.daily_sales[30]).toEqual({ day: 31, sales_minor: 7000, order_count: 1 });

    const pendingControl = await executor.execute(
      `SELECT o.document_number, COUNT(i.id) AS item_count
       FROM orders o
       LEFT JOIN order_items i ON i.order_id = o.id
       WHERE o.status = 'pending'
       GROUP BY o.id
       ORDER BY o.updated_at DESC, o.id ASC`,
    );
    expect(
      result.pending_orders.map((order) => ({
        document_number: order.document_number,
        item_count: order.item_count,
      })),
    ).toEqual(
      pendingControl.rows.map((row) => ({
        document_number: String(row.document_number),
        item_count: Number(row.item_count),
      })),
    );
    expect(result.pending_orders).toMatchObject([
      {
        document_number: "00001",
        customer_name: "Ana Torres",
        item_count: 2,
        total_minor: 10000,
        paid_minor: 2500,
        balance_minor: 7500,
        cut_requested: true,
        status: "pending",
      },
      {
        document_number: "00004",
        customer_name: "Brenda Ríos",
        item_count: 1,
        total_minor: 4000,
        paid_minor: 1000,
        balance_minor: 3000,
        cut_requested: false,
        status: "pending",
      },
      {
        document_number: "00007",
        customer_name: "Empresa Delta",
        item_count: 1,
        total_minor: 2000,
        paid_minor: 0,
        balance_minor: 2000,
        cut_requested: false,
        status: "pending",
      },
    ]);

    const [doneControl, balanceControl, quoteControl, inactiveControl] = await Promise.all([
      executor.execute(
        "SELECT COUNT(*) AS count FROM orders WHERE status = 'done' AND updated_at < ?",
        ["2026-03-28T00:00:00.000Z"],
      ),
      executor.execute(
        "SELECT COUNT(DISTINCT customer_id) AS count FROM orders WHERE customer_id IS NOT NULL AND balance_minor > 0",
      ),
      executor.execute(
        "SELECT COUNT(*) AS count FROM quotes WHERE status = 'open' AND updated_at < ?",
        ["2026-03-28T00:00:00.000Z"],
      ),
      executor.execute(
        `SELECT COUNT(*) AS count
         FROM customers c
         WHERE c.deleted_at IS NULL
           AND NOT EXISTS (
             SELECT 1 FROM orders o
             WHERE o.customer_id = c.id AND o.business_date >= ?
           )`,
        ["2025-10-01"],
      ),
    ]);
    const attentionCounts = [doneControl, balanceControl, quoteControl, inactiveControl].map(
      (control) => Number(control.rows[0]?.count),
    );
    expect(attentionCounts).toEqual([3, 3, 1, 2]);
    expect(result.attention).toEqual([
      { key: "done-undelivered", count: attentionCounts[0], action: "Ver", target: "Pedidos" },
      { key: "outstanding-balances", count: attentionCounts[1], action: "Ver", target: "Clientes" },
      { key: "stale-quotes", count: attentionCounts[2], action: "Revisar", target: "Cotizaciones" },
      { key: "inactive-customers", count: attentionCounts[3], action: "Ver", target: "Clientes" },
    ]);
    expect(result.opportunities).toEqual([
      { key: "inactive-customers", count: attentionCounts[3], target: "Clientes" },
    ]);

    expect(result.activity).toMatchObject([
      { kind: "payment_recorded", document_number: "00003", amount_minor: 2000 },
      { kind: "order_status_changed", document_number: "00003", amount_minor: null },
      { kind: "order_created", document_number: "00003", amount_minor: null },
      { kind: "quote_converted", document_number: "90003", amount_minor: 2500 },
      { kind: "order_status_changed", document_number: "00002", amount_minor: null },
      { kind: "payment_recorded", document_number: "00002", amount_minor: 6000 },
      { kind: "order_created", document_number: "00002", amount_minor: null },
      { kind: "payment_recorded", document_number: "00001", amount_minor: 2500 },
    ]);
    expect(result.activity).toHaveLength(8);

    expect((await repository.get("2026-02")).daily_sales).toHaveLength(28);
    expect((await repository.get("2026-04")).daily_sales).toHaveLength(30);
  });
});

async function seedWideDashboardFixture(executor: TursoExecutor): Promise<void> {
  await executor.execute(
    `INSERT INTO customers (id, type, name, legal_name, created_at, updated_at, deleted_at)
     VALUES
       ('customer-1', 'persona', 'Ana Torres', NULL, '2025-11-01T00:00:00.000Z', '2025-11-01T00:00:00.000Z', NULL),
       ('customer-2', 'persona', 'Brenda Ríos', NULL, '2026-03-10T00:00:00.000Z', '2026-03-10T00:00:00.000Z', NULL),
       ('customer-3', 'persona', 'Carlos sin compras', NULL, '2026-03-05T00:00:00.000Z', '2026-03-05T00:00:00.000Z', NULL),
       ('customer-4', 'empresa', NULL, 'Empresa Delta', '2025-01-01T00:00:00.000Z', '2025-01-01T00:00:00.000Z', NULL),
       ('customer-deleted', 'persona', 'Cliente archivado', NULL, '2026-03-01T00:00:00.000Z', '2026-03-01T00:00:00.000Z', '2026-03-02T00:00:00.000Z')`,
  );
  await executor.execute(
    `INSERT INTO orders (
       id, document_number, status, cut_requested, customer_id, customer_name_snapshot,
       currency, business_date, items_subtotal_minor, general_discount_minor,
       tax_enabled, tax_rate_basis_points, tax_minor, total_minor, paid_minor,
       balance_minor, created_by, updated_by, created_at, updated_at
     ) VALUES
       ('order-1', '00001', 'pending', 1, 'customer-1', 'Ana Torres', 'USD', '2026-03-01',
        10000, 0, 0, 0, 0, 10000, 2500, 7500, 'fixture', 'fixture',
        '2026-03-01T08:00:00.000Z', '2026-03-29T08:00:00.000Z'),
       ('order-2', '00002', 'done', 0, 'customer-1', 'Ana Torres', 'USD', '2026-03-15',
        6000, 0, 0, 0, 0, 6000, 6000, 0, 'fixture', 'fixture',
        '2026-03-15T08:00:00.000Z', '2026-03-20T10:00:00.000Z'),
       ('order-3', '00003', 'delivered', 0, 'customer-2', 'Brenda Ríos', 'USD', '2026-03-31',
        7000, 0, 0, 0, 0, 7000, 3000, 4000, 'fixture', 'fixture',
        '2026-03-31T08:00:00.000Z', '2026-03-31T09:00:00.000Z'),
       ('order-4', '00004', 'pending', 0, 'customer-2', 'Brenda Ríos', 'USD', '2026-02-20',
        4000, 0, 0, 0, 0, 4000, 1000, 3000, 'fixture', 'fixture',
        '2026-02-20T08:00:00.000Z', '2026-03-27T08:00:00.000Z'),
       ('order-5', '00005', 'done', 0, 'customer-4', 'Empresa Delta', 'USD', '2025-08-01',
        3000, 0, 0, 0, 0, 3000, 3000, 0, 'fixture', 'fixture',
        '2025-08-01T08:00:00.000Z', '2026-03-10T08:00:00.000Z'),
       ('order-6', '00006', 'done', 0, 'customer-2', 'Brenda Ríos', 'USD', '2026-02-10',
        8000, 0, 0, 0, 0, 8000, 8000, 0, 'fixture', 'fixture',
        '2026-02-10T08:00:00.000Z', '2026-02-10T08:00:00.000Z'),
       ('order-7', '00007', 'pending', 0, 'customer-4', 'Empresa Delta', 'USD', '2025-01-01',
        2000, 0, 0, 0, 0, 2000, 0, 2000, 'fixture', 'fixture',
        '2025-01-01T08:00:00.000Z', '2026-03-26T08:00:00.000Z'),
       ('order-8', '00008', 'delivered', 0, 'customer-1', 'Ana Torres', 'USD', '2026-03-01',
        1500, 0, 0, 0, 0, 1500, 1500, 0, 'fixture', 'fixture',
        '2026-03-01T07:00:00.000Z', '2026-03-01T07:00:00.000Z')`,
  );
  await executor.execute(
    `INSERT INTO order_items (
       id, order_id, sort_order, category_name_snapshot, product_name_snapshot,
       quantity, listed_unit_price_minor, applied_unit_price_minor,
       quantity_discount_per_unit_minor, manual_line_discount_minor, gross_minor,
       quantity_discount_total_minor, manual_line_discount_total_minor,
       allocated_general_discount_minor, taxable_minor, tax_minor, line_total_minor,
       is_custom, created_at
     ) VALUES
       ('item-1a', 'order-1', 0, 'Habladores', 'Cartel exterior', 2, 5000, 5000, 0, 0, 10000, 0, 0, 0, 10000, 0, 10000, 0, '2026-03-01T08:00:00.000Z'),
       ('item-1b', 'order-1', 1, 'Personalizado', 'Instalación', 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, '2026-03-01T08:00:00.000Z'),
       ('item-4', 'order-4', 0, 'Pendones', 'Pendón', 1, 4000, 4000, 0, 0, 4000, 0, 0, 0, 4000, 0, 4000, 0, '2026-02-20T08:00:00.000Z'),
       ('item-7', 'order-7', 0, 'Habladores', 'Hablador', 1, 2000, 2000, 0, 0, 2000, 0, 0, 0, 2000, 0, 2000, 0, '2025-01-01T08:00:00.000Z')`,
  );
  await executor.execute(
    `INSERT INTO quotes (
       id, document_number, status, customer_id, customer_name_snapshot,
       contact_email_snapshot, currency, business_date, items_subtotal_minor,
       general_discount_minor, tax_enabled, tax_rate_basis_points, tax_minor,
       total_minor, converted_order_id, created_by, updated_by, created_at, updated_at
     ) VALUES
       ('quote-stale', '90001', 'open', 'customer-1', 'Ana Torres', 'ana@example.test', 'USD',
        '2026-03-05', 5000, 0, 0, 0, 0, 5000, NULL, 'fixture', 'fixture',
        '2026-03-05T08:00:00.000Z', '2026-03-20T08:00:00.000Z'),
       ('quote-fresh', '90002', 'open', 'customer-2', 'Brenda Ríos', 'brenda@example.test', 'USD',
        '2026-03-25', 3000, 0, 0, 0, 0, 3000, NULL, 'fixture', 'fixture',
        '2026-03-25T08:00:00.000Z', '2026-03-29T08:00:00.000Z'),
       ('quote-converted', '90003', 'converted', 'customer-1', 'Ana Torres', 'ana@example.test', 'USD',
        '2026-03-01', 2500, 0, 0, 0, 0, 2500, 'order-8', 'fixture', 'fixture',
        '2026-03-01T06:00:00.000Z', '2026-03-30T12:00:00.000Z')`,
  );
  await executor.execute(
    `INSERT INTO payments (
       id, order_id, currency, amount_minor, exchange_rate_minor_per_usd,
       payment_method_code, method_label_snapshot, received_at, received_by,
       created_at, updated_at
     ) VALUES
       ('payment-1', 'order-1', 'USD', 2500, NULL, 'CASH_USD', 'Efectivo USD',
        '2026-03-01T10:00:00.000Z', 'fixture', '2026-03-01T10:00:00.000Z', '2026-03-01T10:00:00.000Z'),
       ('payment-2', 'order-2', 'USD', 6000, NULL, 'CASH_USD', 'Efectivo USD',
        '2026-03-15T11:00:00.000Z', 'fixture', '2026-03-15T11:00:00.000Z', '2026-03-15T11:00:00.000Z'),
       ('payment-3', 'order-3', 'USD', 2000, NULL, 'USDT', 'USDT',
        '2026-03-31T10:00:00.000Z', 'fixture', '2026-03-31T10:00:00.000Z', '2026-03-31T10:00:00.000Z'),
       ('payment-4', 'order-4', 'VES', 150000, 5000, 'TRANSFER', 'Transferencia bancaria',
        '2026-02-20T10:00:00.000Z', 'fixture', '2026-02-20T10:00:00.000Z', '2026-02-20T10:00:00.000Z'),
       ('payment-5', 'order-8', 'USD', 1500, NULL, 'CASH_USD', 'Efectivo USD',
        '2026-03-01T06:00:00.000Z', 'fixture', '2026-03-01T06:00:00.000Z', '2026-03-01T06:00:00.000Z')`,
  );
  await executor.execute(
    `INSERT INTO order_events (id, order_id, event_type, actor, request_id, occurred_at)
     VALUES
       ('order-event-1', 'order-1', 'created', 'fixture', 'request-1', '2026-03-01T08:00:00.000Z'),
       ('order-event-2', 'order-1', 'status_changed', 'fixture', 'request-2', '2026-03-01T09:00:00.000Z'),
       ('order-event-3', 'order-2', 'created', 'fixture', 'request-3', '2026-03-15T08:00:00.000Z'),
       ('order-event-4', 'order-2', 'status_changed', 'fixture', 'request-4', '2026-03-20T10:00:00.000Z'),
       ('order-event-5', 'order-3', 'created', 'fixture', 'request-5', '2026-03-31T08:00:00.000Z'),
       ('order-event-6', 'order-3', 'status_changed', 'fixture', 'request-6', '2026-03-31T09:00:00.000Z'),
       ('order-event-7', 'order-4', 'created', 'fixture', 'request-7', '2026-02-20T08:00:00.000Z'),
       ('order-event-8', 'order-5', 'created', 'fixture', 'request-8', '2025-08-01T08:00:00.000Z'),
       ('order-event-9', 'order-6', 'created', 'fixture', 'request-9', '2026-02-10T08:00:00.000Z'),
       ('order-event-10', 'order-7', 'created', 'fixture', 'request-10', '2025-01-01T08:00:00.000Z'),
       ('order-event-11', 'order-8', 'created', 'fixture', 'request-11', '2026-03-01T07:00:00.000Z')`,
  );
  await executor.execute(
    `INSERT INTO quote_events (id, quote_id, event_type, actor, request_id, occurred_at)
     VALUES ('quote-event-1', 'quote-converted', 'converted', 'fixture', 'request-quote-1', '2026-03-30T12:00:00.000Z')`,
  );
}
