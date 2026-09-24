import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { applyMigrations } from "./migrate";
import {
  DuplicateQuoteItemSortOrderError,
  QuoteNumberConflictError,
  QuoteRepository,
  QuoteValidationError,
} from "./quote-repository";
import { RevisionConflictError } from "./turso";
import type { TursoExecutor } from "./turso";

function sqliteExecutor(
  shouldFail?: (sql: string, args: readonly unknown[]) => boolean,
): TursoExecutor {
  const db = new DatabaseSync(":memory:");
  const execute = async (sql: string, args: readonly unknown[] = []) => {
    if (shouldFail?.(sql, args)) throw new Error("forced quote failure");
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

describe("QuoteRepository", () => {
  async function createRepository(shouldFail?: (sql: string, args: readonly unknown[]) => boolean) {
    const executor = sqliteExecutor(shouldFail);
    await applyMigrations(executor, loadMigrations());
    await executor.execute(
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
    await executor.execute(
      `INSERT INTO categories (id, name, slug, is_active, revision, created_at, updated_at)
       VALUES ('category-1', 'Carteleras', 'carteleras', 1, 1, ?, ?)`,
      ["2026-08-22T00:00:00.000Z", "2026-08-22T00:00:00.000Z"],
    );
    await executor.execute(
      `INSERT INTO products (
         id, category_id, name, slug, description, base_price_minor_usd,
         lead_time_basis, is_active, is_web_visible, revision, created_at, updated_at
       ) VALUES ('product-1', 'category-1', 'Producto Original', 'producto-original',
         'Descripcion Original', 1000, 'unspecified', 1, 1, 1, ?, ?)`,
      ["2026-08-22T00:00:00.000Z", "2026-08-22T00:00:00.000Z"],
    );
    await executor.execute(
      `INSERT INTO product_variants (
         id, product_id, sort_order, name, price_minor_usd, is_active
       ) VALUES ('variant-1', 'product-1', 0, 'Variante Original', 1200, 1)`,
    );
    await executor.execute(
      `INSERT INTO quantity_discounts (id, product_id, sort_order, minimum_quantity, amount_off_minor_usd, is_active)
       VALUES
         ('discount-1', 'product-1', 0, 1, 10, 1),
         ('discount-2', 'product-1', 1, 2, 50, 1),
         ('discount-inactive', 'product-1', 2, 3, 999, 0),
         ('discount-5', 'product-1', 3, 5, 80, 1)`,
    );
    let sequence = 0;
    const clock = {
      nowIso: () => "2026-08-22T00:00:00.000Z",
      uuid: () => `quote-${++sequence}`,
    };
    return {
      executor,
      clock,
      repository: new QuoteRepository(executor, clock),
    };
  }

  const base = {
    currency: "USD" as const,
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
    items: [
      {
        sort_order: 0,
        product_id: "product-1",
        product_variant_id: "variant-1",
        quantity: 2,
        quantity_discount_per_unit_minor: 50,
        manual_line_discount_minor: 20,
        is_custom: false,
      },
    ],
  };
  const baseItem = base.items[0]!;

  it("crea quote, consume numero, persiste componentes, evento y auditoria", async () => {
    const { executor, repository } = await createRepository();

    const created = await repository.create(base, "owner", "quote-create");

    expect(created.document_number).toBe("00001");
    expect(created.revision).toBe(1);
    expect(created.items[0]).toMatchObject({
      product_name_snapshot: "Producto Original",
      variant_name_snapshot: "Variante Original",
      applied_unit_price_minor: 1200,
      quantity_discount_total_minor: 100,
      manual_line_discount_total_minor: 20,
    });
    expect(created.total_minor).toBeGreaterThanOrEqual(0);
    const events = await executor.execute(
      "SELECT event_type, actor, request_id FROM quote_events WHERE quote_id = ?",
      [created.id],
    );
    expect(events.rows).toEqual([
      { event_type: "created", actor: "owner", request_id: "quote-create" },
    ]);
    const audit = await executor.execute(
      "SELECT entity_type, entity_id, action, request_id, meta FROM audit_log WHERE entity_id = ?",
      [created.id],
    );
    expect(audit.rows[0]).toMatchObject({
      entity_type: "quotes",
      action: "create",
      request_id: "quote-create",
    });
    expect(audit.rows[0]?.meta).not.toContain("Cliente Original");
    const history = await executor.execute(
      "SELECT document_number, change_type, actor, request_id FROM quote_number_history WHERE quote_id = ?",
      [created.id],
    );
    expect(history.rows).toEqual([
      {
        document_number: "00001",
        change_type: "issued",
        actor: "owner",
        request_id: "quote-create",
      },
    ]);
  });

  it("mantiene snapshots al leer aunque cambien customer y producto", async () => {
    const { executor, repository } = await createRepository();
    const created = await repository.create(base, "owner", "quote-snapshot");

    await executor.execute(
      "UPDATE customers SET name = ?, phone = ?, email = ?, address = ? WHERE id = ?",
      ["Cliente Cambiado", "+58000000000", "nuevo@example.com", "Calle Nueva", "customer-1"],
    );
    await executor.execute("UPDATE products SET name = ?, description = ? WHERE id = ?", [
      "Producto Cambiado",
      "Descripcion Nueva",
      "product-1",
    ]);
    await executor.execute(
      "UPDATE product_variants SET name = ?, price_minor_usd = ? WHERE id = ?",
      ["Variante Cambiada", 9000, "variant-1"],
    );

    const read = await repository.get(created.id);
    expect(read).toMatchObject({
      customer_name_snapshot: "Cliente Original",
      address_snapshot: "Calle Original",
    });
    expect(read?.items[0]).toMatchObject({
      product_name_snapshot: "Producto Original",
      applied_unit_price_minor: 1200,
    });
  });

  it("resuelve server-side el mayor descuento activo e ignora el payload manipulador", async () => {
    const { repository } = await createRepository();
    const five = await repository.create(
      { ...base, items: [{ ...baseItem, quantity: 5, quantity_discount_per_unit_minor: 9999 }] },
      "owner",
      "quote-discount-five",
    );
    expect(five.items[0]?.quantity_discount_per_unit_minor).toBe(80);

    const three = await repository.create(
      { ...base, items: [{ ...baseItem, quantity: 3, quantity_discount_per_unit_minor: 9999 }] },
      "owner",
      "quote-discount-inactive",
    );
    expect(three.items[0]?.quantity_discount_per_unit_minor).toBe(50);
  });

  it("rechaza una variante enlazada inactiva", async () => {
    const { executor, repository } = await createRepository();
    await executor.execute("UPDATE product_variants SET is_active = 0 WHERE id = ?", ["variant-1"]);
    await expect(repository.create(base, "owner", "quote-inactive-variant")).rejects.toThrow(
      /variante/,
    );
  });

  it("reproduce idempotencia y conflicto de payload sin avanzar numero", async () => {
    const { executor, repository } = await createRepository();
    const key = "550e8400-e29b-41d4-a716-446655440000";
    const first = await repository.create(base, "owner", "quote-idem", key);
    const replay = await repository.create(base, "owner", "quote-idem", key);
    expect(replay.id).toBe(first.id);
    await expect(
      repository.create({ ...base, customer_name_snapshot: "Otro" }, "owner", "quote-idem", key),
    ).rejects.toThrow("idempotencia");
    const next = await repository.create({ ...base, customer_id: null }, "owner", "quote-next");
    expect(next.document_number).toBe("00002");
    const sequence = await executor.execute(
      "SELECT next_value FROM document_sequences WHERE document_type = 'quote'",
    );
    expect(Number(sequence.rows[0]?.next_value)).toBe(3);
  });

  it("revierte numero y quote si falla auditoria", async () => {
    const failing = await createRepository((sql) => sql.includes("INSERT INTO audit_log"));
    await expect(failing.repository.create(base, "owner", "quote-rollback")).rejects.toThrow(
      "forced quote failure",
    );
    const sequence = await failing.executor.execute(
      "SELECT next_value FROM document_sequences WHERE document_type = 'quote'",
    );
    expect(Number(sequence.rows[0]?.next_value)).toBe(1);
    const healthy = await createRepository();
    expect(
      (await healthy.repository.create(base, "owner", "quote-after-rollback")).document_number,
    ).toBe("00001");
  });

  it("rechaza contacto, item duplicado y variante ajena", async () => {
    const { repository } = await createRepository();
    await expect(
      repository.create(
        {
          ...base,
          customer_id: null,
          customer_name_snapshot: "",
          contact_phone_snapshot: null,
          contact_email_snapshot: null,
        },
        "owner",
        "quote-contact",
      ),
    ).rejects.toBeInstanceOf(QuoteValidationError);
    await expect(
      repository.create({ ...base, items: [baseItem, { ...baseItem }] }, "owner", "quote-sort"),
    ).rejects.toBeInstanceOf(DuplicateQuoteItemSortOrderError);
    await expect(
      repository.create(
        { ...base, items: [{ ...baseItem, product_variant_id: "missing" }] },
        "owner",
        "quote-variant",
      ),
    ).rejects.toThrow(/variante/);
  });

  it("crea una cotizacion sin identidad comercial y conserva null al reabrir", async () => {
    const { repository } = await createRepository();
    const quote = await repository.create(
      {
        ...base,
        customer_id: null,
        customer_name_snapshot: null,
        contact_phone_snapshot: null,
        contact_email_snapshot: null,
        document_snapshot: null,
        address_snapshot: null,
      },
      "owner",
      "quote-no-identity",
    );

    expect(quote).toMatchObject({
      customer_id: null,
      customer_name_snapshot: null,
      contact_phone_snapshot: null,
      contact_email_snapshot: null,
      status: "open",
    });
    await expect(repository.get(quote.id)).resolves.toMatchObject({
      customer_id: null,
      customer_name_snapshot: null,
    });
  });

  it("acepta un cliente existente aunque su ficha no tenga telefono ni email", async () => {
    const { executor, repository } = await createRepository();
    await executor.execute("UPDATE customers SET phone = NULL, email = NULL WHERE id = ?", [
      "customer-1",
    ]);

    const quote = await repository.create({ ...base }, "owner", "quote-customer-without-contact");

    expect(quote).toMatchObject({
      customer_id: "customer-1",
      customer_name_snapshot: "Cliente Original",
      contact_phone_snapshot: null,
      contact_email_snapshot: null,
    });
  });

  it("filtra cotizaciones por cliente sin exponer cotizaciones sin cliente", async () => {
    const { repository } = await createRepository();
    const customerQuote = await repository.create(base, "owner", "quote-customer-filter");
    await repository.create(
      {
        ...base,
        customer_id: null,
        customer_name_snapshot: "Cotizacion sin cliente",
      },
      "owner",
      "quote-no-customer-filter",
    );

    expect(await repository.list({ customer_id: "customer-1" })).toEqual([
      expect.objectContaining({ id: customerQuote.id }),
    ]);
    expect(await repository.list({ customer_id: "customer-missing" })).toEqual([]);
  });

  it("actualiza open con revision, revierte items si falla y bloquea revision obsoleta", async () => {
    const failing = await createRepository(
      (sql, args) => sql.includes("INSERT INTO quote_events") && args.includes("edited"),
    );
    const created = await failing.repository.create(base, "owner", "quote-update-seed");
    await expect(
      failing.repository.update(
        created.id,
        { ...base, notes: "No debe persistir" },
        created.revision,
        "owner",
        "quote-update-fail",
      ),
    ).rejects.toThrow("forced quote failure");
    expect((await failing.repository.get(created.id))?.revision).toBe(1);

    const { repository } = await createRepository();
    const seeded = await repository.create(base, "owner", "quote-update");
    const updated = await repository.update(
      seeded.id,
      { ...base, general_discount_minor: 0 },
      seeded.revision,
      "owner",
      "quote-update-ok",
    );
    expect(updated.revision).toBe(2);
    await expect(
      repository.update(seeded.id, base, seeded.revision, "owner", "quote-stale"),
    ).rejects.toBeInstanceOf(RevisionConflictError);
  });

  it("aplica transiciones validas y rechaza cambios sobre converted", async () => {
    const { repository } = await createRepository();
    const created = await repository.create(base, "owner", "quote-transition");
    const closed = await repository.close(
      created.id,
      created.revision,
      "No concretada",
      "owner",
      "quote-close",
    );
    expect(closed.status).toBe("closed");
    const reopened = await repository.reopen(created.id, closed.revision, "owner", "quote-reopen");
    expect(reopened.status).toBe("open");
    const converted = await repository.markConverted(
      reopened.id,
      reopened.revision,
      "order-1",
      "owner",
      "quote-convert",
    );
    expect(converted.status).toBe("converted");
    await expect(
      repository.close(converted.id, converted.revision, undefined, "owner", "quote-invalid"),
    ).rejects.toThrow(/transicion/);
    await expect(
      repository.update(converted.id, base, converted.revision, "owner", "quote-invalid-update"),
    ).rejects.toThrow(/convertida/);
    await expect(
      repository.markConverted(
        converted.id,
        converted.revision,
        "order-1",
        "owner",
        "quote-duplicate-convert",
      ),
    ).rejects.toThrow(/transicion/);
  });

  it("aplica invariantes SQL de closed_at y converted_order_id", async () => {
    const { executor, repository } = await createRepository();
    const created = await repository.create(base, "owner", "quote-state-checks");
    await expect(
      executor.execute("UPDATE quotes SET status = 'closed', closed_at = NULL WHERE id = ?", [
        created.id,
      ]),
    ).rejects.toThrow(/CHECK/);
    await expect(
      executor.execute(
        "UPDATE quotes SET status = 'closed', closed_at = ?, converted_order_id = NULL WHERE id = ?",
        ["2026-08-22T00:00:00.000Z", created.id],
      ),
    ).resolves.toBeDefined();
    await expect(
      executor.execute("UPDATE quotes SET status = 'open', closed_at = ? WHERE id = ?", [
        "2026-08-22T00:00:00.000Z",
        created.id,
      ]),
    ).rejects.toThrow(/CHECK/);
    await expect(
      executor.execute(
        "UPDATE quotes SET status = 'converted', converted_order_id = NULL, closed_at = NULL WHERE id = ?",
        [created.id],
      ),
    ).rejects.toThrow(/CHECK/);
    await expect(
      executor.execute("UPDATE quotes SET status = 'open', converted_order_id = ? WHERE id = ?", [
        "order-orphan",
        created.id,
      ]),
    ).rejects.toThrow(/CHECK/);
  });

  it("mapea a conflicto de dominio un UNIQUE tardio de converted_order_id", async () => {
    const seed = await createRepository();
    const first = await seed.repository.create(base, "owner", "quote-race-first");
    const second = await seed.repository.create(base, "owner", "quote-race-second");
    const racedExecutor: TursoExecutor = {
      execute: (sql, args = []) => seed.executor.execute(sql, args),
      async transaction<T>(callback: (executor: TursoExecutor) => Promise<T>) {
        return seed.executor.transaction!(async (transaction) =>
          callback({
            async execute(sql: string, args: readonly unknown[] = []) {
              if (sql.startsWith("SELECT id FROM quotes WHERE converted_order_id")) {
                return { rows: [], rowsAffected: 0 };
              }
              if (sql.startsWith("UPDATE quotes SET status = 'converted'")) {
                await transaction.execute(
                  "UPDATE quotes SET status = 'converted', converted_order_id = ?, closed_at = NULL WHERE id = ?",
                  ["order-race", first.id],
                );
              }
              return transaction.execute(sql, args);
            },
          }),
        );
      },
    };
    const racedRepository = new QuoteRepository(racedExecutor, seed.clock);
    await expect(
      racedRepository.markConverted(
        second.id,
        second.revision,
        "order-race",
        "owner",
        "quote-race-late",
      ),
    ).rejects.toThrow("pedido ya esta vinculado");
  });

  it("get ausente y list resumen exponen el nombre snapshot, no los contactos", async () => {
    const { repository } = await createRepository();
    expect(await repository.get("missing")).toBeUndefined();
    expect(await repository.list()).toEqual([]);
    const created = await repository.create(base, "owner", "quote-list");
    const list = await repository.list();
    expect(list[0]).toMatchObject({ id: created.id, document_number: "00001", status: "open" });
    expect(list[0]).toMatchObject({ customer_name_snapshot: "Cliente Original" });
  });

  it("busca cotizaciones por documento, cliente y contacto", async () => {
    const { repository } = await createRepository();
    const quote = await repository.create(
      {
        ...base,
        customer_id: null,
        customer_name_snapshot: "Ana Torres",
        contact_phone_snapshot: "+584121234567",
        contact_email_snapshot: "ana@example.com",
        document_snapshot: "J-98765432",
      },
      "owner",
      "quote-search",
    );

    expect(await repository.list({ q: "ana" })).toEqual([
      expect.objectContaining({ id: quote.id, document_number: "00001" }),
    ]);
    expect(await repository.list({ q: "example.com" })).toHaveLength(1);
    expect(await repository.list({ q: "J-9876" })).toHaveLength(1);
    expect(await repository.list({ q: "missing" })).toEqual([]);
  });

  it("filtra en Turso por created_at sin ocultar cotizaciones antiguas en memoria", async () => {
    const { executor, repository } = await createRepository();
    const recent = await repository.create(base, "owner", "quote-recent");
    const older = await repository.create(
      { ...base, customer_id: null, customer_name_snapshot: "Cliente anterior" },
      "owner",
      "quote-older",
    );
    await executor.execute("UPDATE quotes SET created_at = ? WHERE id = ?", [
      "2026-07-20T00:00:00.000Z",
      older.id,
    ]);
    await executor.execute("UPDATE quotes SET created_at = ? WHERE id = ?", [
      "2026-08-22T00:00:00.000Z",
      recent.id,
    ]);

    await expect(repository.list({ created_from: "2026-08-01T00:00:00.000Z" })).resolves.toEqual([
      expect.objectContaining({ id: recent.id }),
    ]);
    await expect(repository.list()).resolves.toEqual([
      expect.objectContaining({ id: recent.id }),
      expect.objectContaining({ id: older.id }),
    ]);
  });

  it("renumera de forma transaccional, conserva historial y actualiza el replay web", async () => {
    const { executor, repository } = await createRepository();
    const created = await repository.create(base, "owner", "quote-renumber-create");
    await executor.execute(
      `INSERT INTO public_quote_duplicate_guards
         (visitor_hash, fingerprint_hash, quote_id, result_json, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        "v".repeat(64),
        "f".repeat(64),
        created.id,
        JSON.stringify({ reference: created.document_number, total_minor: created.total_minor }),
        "2026-08-22T00:00:00.000Z",
        "2026-08-22T00:10:00.000Z",
      ],
    );

    const advanced = await repository.renumber(
      created.id,
      created.revision,
      42,
      "Corrección del consecutivo",
      "owner",
      "quote-renumber-42",
    );

    expect(advanced).toMatchObject({
      id: created.id,
      document_number: "00042",
      revision: 2,
      status: "open",
    });
    const advancedSequence = await executor.execute(
      "SELECT next_value FROM document_sequences WHERE document_type = 'quote'",
    );
    expect(advancedSequence.rows[0]).toMatchObject({ next_value: 43 });

    const replayGuard = await executor.execute(
      "SELECT result_json FROM public_quote_duplicate_guards WHERE quote_id = ?",
      [created.id],
    );
    expect(JSON.parse(String(replayGuard.rows[0]?.result_json))).toMatchObject({
      reference: "00042",
      total_minor: created.total_minor,
    });

    const lowered = await repository.renumber(
      created.id,
      advanced.revision,
      7,
      "Ajuste al número externo",
      "owner",
      "quote-renumber-7",
    );
    expect(lowered.document_number).toBe("00007");
    const retainedSequence = await executor.execute(
      "SELECT next_value FROM document_sequences WHERE document_type = 'quote'",
    );
    expect(retainedSequence.rows[0]).toMatchObject({ next_value: 43 });

    const history = await executor.execute(
      "SELECT document_number, change_type, reason, actor, request_id FROM quote_number_history WHERE quote_id = ? ORDER BY assigned_at ASC, id ASC",
      [created.id],
    );
    expect(history.rows).toEqual([
      {
        document_number: "00001",
        change_type: "issued",
        reason: "Emisión inicial de cotización",
        actor: "owner",
        request_id: "quote-renumber-create",
      },
      {
        document_number: "00042",
        change_type: "renumbered",
        reason: "Corrección del consecutivo",
        actor: "owner",
        request_id: "quote-renumber-42",
      },
      {
        document_number: "00007",
        change_type: "renumbered",
        reason: "Ajuste al número externo",
        actor: "owner",
        request_id: "quote-renumber-7",
      },
    ]);

    const audit = await executor.execute(
      "SELECT action, request_id, meta FROM audit_log WHERE entity_id = ? ORDER BY occurred_at ASC, id ASC",
      [created.id],
    );
    const renumberAudit = audit.rows.find(
      (row) => row.action === "renumber" && row.request_id === "quote-renumber-42",
    );
    expect(renumberAudit).toMatchObject({ action: "renumber", request_id: "quote-renumber-42" });
    expect(JSON.parse(String(renumberAudit?.meta))).toMatchObject({
      event: "renumbered",
      old_document_number: "00001",
      new_document_number: "00042",
      reason: "Corrección del consecutivo",
    });

    await expect(
      repository.renumber(
        created.id,
        lowered.revision,
        1,
        "Intento de reutilizar número",
        "owner",
        "quote-renumber-reused",
      ),
    ).rejects.toBeInstanceOf(QuoteNumberConflictError);

    await executor.execute(
      "UPDATE quotes SET status = 'converted', converted_order_id = ? WHERE id = ?",
      ["order-unchanged", created.id],
    );
    const converted = await repository.renumber(
      created.id,
      lowered.revision,
      8,
      "Corrección posterior a conversión",
      "owner",
      "quote-renumber-converted",
    );
    expect(converted).toMatchObject({
      document_number: "00008",
      status: "converted",
      converted_order_id: "order-unchanged",
    });

    await executor.execute("DELETE FROM quotes WHERE id = ?", [created.id]);
    const recreated = await repository.create(base, "owner", "quote-after-delete");
    expect(recreated.document_number).toBe("00043");
    await expect(
      repository.renumber(
        recreated.id,
        recreated.revision,
        1,
        "No reutilizar un número histórico",
        "owner",
        "quote-history-after-delete",
      ),
    ).rejects.toBeInstanceOf(QuoteNumberConflictError);
  });
});
