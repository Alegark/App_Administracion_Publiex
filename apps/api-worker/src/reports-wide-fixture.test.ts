import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { applyMigrations } from "./migrate";
import { ReportsRepository } from "./reports-repository";
import type { TursoExecutor } from "./turso";

const FROM = "2026-01-01";
const TO = "2026-03-31";

describe("ReportsRepository con fixture sintético amplio", () => {
  it("coincide con controles independientes para ventas, productos, clientes y pagos", async () => {
    const { db, executor } = createSqliteFixture();
    await applyMigrations(executor, loadMigrationSql());
    seedFixture(db);
    const repository = new ReportsRepository(executor);

    const sales = await repository.get({
      report: "sales",
      from: FROM,
      to: TO,
      compare: ["2025-12"],
    });
    expect(sales).toMatchObject({
      report: "sales",
      kpis: {
        total_sold_minor: 29500,
        total_collected_minor: 12500,
        total_pending_minor: 17000,
        order_count: 4,
      },
      series: [
        { key: "2026-01-03", value_minor: 15000, order_count: 2 },
        { key: "2026-02-14", value_minor: 12500, order_count: 1 },
        { key: "2026-03-30", value_minor: 2000, order_count: 1 },
      ],
      comparisons: [
        {
          key: "2025-12",
          total_sold_minor: 7000,
          difference_minor: 22500,
          difference_percent_basis_points: 32142,
        },
      ],
    });

    const products = await repository.get({ report: "products", from: FROM, to: TO });
    expect(products).toMatchObject({
      report: "products",
      kpis: { product_count: 4, unit_count: 10, revenue_minor: 29500 },
      rows: [
        {
          product_id: "product-2",
          product_name: "Cartel exterior",
          category_name: "Habladores",
          unit_count: 4,
          revenue_minor: 14500,
          quantity_discount_uses: 1,
        },
        {
          product_id: "product-1",
          product_name: "Hablador estándar",
          category_name: "Habladores",
          unit_count: 3,
          revenue_minor: 9000,
          quantity_discount_uses: 0,
        },
        {
          product_id: null,
          product_name: "Servicio de instalación",
          category_name: "Personalizado",
          unit_count: 2,
          revenue_minor: 4000,
          quantity_discount_uses: 0,
        },
        {
          product_id: "product-3",
          product_name: "Pendón",
          category_name: "Pendones",
          unit_count: 1,
          revenue_minor: 2000,
          quantity_discount_uses: 0,
        },
      ],
    });

    const filteredProducts = await repository.get({
      report: "products",
      from: FROM,
      to: TO,
      category_id: "category-habladores",
    });
    expect(filteredProducts).toMatchObject({
      kpis: { product_count: 2, unit_count: 7, revenue_minor: 23500 },
      rows: [
        { product_id: "product-2", unit_count: 4, revenue_minor: 14500 },
        { product_id: "product-1", unit_count: 3, revenue_minor: 9000 },
      ],
    });

    const customers = await repository.get({ report: "customers", from: FROM, to: TO });
    expect(customers).toMatchObject({
      report: "customers",
      kpis: {
        customer_count: 4,
        new_customer_count: 2,
        inactive_customer_count: 2,
        balance_minor: 17000,
      },
      rows: [
        {
          customer_id: "customer-1",
          customer_name: "Ana Torres",
          spent_minor: 15000,
          order_count: 2,
          unit_count: 5,
          balance_minor: 7500,
          last_order_date: "2026-01-03",
          is_new: false,
          is_inactive: false,
        },
        {
          customer_id: "customer-2",
          customer_name: "Brenda Ríos",
          spent_minor: 14500,
          order_count: 2,
          unit_count: 5,
          balance_minor: 9500,
          last_order_date: "2026-03-30",
          is_new: true,
          is_inactive: false,
        },
        {
          customer_id: "customer-3",
          customer_name: "Carlos sin compras",
          spent_minor: 0,
          order_count: 0,
          unit_count: 0,
          balance_minor: 0,
          last_order_date: null,
          is_new: true,
          is_inactive: true,
        },
        {
          customer_id: "customer-4",
          customer_name: "Empresa Delta",
          spent_minor: 0,
          order_count: 0,
          unit_count: 0,
          balance_minor: 0,
          last_order_date: null,
          is_new: false,
          is_inactive: true,
        },
      ],
    });

    const payments = await repository.get({ report: "payments", from: FROM, to: TO });
    expect(payments).toMatchObject({
      report: "payments",
      kpis: { payment_count: 5, usd_minor: 12500, ves_minor: 150000 },
      rows: [
        {
          method_code: "TRANSFER",
          method_label: "Transferencia bancaria",
          currency: "VES",
          amount_minor: 150000,
          payment_count: 1,
        },
        {
          method_code: "CASH_USD",
          method_label: "Efectivo USD",
          currency: "USD",
          amount_minor: 9500,
          payment_count: 3,
        },
        {
          method_code: "USDT",
          method_label: "USDT",
          currency: "USD",
          amount_minor: 3000,
          payment_count: 1,
        },
      ],
    });

    const salesControl = db
      .prepare(
        `SELECT COALESCE(SUM(total_minor), 0) AS total_sold_minor,
                COALESCE(SUM(paid_minor), 0) AS total_collected_minor,
                COALESCE(SUM(balance_minor), 0) AS total_pending_minor,
                COUNT(*) AS order_count
         FROM orders
         WHERE business_date BETWEEN ? AND ?`,
      )
      .get(FROM, TO) as Record<string, unknown>;
    expect(sales.kpis).toEqual({
      total_sold_minor: Number(salesControl.total_sold_minor),
      total_collected_minor: Number(salesControl.total_collected_minor),
      total_pending_minor: Number(salesControl.total_pending_minor),
      order_count: Number(salesControl.order_count),
    });

    const productControl = db
      .prepare(
        `SELECT COALESCE(SUM(oi.quantity), 0) AS unit_count,
                COALESCE(SUM(oi.line_total_minor), 0) AS revenue_minor
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE o.business_date BETWEEN ? AND ?`,
      )
      .get(FROM, TO) as Record<string, unknown>;
    if (products.report !== "products") throw new Error("Se esperaba informe de productos");
    expect(products.kpis.unit_count).toBe(Number(productControl.unit_count));
    expect(products.kpis.revenue_minor).toBe(Number(productControl.revenue_minor));

    const customerControl = db
      .prepare(
        `SELECT COUNT(*) AS customer_count,
                COALESCE(SUM(balance_minor), 0) AS balance_minor,
                COALESCE(SUM(CASE WHEN created_at >= ? AND created_at < ? THEN 1 ELSE 0 END), 0)
                  AS new_customer_count,
                COALESCE(SUM(CASE WHEN last_order_date IS NULL OR last_order_date < '2025-09-30'
                                  THEN 1 ELSE 0 END), 0) AS inactive_customer_count
         FROM (
           SELECT c.created_at,
                  COALESCE((SELECT SUM(o.balance_minor)
                            FROM orders o
                            WHERE o.customer_id = c.id AND o.business_date BETWEEN ? AND ?), 0)
                    AS balance_minor,
                  (SELECT MAX(o.business_date)
                   FROM orders o
                   WHERE o.customer_id = c.id AND o.business_date BETWEEN ? AND ?) AS last_order_date
           FROM customers c
           WHERE c.deleted_at IS NULL
         ) AS customer_totals`,
      )
      .get(`${FROM}T00:00:00.000Z`, "2026-04-01T00:00:00.000Z", FROM, TO, FROM, TO) as Record<
      string,
      unknown
    >;
    if (customers.report !== "customers") throw new Error("Se esperaba informe de clientes");
    expect(customers.kpis).toEqual({
      customer_count: Number(customerControl.customer_count),
      new_customer_count: Number(customerControl.new_customer_count),
      inactive_customer_count: Number(customerControl.inactive_customer_count),
      balance_minor: Number(customerControl.balance_minor),
    });

    const paymentControl = db
      .prepare(
        `SELECT COUNT(*) AS payment_count,
                COALESCE(SUM(CASE WHEN currency = 'USD' THEN amount_minor ELSE 0 END), 0) AS usd_minor,
                COALESCE(SUM(CASE WHEN currency = 'VES' THEN amount_minor ELSE 0 END), 0) AS ves_minor
         FROM payments
         WHERE received_at >= ? AND received_at < ?`,
      )
      .get(`${FROM}T00:00:00.000Z`, "2026-04-01T00:00:00.000Z") as Record<string, unknown>;
    expect(payments.kpis).toEqual({
      payment_count: Number(paymentControl.payment_count),
      usd_minor: Number(paymentControl.usd_minor),
      ves_minor: Number(paymentControl.ves_minor),
    });
  });
});

function createSqliteFixture(): { readonly db: DatabaseSync; readonly executor: TursoExecutor } {
  const db = new DatabaseSync(":memory:");
  const executor: TursoExecutor = {
    async execute(sql, args = []) {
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
    },
  };
  return { db, executor };
}

function run(db: DatabaseSync, sql: string, args: readonly SQLInputValue[] = []): void {
  db.prepare(sql).run(...args);
}

function seedFixture(db: DatabaseSync): void {
  run(
    db,
    `INSERT INTO categories (id, name, slug, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`,
    [
      "category-habladores",
      "Habladores",
      "habladores",
      "2025-01-01T00:00:00.000Z",
      "2025-01-01T00:00:00.000Z",
    ],
  );
  run(
    db,
    `INSERT INTO categories (id, name, slug, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`,
    [
      "category-pendones",
      "Pendones",
      "pendones",
      "2025-01-01T00:00:00.000Z",
      "2025-01-01T00:00:00.000Z",
    ],
  );
  for (const product of [
    ["product-1", "category-habladores", "Hablador estándar", "hablador-estandar", 3000],
    ["product-2", "category-habladores", "Cartel exterior", "cartel-exterior", 4000],
    ["product-3", "category-pendones", "Pendón", "pendon", 2000],
  ] as const) {
    run(
      db,
      `INSERT INTO products (id, category_id, name, slug, base_price_minor_usd, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [...product, "2025-01-01T00:00:00.000Z", "2025-01-01T00:00:00.000Z"],
    );
  }
  run(
    db,
    `INSERT INTO product_variants (id, product_id, sort_order, name, price_minor_usd, is_active)
     VALUES (?, ?, ?, ?, ?, ?)`,
    ["variant-2-large", "product-2", 0, "Formato grande", 4500, 1],
  );
  run(
    db,
    `INSERT INTO quantity_discounts
       (id, product_id, sort_order, minimum_quantity, amount_off_minor_usd, is_active)
     VALUES (?, ?, ?, ?, ?, ?)`,
    ["discount-2-volume", "product-2", 0, 3, 500, 1],
  );
  for (const customer of [
    [
      "customer-1",
      "persona",
      "Ana Torres",
      null,
      null,
      "2025-11-20T00:00:00.000Z",
      "2025-11-20T00:00:00.000Z",
    ],
    [
      "customer-2",
      "persona",
      "Brenda Ríos",
      null,
      null,
      "2026-02-05T00:00:00.000Z",
      "2026-02-05T00:00:00.000Z",
    ],
    [
      "customer-3",
      "persona",
      "Carlos sin compras",
      null,
      null,
      "2026-01-10T00:00:00.000Z",
      "2026-01-10T00:00:00.000Z",
    ],
    [
      "customer-4",
      "empresa",
      null,
      "Empresa Delta",
      null,
      "2025-01-01T00:00:00.000Z",
      "2025-01-01T00:00:00.000Z",
    ],
    [
      "customer-deleted",
      "persona",
      "Cliente archivado",
      null,
      null,
      "2026-02-01T00:00:00.000Z",
      "2026-02-01T00:00:00.000Z",
      "2026-02-02T00:00:00.000Z",
    ],
  ] as const) {
    run(
      db,
      `INSERT INTO customers (id, type, name, legal_name, trade_name, created_at, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      customer,
    );
  }

  insertOrder(
    db,
    "order-1",
    "00001",
    "pending",
    "customer-1",
    "Ana Torres",
    "2026-01-03",
    10000,
    2500,
    7500,
  );
  insertOrder(
    db,
    "order-2",
    "00002",
    "done",
    "customer-1",
    "Ana Torres",
    "2026-01-03",
    5000,
    5000,
    0,
  );
  insertOrder(
    db,
    "order-3",
    "00003",
    "delivered",
    "customer-2",
    "Brenda Ríos",
    "2026-02-14",
    12500,
    5000,
    7500,
  );
  insertOrder(
    db,
    "order-4",
    "00004",
    "pending",
    "customer-2",
    "Brenda Ríos",
    "2026-03-30",
    2000,
    0,
    2000,
  );
  insertOrder(
    db,
    "order-5",
    "00005",
    "done",
    "customer-1",
    "Ana Torres",
    "2025-12-15",
    7000,
    7000,
    0,
  );
  insertOrder(
    db,
    "order-6",
    "00006",
    "done",
    "customer-4",
    "Empresa Delta",
    "2025-08-01",
    9000,
    9000,
    0,
  );

  insertItem(
    db,
    "item-1",
    "order-1",
    0,
    "product-1",
    "Habladores",
    "Hablador estándar",
    2,
    3000,
    3000,
    0,
    6000,
    6000,
  );
  insertItem(
    db,
    "item-2",
    "order-1",
    1,
    "product-2",
    "Habladores",
    "Cartel exterior",
    1,
    4000,
    4000,
    0,
    4000,
    4000,
  );
  insertItem(
    db,
    "item-3",
    "order-2",
    0,
    "product-1",
    "Habladores",
    "Hablador estándar",
    1,
    3000,
    3000,
    0,
    3000,
    3000,
  );
  insertItem(
    db,
    "item-4",
    "order-2",
    1,
    null,
    "Personalizado",
    "Servicio de instalación",
    1,
    2000,
    2000,
    0,
    2000,
    2000,
  );
  insertItem(
    db,
    "item-5",
    "order-3",
    0,
    "product-2",
    "Habladores",
    "Cartel exterior",
    3,
    4000,
    3500,
    500,
    12000,
    10500,
  );
  run(db, `UPDATE order_items SET product_variant_id = ?, variant_name_snapshot = ? WHERE id = ?`, [
    "variant-2-large",
    "Formato grande",
    "item-5",
  ]);
  insertItem(
    db,
    "item-6",
    "order-3",
    1,
    null,
    "Personalizado",
    "Servicio de instalación",
    1,
    2000,
    2000,
    0,
    2000,
    2000,
  );
  insertItem(
    db,
    "item-7",
    "order-4",
    0,
    "product-3",
    "Pendones",
    "Pendón",
    1,
    2000,
    2000,
    0,
    2000,
    2000,
  );
  insertItem(
    db,
    "item-8",
    "order-5",
    0,
    "product-1",
    "Habladores",
    "Hablador estándar",
    1,
    7000,
    7000,
    0,
    7000,
    7000,
  );
  insertItem(
    db,
    "item-9",
    "order-6",
    0,
    "product-3",
    "Pendones",
    "Pendón",
    1,
    9000,
    9000,
    0,
    9000,
    9000,
  );

  insertPayment(
    db,
    "payment-1",
    "order-1",
    "USD",
    2500,
    null,
    "CASH_USD",
    "Efectivo USD",
    "2026-01-03T10:00:00.000Z",
  );
  insertPayment(
    db,
    "payment-2",
    "order-2",
    "USD",
    5000,
    null,
    "CASH_USD",
    "Efectivo USD",
    "2026-01-03T11:00:00.000Z",
  );
  insertPayment(
    db,
    "payment-3",
    "order-3",
    "USD",
    3000,
    null,
    "USDT",
    "USDT",
    "2026-02-14T10:00:00.000Z",
  );
  insertPayment(
    db,
    "payment-4",
    "order-3",
    "USD",
    2000,
    null,
    "CASH_USD",
    "Efectivo USD",
    "2026-02-14T11:00:00.000Z",
  );
  insertPayment(
    db,
    "payment-5",
    "order-3",
    "VES",
    150000,
    5000,
    "TRANSFER",
    "Transferencia bancaria",
    "2026-02-15T10:00:00.000Z",
  );
}

function insertOrder(
  db: DatabaseSync,
  id: string,
  documentNumber: string,
  status: string,
  customerId: string,
  customerName: string,
  businessDate: string,
  total: number,
  paid: number,
  balance: number,
): void {
  run(
    db,
    `INSERT INTO orders (
       id, document_number, status, customer_id, customer_name_snapshot, currency,
       business_date, items_subtotal_minor, general_discount_minor, tax_enabled,
       tax_rate_basis_points, tax_minor, total_minor, paid_minor, balance_minor,
       created_by, updated_by, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, 'USD', ?, ?, 0, 0, 0, 0, ?, ?, ?, 'fixture', 'fixture', ?, ?)`,
    [
      id,
      documentNumber,
      status,
      customerId,
      customerName,
      businessDate,
      total,
      total,
      paid,
      balance,
      `${businessDate}T00:00:00.000Z`,
      `${businessDate}T00:00:00.000Z`,
    ],
  );
}

function insertItem(
  db: DatabaseSync,
  id: string,
  orderId: string,
  sortOrder: number,
  productId: string | null,
  categoryName: string,
  productName: string,
  quantity: number,
  listedUnitPrice: number,
  appliedUnitPrice: number,
  quantityDiscountPerUnit: number,
  gross: number,
  lineTotal: number,
): void {
  run(
    db,
    `INSERT INTO order_items (
       id, order_id, sort_order, product_id, category_name_snapshot, product_name_snapshot,
       quantity, listed_unit_price_minor, applied_unit_price_minor,
       quantity_discount_per_unit_minor, manual_line_discount_minor, gross_minor,
       quantity_discount_total_minor, manual_line_discount_total_minor,
       allocated_general_discount_minor, taxable_minor, tax_minor, line_total_minor,
       is_custom, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 0, 0, ?, 0, ?, ?, ?)`,
    [
      id,
      orderId,
      sortOrder,
      productId,
      categoryName,
      productName,
      quantity,
      listedUnitPrice,
      appliedUnitPrice,
      quantityDiscountPerUnit,
      gross,
      quantityDiscountPerUnit * quantity,
      lineTotal,
      lineTotal,
      productId === null ? 1 : 0,
      "2026-01-01T00:00:00.000Z",
    ],
  );
}

function insertPayment(
  db: DatabaseSync,
  id: string,
  orderId: string,
  currency: "USD" | "VES",
  amount: number,
  exchangeRate: number | null,
  methodCode: string,
  methodLabel: string,
  receivedAt: string,
): void {
  run(
    db,
    `INSERT INTO payments (
       id, order_id, currency, amount_minor, exchange_rate_minor_per_usd,
       payment_method_code, method_label_snapshot, received_at, received_by,
       created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'fixture', ?, ?)`,
    [
      id,
      orderId,
      currency,
      amount,
      exchangeRate,
      methodCode,
      methodLabel,
      receivedAt,
      receivedAt,
      receivedAt,
    ],
  );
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
