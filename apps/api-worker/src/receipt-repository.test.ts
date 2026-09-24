import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { applyMigrations } from "./migrate";
import { ReceiptRepository } from "./receipt-repository";
import type { TursoClock, TursoExecutor } from "./turso";

function sqliteExecutor(): TursoExecutor {
  const db = new DatabaseSync(":memory:");
  let transactionTail = Promise.resolve();
  const execute = async (sql: string, args: readonly unknown[] = []) => {
    const normalized = sql.trimStart().toUpperCase();
    if (normalized.startsWith("SELECT")) {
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
      let release: () => void = () => undefined;
      const lock = new Promise<void>((resolve) => {
        release = resolve;
      });
      const previous = transactionTail;
      transactionTail = transactionTail.then(() => lock);
      await previous;
      db.exec("BEGIN");
      try {
        const result = await callback(transactionExecutor);
        db.exec("COMMIT");
        return result;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      } finally {
        release();
      }
    },
  };
}

function loadMigrations() {
  const directory = fileURLToPath(new URL("../turso/migrations", import.meta.url));
  return readdirSync(directory)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => ({
      version: name.split("_")[0] ?? "",
      sql: readFileSync(path.join(directory, name), "utf8"),
    }));
}

async function setup() {
  const executor = sqliteExecutor();
  await applyMigrations(executor, loadMigrations());
  let sequence = 0;
  let timeSequence = 0;
  const clock: TursoClock = {
    nowIso: () => `2026-08-26T00:00:00.${String(timeSequence++).padStart(3, "0")}Z`,
    uuid: () => `receipt-record-${++sequence}`,
  };
  await executor.execute(
    `INSERT INTO orders (
       id, document_number, status, cut_requested, customer_name_snapshot,
       contact_phone_snapshot, contact_email_snapshot, document_snapshot,
       address_snapshot, currency, business_date, items_subtotal_minor,
       general_discount_minor, tax_enabled, tax_rate_basis_points, tax_minor,
       total_minor, paid_minor, balance_minor, revision, created_by, updated_by,
       created_at, updated_at
     ) VALUES (?, ?, 'pending', 0, ?, ?, ?, ?, ?, 'USD', ?, ?, ?, ?, ?, ?, ?, ?, ?, 1,
       'owner', 'owner', ?, ?)`,
    [
      "order-1",
      "00042",
      "Cliente Original",
      "+584121234567",
      "cliente@example.com",
      "J-12345678-9",
      "Calle Original",
      "2026-08-26",
      1500,
      100,
      0,
      1600,
      100,
      1500,
      0,
      1500,
      "2026-08-26T00:00:00.000Z",
      "2026-08-26T00:00:00.000Z",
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
     ) VALUES (?, ?, 0, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    [
      "order-item-1",
      "order-1",
      "Carteleras",
      "Producto Original",
      "Grande",
      "Descripción original",
      2,
      800,
      800,
      20,
      1600,
      40,
      20,
      100,
      1440,
      0,
      1440,
      "2026-08-26T00:00:00.000Z",
    ],
  );
  return { executor, clock, repository: new ReceiptRepository(executor, clock) };
}

describe("ReceiptRepository", () => {
  it("emite un snapshot numerado e idempotente sin depender del catálogo actual", async () => {
    const { executor, repository } = await setup();
    const first = await repository.create(
      "order-1",
      {},
      "owner",
      "receipt-create-1",
      "11111111-1111-4111-8111-111111111111",
    );

    expect(first).toMatchObject({
      document_number: "00001",
      order_document_number: "00042",
      customer_name_snapshot: "Cliente Original",
      document_snapshot: "J-12345678-9",
      address_snapshot: "Calle Original",
      items_subtotal_minor: 1500,
      general_discount_minor: 100,
      total_minor: 1500,
      paid_minor: 0,
      balance_minor: 1500,
      supersedes_receipt_id: null,
    });
    expect(first.items).toEqual([
      expect.objectContaining({
        sort_order: 0,
        product_name_snapshot: "Producto Original",
        quantity: 2,
        unit_price_minor: 800,
        discount_minor: 160,
        line_total_minor: 1440,
      }),
    ]);
    expect(
      (
        await executor.execute(
          "SELECT next_value FROM document_sequences WHERE document_type = 'receipt'",
        )
      ).rows[0]?.next_value,
    ).toBe(2);

    await executor.execute(
      "UPDATE orders SET customer_name_snapshot = ?, address_snapshot = ?, updated_at = ? WHERE id = ?",
      ["Cliente Cambiado", "Calle Nueva", "2026-08-26T00:01:00.000Z", "order-1"],
    );
    await executor.execute("UPDATE order_items SET product_name_snapshot = ? WHERE id = ?", [
      "Producto Cambiado",
      "order-item-1",
    ]);

    const latest = await repository.getLatest("order-1");
    expect(latest).toMatchObject({
      id: first.id,
      customer_name_snapshot: "Cliente Original",
      address_snapshot: "Calle Original",
    });
    expect(latest?.items[0]).toMatchObject({ product_name_snapshot: "Producto Original" });

    const replay = await repository.create(
      "order-1",
      {},
      "owner",
      "receipt-create-replay",
      "11111111-1111-4111-8111-111111111111",
    );
    expect(replay).toEqual(first);

    const second = await repository.create(
      "order-1",
      {},
      "owner",
      "receipt-create-2",
      "22222222-2222-4222-8222-222222222222",
    );
    expect(second).toMatchObject({
      document_number: "00002",
      customer_name_snapshot: "Cliente Cambiado",
      address_snapshot: "Calle Nueva",
      supersedes_receipt_id: first.id,
    });
    expect(second.items[0]).toMatchObject({ product_name_snapshot: "Producto Cambiado" });
    expect(
      (
        await executor.execute(
          "SELECT action FROM audit_log WHERE entity_type = 'receipt' ORDER BY occurred_at, id",
        )
      ).rows,
    ).toHaveLength(2);
  });

  it("encadena supersedes_receipt_id al recibo anterior del mismo pedido", async () => {
    const { repository } = await setup();
    const first = await repository.create("order-1", {}, "owner", "receipt-chain-1");
    const second = await repository.create("order-1", {}, "owner", "receipt-chain-2");
    const third = await repository.create("order-1", {}, "owner", "receipt-chain-3");

    expect(first.supersedes_receipt_id).toBeNull();
    expect(second.supersedes_receipt_id).toBe(first.id);
    expect(third.supersedes_receipt_id).toBe(second.id);
  });

  it("rechaza pedidos sin líneas y pagos que pertenezcan a otro pedido", async () => {
    const { executor, repository } = await setup();
    await executor.execute(
      `INSERT INTO orders (
         id, document_number, status, cut_requested, customer_name_snapshot,
         currency, business_date, items_subtotal_minor, general_discount_minor,
         tax_enabled, tax_rate_basis_points, tax_minor, total_minor, paid_minor,
         balance_minor, revision, created_by, updated_by, created_at, updated_at
       ) VALUES ('order-empty', '00043', 'pending', 0, 'Sin líneas', 'USD',
         '2026-08-26', 0, 0, 0, 0, 0, 0, 0, 0, 1, 'owner', 'owner', ?, ?)`,
      ["2026-08-26T00:00:00.000Z", "2026-08-26T00:00:00.000Z"],
    );
    await expect(repository.create("order-empty", {}, "owner", "receipt-empty")).rejects.toThrow(
      "pedido no tiene productos",
    );

    await expect(
      repository.create(
        "order-1",
        { generated_for_payment_id: "missing-payment" },
        "owner",
        "receipt-payment",
      ),
    ).rejects.toThrow("no pertenece al pedido");
  });

  it("emite recibos sin identidad comercial sin fabricar un nombre", async () => {
    const { executor, repository } = await setup();
    await executor.execute(
      `UPDATE orders SET customer_id = NULL, customer_name_snapshot = NULL,
         contact_phone_snapshot = NULL, contact_email_snapshot = NULL,
         document_snapshot = NULL, address_snapshot = NULL WHERE id = ?`,
      ["order-1"],
    );

    const receipt = await repository.create("order-1", {}, "owner", "receipt-no-identity");
    expect(receipt).toMatchObject({
      customer_id: null,
      customer_name_snapshot: null,
      contact_phone_snapshot: null,
      contact_email_snapshot: null,
    });
  });
});
