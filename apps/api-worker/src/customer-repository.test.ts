import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { CustomerRepository } from "./customer-repository";
import { CustomerInsightsRepository } from "./customer-insights-repository";
import { applyMigrations } from "./migrate";
import type { TursoExecutor } from "./turso";

function sqliteExecutor(failAudit = false): TursoExecutor {
  const db = new DatabaseSync(":memory:");
  const execute = async (sql: string, args: readonly unknown[] = []) => {
    if (failAudit && sql.trimStart().toUpperCase().startsWith("INSERT INTO AUDIT_LOG")) {
      throw new Error("audit failed");
    }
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

async function applyMigrationsThrough(executor: TursoExecutor, version: string): Promise<void> {
  await applyMigrations(
    executor,
    loadMigrations().filter((migration) => migration.version <= version),
  );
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
    expect(created.phone).toBe("+584143012210");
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

  it("persiste disponibilidad WhatsApp canonica sin duplicar whatsapp_phone", async () => {
    const { executor, repository: repo } = await repository();

    const created = await repo.create(
      {
        type: "persona",
        phone: "0414-301 22 10",
        whatsapp_available: true,
        address: "Av. 4",
      },
      "owner",
      "req-whatsapp-create",
    );

    expect(created.phone).toBe("+584143012210");
    expect(created.whatsapp_available).toBe(true);
    expect(created.address).toBe("Av. 4");
    const row = await executor.execute(
      "SELECT phone, whatsapp_phone, whatsapp_available FROM customers",
    );
    expect(row.rows[0]?.phone).toBe("+584143012210");
    expect(row.rows[0]?.whatsapp_phone).toBeNull();
    expect(row.rows[0]?.whatsapp_available).toBe(1);
  });

  it("desactiva WhatsApp y fuerza false al limpiar el telefono", async () => {
    const { repository: repo } = await repository();
    const created = await repo.create(
      { type: "persona", phone: "0414 301 22 10", whatsapp_available: true },
      "owner",
      "req-whatsapp-update-create",
    );

    const disabled = await repo.update(
      created.id,
      { whatsapp_available: false },
      1,
      "actor",
      "req-whatsapp-disable",
    );
    expect(disabled.whatsapp_available).toBe(false);
    const cleared = await repo.update(
      created.id,
      { phone: null },
      2,
      "actor",
      "req-whatsapp-clear",
    );
    expect(cleared.phone).toBeNull();
    expect(cleared.whatsapp_available).toBe(false);
  });

  it("ignora disponibilidad WhatsApp cuando el cliente no tiene telefono", async () => {
    const { repository: repo } = await repository();
    const created = await repo.create(
      { type: "persona", whatsapp_available: true },
      "owner",
      "req-whatsapp-no-phone",
    );

    const patched = await repo.update(
      created.id,
      { whatsapp_available: true },
      1,
      "actor",
      "req-whatsapp-no-phone-patch",
    );
    expect(patched.whatsapp_available).toBe(false);
  });

  it("hace backfill de phone desde whatsapp_phone legacy una sola vez", async () => {
    const executor = sqliteExecutor();
    await applyMigrationsThrough(executor, "0007");
    await executor.execute(
      `INSERT INTO customers (
         id, type, name, phone, whatsapp_phone, revision, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        "legacy-customer",
        "persona",
        "Legacy",
        null,
        "0414 123 45 67",
        1,
        "2026-08-17T00:00:00.000Z",
        "2026-08-17T00:00:00.000Z",
      ],
    );
    await executor.execute(
      `INSERT INTO customers (
         id, type, name, phone, whatsapp_phone, revision, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        "invalid-zero-country-customer",
        "persona",
        "Invalid zero country",
        null,
        "+012345678",
        1,
        "2026-08-17T00:00:00.000Z",
        "2026-08-17T00:00:00.000Z",
      ],
    );
    await executor.execute(
      `INSERT INTO customers (
         id, type, name, phone, whatsapp_phone, revision, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        "invalid-repositioned-plus-customer",
        "persona",
        "Invalid repositioned plus",
        null,
        "(+58 414 123 45 67)",
        1,
        "2026-08-17T00:00:00.000Z",
        "2026-08-17T00:00:00.000Z",
      ],
    );
    await executor.execute(
      `INSERT INTO customers (
         id, type, name, phone, whatsapp_phone, revision, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        "invalid-legacy-customer",
        "persona",
        "Invalid legacy",
        null,
        "abc",
        1,
        "2026-08-17T00:00:00.000Z",
        "2026-08-17T00:00:00.000Z",
      ],
    );
    await executor.execute(
      `INSERT INTO customers (
         id, type, name, phone, whatsapp_phone, revision, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        "canonical-customer",
        "persona",
        "Canonical",
        "+573001234567",
        "0414 999 99 99",
        1,
        "2026-08-17T00:00:00.000Z",
        "2026-08-17T00:00:00.000Z",
      ],
    );
    await applyMigrations(
      executor,
      loadMigrations().filter((migration) => migration.version === "0008"),
    );
    const repo = new CustomerRepository(executor);

    const row = await executor.execute(
      "SELECT phone, whatsapp_phone, whatsapp_available FROM customers WHERE id = ?",
      ["legacy-customer"],
    );
    expect(row.rows[0]?.phone).toBe("+584141234567");
    expect(row.rows[0]?.whatsapp_phone).toBe("0414 123 45 67");
    expect(row.rows[0]?.whatsapp_available).toBe(1);

    const customer = await repo.get("legacy-customer");
    expect(customer?.phone).toBe("+584141234567");
    expect(customer?.whatsapp_available).toBe(true);

    const canonical = await repo.get("canonical-customer");
    expect(canonical?.phone).toBe("+573001234567");

    const invalidRow = await executor.execute(
      "SELECT phone, whatsapp_phone, whatsapp_available FROM customers WHERE id = ?",
      ["invalid-legacy-customer"],
    );
    expect(invalidRow.rows[0]?.phone).toBeNull();
    expect(invalidRow.rows[0]?.whatsapp_phone).toBe("abc");
    expect(invalidRow.rows[0]?.whatsapp_available).toBe(1);

    const invalidCustomer = await repo.get("invalid-legacy-customer");
    expect(invalidCustomer?.phone).toBeNull();
    expect(invalidCustomer?.whatsapp_available).toBe(false);

    for (const [id, legacyPhone] of [
      ["invalid-zero-country-customer", "+012345678"],
      ["invalid-repositioned-plus-customer", "(+58 414 123 45 67)"],
    ] as const) {
      const invalid = await executor.execute(
        "SELECT phone, whatsapp_phone FROM customers WHERE id = ?",
        [id],
      );
      expect(invalid.rows[0]?.phone).toBeNull();
      expect(invalid.rows[0]?.whatsapp_phone).toBe(legacyPhone);
      expect((await repo.get(id))?.phone).toBeNull();
    }
  });

  it("no reactiva WhatsApp legacy y no reaparece tras limpiar phone", async () => {
    const executor = sqliteExecutor();
    await applyMigrationsThrough(executor, "0007");
    await executor.execute(
      `INSERT INTO customers (
         id, type, name, phone, whatsapp_phone, revision, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        "legacy-disabled-customer",
        "persona",
        "Legacy disabled",
        null,
        "0414 123 45 67",
        1,
        "2026-08-17T00:00:00.000Z",
        "2026-08-17T00:00:00.000Z",
      ],
    );
    await applyMigrations(
      executor,
      loadMigrations().filter((migration) => migration.version === "0008"),
    );
    const repo = new CustomerRepository(executor);

    const disabled = await repo.update(
      "legacy-disabled-customer",
      { whatsapp_available: false },
      1,
      "actor",
      "req-legacy-disable",
    );
    expect(disabled.phone).toBe("+584141234567");
    expect(disabled.whatsapp_available).toBe(false);

    const edited = await repo.update(
      "legacy-disabled-customer",
      { address: "Av. 4" },
      2,
      "actor",
      "req-legacy-edit",
    );
    expect(edited.phone).toBe("+584141234567");
    expect(edited.whatsapp_available).toBe(false);

    const cleared = await repo.update(
      "legacy-disabled-customer",
      { phone: null },
      3,
      "actor",
      "req-legacy-clear",
    );
    expect(cleared.phone).toBeNull();
    expect(cleared.whatsapp_available).toBe(false);

    const row = await executor.execute(
      "SELECT phone, whatsapp_phone, whatsapp_available FROM customers WHERE id = ?",
      ["legacy-disabled-customer"],
    );
    expect(row.rows[0]?.phone).toBeNull();
    expect(row.rows[0]?.whatsapp_phone).toBe("0414 123 45 67");
    expect(row.rows[0]?.whatsapp_available).toBe(0);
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

  it("busca con paginacion y no proyecta direccion en el resumen", async () => {
    const { repository: repo } = await repository();
    await repo.create(
      { type: "persona", name: "Ana Torres", phone: "0414 000 1111", address: "Privada 1" },
      "owner",
      "req-1",
    );
    await repo.create(
      { type: "empresa", legal_name: "Acme", trade_name: "Ana Shop" },
      "owner",
      "req-2",
    );

    const page = await repo.list({ q: " ana ", limit: 1, offset: 0 });
    expect(page.total).toBe(2);
    expect(page.customers).toHaveLength(1);
    expect(page.customers[0]).not.toHaveProperty("address");
  });

  it("agrega pedidos reales en el resumen sin exponer datos privados", async () => {
    const { executor, repository: repo } = await repository();
    const customerWithOrders = await repo.create(
      { type: "persona", name: "Ana Torres", address: "Privada 1" },
      "owner",
      "req-metrics-1",
    );
    const customerWithoutOrders = await repo.create(
      { type: "persona", name: "Bea Torres" },
      "owner",
      "req-metrics-2",
    );
    const inactiveCustomer = await repo.create(
      { type: "persona", name: "Clara Torres" },
      "owner",
      "req-metrics-3",
    );

    async function seedOrder(
      id: string,
      documentNumber: string,
      customerId: string,
      businessDate: string,
      totalMinor: number,
      paidMinor: number,
    ) {
      await executor.execute(
        `INSERT INTO orders (
           id, document_number, status, cut_requested, customer_id, customer_name_snapshot,
           currency, business_date, items_subtotal_minor, general_discount_minor, tax_enabled,
           tax_rate_basis_points, tax_minor, total_minor, paid_minor, balance_minor, revision,
           created_by, updated_by, created_at, updated_at
         ) VALUES (?, ?, 'pending', 0, ?, ?, 'USD', ?, ?, 0, 0, 0, 0, ?, ?, ?, 1,
                   'owner', 'owner', ?, ?)`,
        [
          id,
          documentNumber,
          customerId,
          "Snapshot",
          businessDate,
          totalMinor,
          totalMinor,
          paidMinor,
          totalMinor - paidMinor,
          `${businessDate}T00:00:00.000Z`,
          `${businessDate}T00:00:00.000Z`,
        ],
      );
    }

    await seedOrder(
      "order-metrics-1",
      "MET-00001",
      customerWithOrders.id,
      "2026-07-01",
      10000,
      7000,
    );
    await seedOrder(
      "order-metrics-2",
      "MET-00002",
      customerWithOrders.id,
      "2026-08-20",
      5000,
      3000,
    );
    await seedOrder("order-metrics-3", "MET-00003", inactiveCustomer.id, "2025-12-01", 2000, 0);

    const page = await repo.list({ limit: 50, offset: 0 });
    const withOrders = page.customers.find((customer) => customer.id === customerWithOrders.id);
    const withoutOrders = page.customers.find(
      (customer) => customer.id === customerWithoutOrders.id,
    );

    expect(withOrders).toMatchObject({
      order_count: 2,
      total_spend_minor: 15000,
      balance_minor: 5000,
      last_purchase_date: "2026-08-20",
    });
    expect(withOrders).not.toHaveProperty("address");
    expect(withoutOrders).toMatchObject({
      order_count: 0,
      total_spend_minor: 0,
      balance_minor: 0,
      last_purchase_date: null,
    });

    const fixedClock = {
      nowIso: () => "2026-08-30T12:00:00.000Z",
      uuid: () => "unused",
    };
    const filteredRepo = new CustomerRepository(executor, fixedClock);
    const inactive = await filteredRepo.list({ inactive_months: 6, limit: 50, offset: 0 });
    expect(inactive.customers.map((customer) => customer.id)).toEqual(
      expect.arrayContaining([customerWithoutOrders.id, inactiveCustomer.id]),
    );
    expect(inactive.customers.map((customer) => customer.id)).not.toContain(customerWithOrders.id);

    const customCutoff = await filteredRepo.list({
      inactive_before: "2026-02-28",
      limit: 50,
      offset: 0,
    });
    expect(customCutoff.total).toBe(inactive.total);
    expect(
      (await filteredRepo.list({ min_spend_minor: 15000, limit: 50, offset: 0 })).customers.map(
        (customer) => customer.id,
      ),
    ).toEqual([customerWithOrders.id]);
    expect(
      (await filteredRepo.list({ min_orders: 2, limit: 50, offset: 0 })).customers.map(
        (customer) => customer.id,
      ),
    ).toEqual([customerWithOrders.id]);
    expect(
      (await filteredRepo.list({ balance: "positive", limit: 50, offset: 0 })).customers.map(
        (customer) => customer.id,
      ),
    ).toEqual(expect.arrayContaining([customerWithOrders.id, inactiveCustomer.id]));
  });

  it("calcula unidades, productos frecuentes y la nota importante mas reciente", async () => {
    const { executor, repository: repo } = await repository();
    const customer = await repo.create(
      { type: "persona", name: "Ana Torres" },
      "owner",
      "req-insights",
    );

    async function seedOrder(id: string, documentNumber: string, businessDate: string) {
      await executor.execute(
        `INSERT INTO orders (
           id, document_number, status, cut_requested, customer_id, customer_name_snapshot,
           currency, business_date, items_subtotal_minor, general_discount_minor, tax_enabled,
           tax_rate_basis_points, tax_minor, total_minor, paid_minor, balance_minor, revision,
           created_by, updated_by, created_at, updated_at
         ) VALUES (?, ?, 'pending', 0, ?, 'Ana Torres', 'USD', ?, 0, 0, 0, 0, 0, 0, 0, 0, 1,
                   'owner', 'owner', ?, ?)`,
        [
          id,
          documentNumber,
          customer.id,
          businessDate,
          `${businessDate}T00:00:00.000Z`,
          `${businessDate}T00:00:00.000Z`,
        ],
      );
    }

    async function seedItem(
      id: string,
      orderId: string,
      productName: string,
      quantity: number,
      sortOrder: number,
    ) {
      await executor.execute(
        `INSERT INTO order_items (
           id, order_id, sort_order, category_name_snapshot, product_name_snapshot, quantity,
           listed_unit_price_minor, applied_unit_price_minor, quantity_discount_per_unit_minor,
           manual_line_discount_minor, gross_minor, quantity_discount_total_minor,
           manual_line_discount_total_minor, allocated_general_discount_minor, taxable_minor,
           tax_minor, line_total_minor, is_custom, created_at
         ) VALUES (?, ?, ?, 'Categoria', ?, ?, 100, 100, 0, 0, ?, 0, 0, 0, ?, 0, ?, 0, ?)`,
        [
          id,
          orderId,
          sortOrder,
          productName,
          quantity,
          quantity * 100,
          quantity * 100,
          quantity * 100,
          "2026-08-20T00:00:00.000Z",
        ],
      );
    }

    await seedOrder("insights-order-1", "INS-00001", "2026-08-20");
    await seedOrder("insights-order-2", "INS-00002", "2026-08-21");
    await seedItem("insights-item-1", "insights-order-1", "Hablador", 3, 0);
    await seedItem("insights-item-2", "insights-order-1", "Porta tarjetas", 2, 1);
    await seedItem("insights-item-3", "insights-order-2", "Hablador", 4, 0);
    await executor.execute(
      `INSERT INTO customer_notes (
         id, customer_id, text, is_important, revision, created_by, created_at, updated_at, deleted_at
       ) VALUES (?, ?, ?, 1, 1, 'owner', ?, ?, NULL)`,
      [
        "insights-note-old",
        customer.id,
        "Nota anterior",
        "2026-08-20T10:00:00.000Z",
        "2026-08-20T10:00:00.000Z",
      ],
    );
    await executor.execute(
      `INSERT INTO customer_notes (
         id, customer_id, text, is_important, revision, created_by, created_at, updated_at, deleted_at
       ) VALUES (?, ?, ?, 1, 1, 'owner', ?, ?, NULL)`,
      [
        "insights-note-new",
        customer.id,
        "Nota vigente",
        "2026-08-21T10:00:00.000Z",
        "2026-08-21T10:00:00.000Z",
      ],
    );

    const insights = await new CustomerInsightsRepository(executor).get(customer.id);
    expect(insights).toMatchObject({
      units_purchased: 9,
      frequent_products: [
        { product_name: "Hablador", units_purchased: 7, order_count: 2 },
        { product_name: "Porta tarjetas", units_purchased: 2, order_count: 1 },
      ],
      important_note: { id: "insights-note-new", text: "Nota vigente" },
    });
  });

  it("edita con revision optimista y archiva excluyendo la ficha", async () => {
    const { executor, repository: repo } = await repository();
    const created = await repo.create({ type: "persona", name: "Ana" }, "owner", "req-1");
    const updated = await repo.update(
      created.id,
      { phone: "0414", email: null },
      1,
      "owner",
      "req-2",
    );
    expect(updated.revision).toBe(2);
    await expect(repo.update(created.id, { name: "No" }, 1, "owner", "req-3")).rejects.toThrow(
      "modificado",
    );
    await repo.archive(created.id, 2, "owner", "req-4");
    expect(await repo.get(created.id)).toBeUndefined();
    const audit = await executor.execute("SELECT action FROM audit_log WHERE entity_id = ?", [
      created.id,
    ]);
    expect(audit.rows.map((row) => row.action)).toEqual(["create", "update", "archive"]);
  });

  it("revierte cliente y auditoria si falla la auditoria", async () => {
    const executor = sqliteExecutor(true);
    await applyMigrations(executor, loadMigrations());
    const repo = new CustomerRepository(executor);

    await expect(
      repo.create({ type: "persona", name: "Rollback" }, "owner", "req-rollback"),
    ).rejects.toThrow("audit failed");
    expect((await executor.execute("SELECT * FROM customers")).rows).toHaveLength(0);
    expect((await executor.execute("SELECT * FROM audit_log")).rows).toHaveLength(0);
  });
});
