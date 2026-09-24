import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { applyMigrations } from "./migrate";
import { QuoteRepository, type QuoteInput } from "./quote-repository";
import { OrderRepository, OrderValidationError, type OrderInput } from "./order-repository";
import type { TursoExecutor } from "./turso";

function sqliteExecutor(shouldFail?: (sql: string, args: readonly unknown[]) => boolean) {
  const db = new DatabaseSync(":memory:");
  let fail = shouldFail;
  const execute = async (sql: string, args: readonly unknown[] = []) => {
    if (fail?.(sql, args)) throw new Error("forced order failure");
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
  const executor: TursoExecutor = {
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
  return {
    executor,
    setFailure(next: typeof shouldFail) {
      fail = next;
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

async function seed() {
  const sqlite = sqliteExecutor();
  await applyMigrations(sqlite.executor, loadMigrations());
  await sqlite.executor.execute(
    `INSERT INTO customers (
       id, type, name, legal_name, trade_name, document_type, document_number,
       phone, whatsapp_phone, email, address, city, revision, deleted_at, created_at, updated_at
     ) VALUES (?, 'persona', ?, NULL, NULL, 'cedula', ?, ?, NULL, ?, ?, ?, 1, NULL, ?, ?)`,
    [
      "customer-1",
      "Cliente Original",
      "12345678",
      "+584121234567",
      "cliente@example.com",
      "Calle Original",
      "Caracas",
      "2026-08-22T00:00:00.000Z",
      "2026-08-22T00:00:00.000Z",
    ],
  );
  await sqlite.executor.execute(
    `INSERT INTO categories (id, name, slug, is_active, revision, created_at, updated_at)
     VALUES ('category-1', 'Carteleras', 'carteleras', 1, 1, ?, ?)`,
    ["2026-08-22T00:00:00.000Z", "2026-08-22T00:00:00.000Z"],
  );
  await sqlite.executor.execute(
    `INSERT INTO products (
       id, category_id, name, slug, description, base_price_minor_usd,
       lead_time_basis, is_active, is_web_visible, revision, created_at, updated_at
     ) VALUES ('product-1', 'category-1', 'Producto Original', 'producto-original',
       'Descripcion Original', 1000, 'unspecified', 1, 1, 1, ?, ?)`,
    ["2026-08-22T00:00:00.000Z", "2026-08-22T00:00:00.000Z"],
  );
  await sqlite.executor.execute(
    `INSERT INTO product_variants (id, product_id, sort_order, name, price_minor_usd, is_active)
     VALUES ('variant-1', 'product-1', 0, 'Variante Original', 1200, 1)`,
  );
  await sqlite.executor.execute(
    `INSERT INTO quantity_discounts
       (id, product_id, sort_order, minimum_quantity, amount_off_minor_usd, is_active)
     VALUES ('discount-1', 'product-1', 0, 1, 10, 1)`,
  );
  let sequence = 0;
  const clock = {
    nowIso: () => "2026-08-22T00:00:00.000Z",
    uuid: () => `record-${++sequence}`,
  };
  return {
    ...sqlite,
    clock,
    repository: new OrderRepository(sqlite.executor, clock),
    quoteRepository: new QuoteRepository(sqlite.executor, clock),
  };
}

const orderBase: OrderInput = {
  currency: "USD",
  business_date: "2026-08-22",
  customer_id: "customer-1",
  customer_name_snapshot: "Cliente Original",
  contact_phone_snapshot: "+584121234567",
  contact_email_snapshot: "cliente@example.com",
  document_snapshot: "12345678",
  address_snapshot: "Calle Original",
  tax_enabled: true,
  tax_rate_basis_points: 1600,
  general_discount_minor: 100,
  cut_requested: false,
  items: [
    {
      sort_order: 0,
      product_id: "product-1",
      product_variant_id: "variant-1",
      quantity: 2,
      quantity_discount_per_unit_minor: 9999,
      manual_line_discount_minor: 20,
      is_custom: false,
    },
  ],
};

const quoteBase: QuoteInput = orderBase;

describe("OrderRepository", () => {
  it("crea pedido con secuencia, snapshots, componentes, evento y auditoría", async () => {
    const { executor, repository } = await seed();
    const created = await repository.create(orderBase, "owner", "order-create");

    expect(created).toMatchObject({
      document_number: "00001",
      status: "pending",
      cut_requested: false,
      customer_name_snapshot: "Cliente Original",
      total_minor: 2621,
    });
    expect(created.items[0]).toMatchObject({
      product_name_snapshot: "Producto Original",
      variant_name_snapshot: "Variante Original",
      applied_unit_price_minor: 1200,
      quantity_discount_per_unit_minor: 10,
      quantity_discount_total_minor: 20,
    });
    expect(
      (
        await executor.execute(
          "SELECT next_value FROM document_sequences WHERE document_type = 'order'",
        )
      ).rows[0]?.next_value,
    ).toBe(2);
    expect(
      await executor.execute("SELECT event_type FROM order_events WHERE order_id = ?", [
        created.id,
      ]),
    ).toEqual({
      rows: [{ event_type: "created" }],
      rowsAffected: 1,
    });
    expect(
      (
        await executor.execute(
          "SELECT entity_type, action, meta FROM audit_log WHERE entity_id = ?",
          [created.id],
        )
      ).rows[0],
    ).toMatchObject({ entity_type: "orders", action: "create" });
  });

  it("mantiene snapshots, recalcula edición y separa cut_requested del estado", async () => {
    const { executor, repository } = await seed();
    const created = await repository.create(orderBase, "owner", "order-edit-seed");
    const cut = await repository.setCutRequested(
      created.id,
      true,
      created.revision,
      "owner",
      "order-cut",
    );
    expect(cut.status).toBe("pending");
    expect(cut.cut_requested).toBe(true);
    const done = await repository.setStatus(cut.id, "done", cut.revision, "owner", "order-done");
    expect(done.cut_requested).toBe(false);
    await expect(
      repository.setCutRequested(done.id, true, done.revision, "owner", "order-cut-invalid"),
    ).rejects.toThrow(/pendiente/);

    await executor.execute("UPDATE customers SET name = ?, address = ? WHERE id = ?", [
      "Cliente Cambiado",
      "Calle Nueva",
      "customer-1",
    ]);
    await executor.execute("UPDATE products SET name = ?, base_price_minor_usd = ? WHERE id = ?", [
      "Producto Cambiado",
      9999,
      "product-1",
    ]);
    const stable = await repository.get(created.id);
    expect(stable).toMatchObject({ customer_name_snapshot: "Cliente Original", status: "done" });
    expect(stable?.items[0]).toMatchObject({ product_name_snapshot: "Producto Original" });

    const updated = await repository.update(
      created.id,
      { ...orderBase, items: [{ ...orderBase.items[0]!, quantity: 3 }] },
      done.revision,
      "owner",
      "order-edit",
    );
    expect(updated.revision).toBe(done.revision + 1);
    expect(updated.items[0]?.quantity).toBe(3);
    expect(updated.status).toBe("done");
    expect(updated.cut_requested).toBe(false);
  });

  it("valida estados, contacto y aislamiento de lista", async () => {
    const { repository } = await seed();
    await expect(
      repository.create({ ...orderBase, tax_rate_basis_points: 10001 }, "owner", "bad-tax"),
    ).rejects.toBeInstanceOf(OrderValidationError);
    await expect(
      repository.create(
        {
          ...orderBase,
          customer_id: null,
          customer_name_snapshot: "",
          contact_phone_snapshot: null,
          contact_email_snapshot: null,
        },
        "owner",
        "bad-contact",
      ),
    ).rejects.toBeInstanceOf(OrderValidationError);
    const first = await repository.create(orderBase, "owner", "order-list");
    expect(await repository.list()).toEqual([
      expect.objectContaining({ id: first.id, document_number: "00001", item_count: 1 }),
    ]);
    expect(await repository.get("missing")).toBeUndefined();
  });

  it("crea y convierte un pedido sin identidad comercial conservando null", async () => {
    const seeded = await seed();
    const quote = await seeded.quoteRepository.create(
      {
        ...quoteBase,
        customer_id: null,
        customer_name_snapshot: null,
        contact_phone_snapshot: null,
        contact_email_snapshot: null,
        document_snapshot: null,
        address_snapshot: null,
      },
      "owner",
      "quote-no-identity-conversion",
    );
    const order = await seeded.repository.convertQuote(
      quote.id,
      "owner",
      "order-no-identity-conversion",
    );

    expect(order).toMatchObject({
      customer_id: null,
      customer_name_snapshot: null,
      contact_phone_snapshot: null,
      contact_email_snapshot: null,
      source_quote_id: quote.id,
      status: "pending",
    });
    expect(order.items).toHaveLength(1);
  });

  it("filtra pedidos por cliente sin exponer pedidos sin cliente", async () => {
    const { repository } = await seed();
    const customerOrder = await repository.create(orderBase, "owner", "order-customer-filter");
    await repository.create(
      {
        ...orderBase,
        customer_id: null,
        customer_name_snapshot: "Pedido sin cliente",
        contact_email_snapshot: null,
      },
      "owner",
      "order-no-customer-filter",
    );

    expect(await repository.list({ customer_id: "customer-1" })).toEqual([
      expect.objectContaining({ id: customerOrder.id }),
    ]);
    expect(await repository.list({ customer_id: "customer-missing" })).toEqual([]);
  });

  it("elimina pedidos sin dependencias y conserva la auditoría", async () => {
    const { executor, repository } = await seed();
    const order = await repository.create(orderBase, "owner", "order-delete");

    await repository.remove(order.id, order.revision, "owner", "order-delete-request");

    expect(await repository.get(order.id)).toBeUndefined();
    expect(await repository.list()).toEqual([]);
    expect(
      await executor.execute(
        "SELECT action, meta FROM audit_log WHERE entity_type = 'orders' AND entity_id = ? ORDER BY occurred_at ASC, id ASC",
        [order.id],
      ),
    ).toMatchObject({ rows: [{ action: "create" }, { action: "delete" }] });
  });

  it("protege pedidos convertidos o con pagos antes de eliminar", async () => {
    const seeded = await seed();
    const quote = await seeded.quoteRepository.create(quoteBase, "owner", "quote-delete-guard");
    const converted = await seeded.repository.convertQuote(quote.id, "owner", "order-converted");
    await expect(
      seeded.repository.remove(converted.id, converted.revision, "owner", "delete-converted"),
    ).rejects.toThrow(/convertido/);

    const paid = await seeded.repository.create(orderBase, "owner", "order-paid");
    await seeded.executor.execute(
      `INSERT INTO payments (
         id, order_id, currency, amount_minor, exchange_rate_minor_per_usd,
         payment_method_code, method_label_snapshot, reference, note, received_at,
         received_by, revision, idempotency_key, created_at, updated_at
       ) VALUES ('payment-1', ?, 'USD', 100, NULL, 'CASH_USD', 'Efectivo USD', NULL, NULL, ?, 'owner', 1, NULL, ?, ?)`,
      [paid.id, "2026-08-22T00:00:00.000Z", "2026-08-22T00:00:00.000Z", "2026-08-22T00:00:00.000Z"],
    );
    await expect(
      seeded.repository.remove(paid.id, paid.revision, "owner", "delete-paid"),
    ).rejects.toThrow(/pagos o recibos/);
  });

  it("busca pedidos por documento, cliente y contacto y devuelve el nombre snapshot", async () => {
    const { repository } = await seed();
    const order = await repository.create(
      {
        ...orderBase,
        customer_id: null,
        customer_name_snapshot: "Carlos Martínez",
        contact_phone_snapshot: "+584121234567",
        contact_email_snapshot: "carlos@example.com",
        document_snapshot: "V-12345678",
      },
      "owner",
      "order-search",
    );

    expect(await repository.list({ q: "carlos" })).toEqual([
      expect.objectContaining({ id: order.id, document_number: "00001" }),
    ]);
    expect(await repository.list({ q: "example.com" })).toHaveLength(1);
    expect(await repository.list({ q: "V-1234" })).toHaveLength(1);
    expect(await repository.list({ q: "missing" })).toEqual([]);
    expect((await repository.list({ q: "carlos" }))[0]).toMatchObject({
      customer_name_snapshot: "Carlos Martínez",
    });
  });

  it("convierte quote a pedido atómicamente, sin reescribir snapshots e idempotente", async () => {
    const { repository, quoteRepository } = await seed();
    const quote = await quoteRepository.create(quoteBase, "owner", "quote-for-order");
    const order = await repository.convertQuote(quote.id, "owner", "order-convert");
    expect(order).toMatchObject({ source_quote_id: quote.id, status: "pending" });
    expect(order.items[0]).toMatchObject({
      product_name_snapshot: "Producto Original",
      applied_unit_price_minor: 1200,
    });
    const converted = await quoteRepository.get(quote.id);
    expect(converted).toMatchObject({ status: "converted", converted_order_id: order.id });
    expect(converted?.items[0]).toMatchObject({ product_name_snapshot: "Producto Original" });

    const replay = await repository.convertQuote(quote.id, "owner", "order-convert-retry");
    expect(replay.id).toBe(order.id);
    expect((await repository.list()).length).toBe(1);
  });

  it("revierte pedido, secuencia y conversión si falla auditoría", async () => {
    const seeded = await seed();
    const quote = await seeded.quoteRepository.create(quoteBase, "owner", "quote-atomic");
    seeded.setFailure((sql) => sql.includes("INSERT INTO audit_log"));
    await expect(seeded.repository.convertQuote(quote.id, "owner", "order-atomic")).rejects.toThrow(
      "forced order failure",
    );
    expect(await seeded.quoteRepository.get(quote.id)).toMatchObject({
      status: "open",
      converted_order_id: null,
    });
    expect(await seeded.repository.list()).toEqual([]);
    expect(
      (
        await seeded.executor.execute(
          "SELECT next_value FROM document_sequences WHERE document_type = 'order'",
        )
      ).rows[0]?.next_value,
    ).toBe(1);
  });

  it("revierte secuencia completa ante UNIQUE concurrente de source_quote_id", async () => {
    const seeded = await seed();
    const quote = await seeded.quoteRepository.create(quoteBase, "owner", "quote-race");
    const racedExecutor: TursoExecutor = {
      execute: (sql, args = []) => seeded.executor.execute(sql, args),
      async transaction<T>(callback: (executor: TursoExecutor) => Promise<T>) {
        return seeded.executor.transaction!(async (transaction) =>
          callback({
            async execute(sql: string, args: readonly unknown[] = []) {
              if (sql.includes("INSERT INTO orders") && args[2] === quote.id) {
                throw new Error("UNIQUE constraint failed: orders.source_quote_id");
              }
              return transaction.execute(sql, args);
            },
          }),
        );
      },
    };
    const racedRepository = new OrderRepository(racedExecutor, seeded.clock);

    await expect(racedRepository.convertQuote(quote.id, "owner", "order-race")).rejects.toThrow(
      /cotizacion ya fue convertida/,
    );
    expect(
      (
        await seeded.executor.execute(
          "SELECT next_value FROM document_sequences WHERE document_type = 'order'",
        )
      ).rows[0]?.next_value,
    ).toBe(1);
  });

  it("rechaza secuencia de conversión fuera del rango seguro sin consumirla", async () => {
    const seeded = await seed();
    const quote = await seeded.quoteRepository.create(quoteBase, "owner", "quote-sequence-limit");
    await seeded.executor.execute(
      "UPDATE document_sequences SET next_value = ? WHERE document_type = 'order'",
      [Number.MAX_SAFE_INTEGER],
    );

    await expect(
      seeded.repository.convertQuote(quote.id, "owner", "order-sequence-limit"),
    ).rejects.toBeInstanceOf(OrderValidationError);
    expect(
      (
        await seeded.executor.execute(
          "SELECT next_value FROM document_sequences WHERE document_type = 'order'",
        )
      ).rows[0]?.next_value,
    ).toBe(Number.MAX_SAFE_INTEGER);
  });

  it("persiste replay concurrente idempotente y bloquea reutilización con otra quote", async () => {
    const seeded = await seed();
    const quote = await seeded.quoteRepository.create(quoteBase, "owner", "quote-replay");
    const rival = await seeded.repository.convertQuote(quote.id, "owner", "order-rival");
    await seeded.executor.execute(
      "UPDATE quotes SET status = 'open', converted_order_id = NULL WHERE id = ?",
      [quote.id],
    );
    const otherQuote = await seeded.quoteRepository.create(quoteBase, "owner", "quote-other");
    const racedExecutor: TursoExecutor = {
      execute: (sql, args = []) => seeded.executor.execute(sql, args),
      async transaction<T>(callback: (executor: TursoExecutor) => Promise<T>) {
        return seeded.executor.transaction!(async (transaction) =>
          callback({
            async execute(sql: string, args: readonly unknown[] = []) {
              if (sql.includes("INSERT INTO orders") && args[2] === quote.id) {
                throw new Error("UNIQUE constraint failed: orders.source_quote_id");
              }
              return transaction.execute(sql, args);
            },
          }),
        );
      },
    };
    const racedRepository = new OrderRepository(racedExecutor, seeded.clock);
    const key = "550e8400-e29b-41d4-a716-446655440099";

    const replay = await racedRepository.convertQuote(quote.id, "owner", "order-replay", key);
    expect(replay.id).toBe(rival.id);
    expect(
      (
        await seeded.executor.execute(
          "SELECT status, result_json FROM idempotency_keys WHERE scope = 'orders:convert' AND key = ?",
          [key],
        )
      ).rows[0],
    ).toMatchObject({ status: "completed" });
    await expect(
      racedRepository.convertQuote(otherQuote.id, "owner", "order-replay-other", key),
    ).rejects.toThrow(/idempotencia/);
  });
});
