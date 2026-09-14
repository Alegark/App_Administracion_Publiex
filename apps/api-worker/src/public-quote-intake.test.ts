import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { applyMigrations } from "./migrate";
import { createPublicQuoteIntake } from "./public-quote-intake";
import { TursoUnavailableError, type TursoExecutor } from "./turso";

function sqliteExecutor(): TursoExecutor {
  const db = new DatabaseSync(":memory:");
  let transactionTail: Promise<void> = Promise.resolve();
  const execute = async (sql: string, args: readonly unknown[] = []) => {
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
      const run = transactionTail.then(async () => {
        db.exec("BEGIN");
        try {
          const result = await callback(transactionExecutor);
          db.exec("COMMIT");
          return result;
        } catch (error) {
          db.exec("ROLLBACK");
          throw error;
        }
      });
      transactionTail = run.then(
        () => undefined,
        () => undefined,
      );
      return run;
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

async function fixture() {
  const executor = sqliteExecutor();
  await applyMigrations(executor, loadMigrations());
  await executor.execute(
    `INSERT INTO categories (id, name, slug, is_active, revision, created_at, updated_at)
     VALUES ('category-1', 'Carteleras', 'carteleras', 1, 1, ?, ?)`,
    ["2026-09-11T00:00:00.000Z", "2026-09-11T00:00:00.000Z"],
  );
  await executor.execute(
    `INSERT INTO products (
       id, category_id, name, slug, description, base_price_minor_usd,
       lead_time_basis, is_active, is_web_visible, revision, created_at, updated_at
     ) VALUES ('product-1', 'category-1', 'Producto público', 'producto-publico',
       'Descripción', 1000, 'unspecified', 1, 1, 1, ?, ?)`,
    ["2026-09-11T00:00:00.000Z", "2026-09-11T00:00:00.000Z"],
  );
  await executor.execute(
    `INSERT INTO product_variants (
       id, product_id, sort_order, name, price_minor_usd, is_active
     ) VALUES ('variant-1', 'product-1', 0, 'Estándar', 1200, 1)`,
  );
  await executor.execute(
    `INSERT INTO products (
       id, category_id, name, slug, description, base_price_minor_usd,
       lead_time_basis, is_active, is_web_visible, revision, created_at, updated_at
     ) VALUES ('product-2', 'category-1', 'Producto alterno', 'producto-alterno',
       'Descripción alterna', 700, 'unspecified', 1, 1, 1, ?, ?)`,
    ["2026-09-11T00:00:00.000Z", "2026-09-11T00:00:00.000Z"],
  );
  await executor.execute(
    `INSERT INTO product_variants (
       id, product_id, sort_order, name, price_minor_usd, is_active
     ) VALUES ('variant-2', 'product-2', 0, 'Única', 700, 1)`,
  );
  await executor.execute(
    `INSERT INTO quantity_discounts (
       id, product_id, sort_order, minimum_quantity, amount_off_minor_usd, is_active
     ) VALUES ('discount-1', 'product-1', 0, 2, 50, 1)`,
  );
  let sequence = 0;
  let now = "2026-09-11T12:00:00.000Z";
  const clock = {
    nowIso: () => now,
    uuid: () => `public-${++sequence}`,
  };
  return {
    executor,
    clock,
    intake: createPublicQuoteIntake({ executor, clock }),
    setNow: (value: string) => {
      now = value;
    },
  };
}

const guard = (digit: string, challengeVerified?: boolean) => ({
  visitorHash: digit.repeat(64),
  ...(challengeVerified === undefined ? {} : { challengeVerified }),
});

const deviceGuard = (digit: string, challengeVerified: boolean) => ({
  deviceHash: digit.repeat(64),
  challengeVerified,
});

const request = (expectedTotalMinor = 2300) => ({
  version: 1 as const,
  items: [{ productId: "product-1", variantId: "variant-1", quantity: 2 }],
  needsInvoice: false,
  displayCurrency: "USD" as const,
  expectedTotalMinor,
});

const customRequest = (input: {
  readonly productId?: string;
  readonly variantId?: string | null;
  readonly quantity?: number;
  readonly needsInvoice?: boolean;
  readonly expectedTotalMinor: number;
}) => ({
  version: 1 as const,
  items: [
    {
      productId: input.productId ?? "product-1",
      variantId: input.variantId === undefined ? "variant-1" : input.variantId,
      quantity: input.quantity ?? 2,
    },
  ],
  needsInvoice: input.needsInvoice ?? false,
  displayCurrency: "USD" as const,
  expectedTotalMinor: input.expectedTotalMinor,
});

describe("public quote intake", () => {
  it("creates a web quote without customer data and replays the public snapshot", async () => {
    const { executor, intake } = await fixture();
    const key = "550e8400-e29b-41d4-a716-446655440000";

    const first = await intake.createFromCart(request(), key);
    const replay = await intake.createFromCart(request(), key);

    expect(first).toMatchObject({
      reference: "00001",
      totalMinor: 2300,
      displayCurrency: "USD",
      replayed: false,
    });
    expect(replay).toEqual({ ...first, replayed: true });
    const quotes = await executor.execute("SELECT source, customer_id, created_by FROM quotes");
    expect(quotes.rows).toEqual([
      { source: "web", customer_id: null, created_by: "system:public-web" },
    ]);
    const usage = await executor.execute(
      "SELECT business_date, creation_count FROM public_quote_daily_usage",
    );
    expect(usage.rows).toEqual([{ business_date: "2026-09-11", creation_count: 1 }]);
    const sequence = await executor.execute(
      "SELECT next_value FROM document_sequences WHERE document_type = 'quote'",
    );
    expect(sequence.rows[0]?.next_value).toBe(2);
  });

  it("rejects a changed price before consuming the quote sequence", async () => {
    const { executor, intake } = await fixture();

    await expect(
      intake.createFromCart(request(9999), "550e8400-e29b-41d4-a716-446655440001"),
    ).rejects.toMatchObject({
      code: "PUBLIC_QUOTE_PRICE_CHANGED",
    });
    const quotes = await executor.execute("SELECT COUNT(*) AS count FROM quotes");
    expect(quotes.rows[0]?.count).toBe(0);
    const sequence = await executor.execute(
      "SELECT next_value FROM document_sequences WHERE document_type = 'quote'",
    );
    expect(sequence.rows[0]?.next_value).toBe(1);
    const usage = await executor.execute("SELECT COUNT(*) AS count FROM public_quote_daily_usage");
    expect(usage.rows[0]?.count).toBe(0);
  });

  it("rejects a new creation at the daily limit without writing a quote", async () => {
    const { executor, intake } = await fixture();
    await executor.execute(
      `INSERT INTO public_quote_daily_usage (business_date, creation_count, updated_at)
       VALUES ('2026-09-11', 100, '2026-09-11T11:59:00.000Z')`,
    );

    await expect(
      intake.createFromCart(request(), "550e8400-e29b-41d4-a716-446655440006"),
    ).rejects.toMatchObject({ code: "PUBLIC_QUOTE_RATE_LIMITED" });
    const quotes = await executor.execute("SELECT COUNT(*) AS count FROM quotes");
    expect(quotes.rows[0]?.count).toBe(0);
    const usage = await executor.execute(
      "SELECT creation_count FROM public_quote_daily_usage WHERE business_date = '2026-09-11'",
    );
    expect(usage.rows[0]?.creation_count).toBe(100);
  });

  it("rolls back the daily slot when persistence fails after reservation", async () => {
    const { executor, intake } = await fixture();
    await executor.execute("DELETE FROM document_sequences WHERE document_type = 'quote'");

    await expect(
      intake.createFromCart(request(), "550e8400-e29b-41d4-a716-446655440007"),
    ).rejects.toBeInstanceOf(TursoUnavailableError);
    const usage = await executor.execute("SELECT COUNT(*) AS count FROM public_quote_daily_usage");
    expect(usage.rows[0]?.count).toBe(0);
    const idempotency = await executor.execute("SELECT COUNT(*) AS count FROM idempotency_keys");
    expect(idempotency.rows[0]?.count).toBe(0);
  });

  it("rejects identity injection and keeps the request scope strict", async () => {
    const { intake } = await fixture();
    await expect(
      intake.createFromCart(
        { ...request(), customer_id: "customer-1" },
        "550e8400-e29b-41d4-a716-446655440002",
      ),
    ).rejects.toMatchObject({ code: "PUBLIC_QUOTE_INVALID_REQUEST" });
  });

  it("rejects hidden catalog items without consuming a sequence", async () => {
    const { executor, intake } = await fixture();
    await executor.execute("UPDATE products SET is_web_visible = 0 WHERE id = 'product-1'");
    await expect(
      intake.createFromCart(request(), "550e8400-e29b-41d4-a716-446655440004"),
    ).rejects.toMatchObject({ code: "PUBLIC_QUOTE_PRODUCT_UNAVAILABLE" });
    const sequence = await executor.execute(
      "SELECT next_value FROM document_sequences WHERE document_type = 'quote'",
    );
    expect(sequence.rows[0]?.next_value).toBe(1);
  });

  it("accepts a visible made-to-order product without treating zero stock as unavailable", async () => {
    const { executor, intake } = await fixture();
    await executor.execute("UPDATE products SET web_available_quantity = 0 WHERE id = 'product-1'");

    const created = await intake.createFromCart(request(), "550e8400-e29b-41d4-a716-446655440008");

    expect(created).toMatchObject({
      reference: "00001",
      totalMinor: 2300,
      replayed: false,
    });
  });

  it("maps a reused key with a different cart to a public conflict", async () => {
    const { intake } = await fixture();
    const key = "550e8400-e29b-41d4-a716-446655440005";
    await intake.createFromCart(request(), key);
    await expect(
      intake.createFromCart({ ...request(), expectedTotalMinor: 2400 }, key),
    ).rejects.toMatchObject({ code: "PUBLIC_QUOTE_IDEMPOTENCY_CONFLICT" });
  });

  it("returns the original snapshot on replay after an administrative price edit", async () => {
    const { executor, intake } = await fixture();
    const key = "550e8400-e29b-41d4-a716-446655440003";
    const first = await intake.createFromCart(request(), key);
    await executor.execute(
      "UPDATE product_variants SET price_minor_usd = 9900 WHERE id = 'variant-1'",
    );
    const replay = await intake.createFromCart(request(), key);
    expect(replay).toMatchObject({
      reference: first.reference,
      totalMinor: first.totalMinor,
      replayed: true,
    });
  });

  it("deduplicates distinct technical keys for the same browser and cart", async () => {
    const { executor, intake } = await fixture();
    const first = await intake.createFromCart(
      request(),
      "550e8400-e29b-41d4-a716-446655440010",
      guard("a"),
    );
    const duplicate = await intake.createFromCart(
      request(),
      "550e8400-e29b-41d4-a716-446655440011",
      guard("a"),
    );
    const technicalReplay = await intake.createFromCart(
      request(),
      "550e8400-e29b-41d4-a716-446655440010",
      guard("a"),
    );

    expect(duplicate).toEqual({ ...first, replayed: true });
    expect(technicalReplay).toEqual({ ...first, replayed: true });
    expect((await executor.execute("SELECT COUNT(*) AS count FROM quotes")).rows[0]?.count).toBe(1);
    expect(
      (await executor.execute("SELECT creation_count FROM public_quote_daily_usage")).rows[0]
        ?.creation_count,
    ).toBe(1);
    expect(
      (
        await executor.execute(
          "SELECT next_value FROM document_sequences WHERE document_type = 'quote'",
        )
      ).rows[0]?.next_value,
    ).toBe(2);
    const stored = await executor.execute(
      "SELECT visitor_hash, fingerprint_hash, result_json FROM public_quote_duplicate_guards",
    );
    expect(stored.rows).toHaveLength(1);
    expect(stored.rows[0]?.visitor_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(stored.rows[0]?.fingerprint_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(String(stored.rows[0]?.result_json)).not.toContain("visitorHash");

    await executor.execute(
      "UPDATE public_quote_daily_usage SET creation_count = 100 WHERE business_date = '2026-09-11'",
    );
    const atDailyLimit = await intake.createFromCart(
      request(),
      "550e8400-e29b-41d4-a716-446655440024",
      guard("a"),
    );
    expect(atDailyLimit).toEqual({ ...first, replayed: true });
  });

  it("creates a new quote when the device, product, quantity, invoice, or validated total changes", async () => {
    const { executor, intake } = await fixture();
    const first = await intake.createFromCart(
      request(),
      "550e8400-e29b-41d4-a716-446655440012",
      guard("b"),
    );
    const differentDevice = await intake.createFromCart(
      request(),
      "550e8400-e29b-41d4-a716-446655440013",
      guard("c"),
    );
    const differentQuantity = await intake.createFromCart(
      customRequest({ quantity: 1, expectedTotalMinor: 1200 }),
      "550e8400-e29b-41d4-a716-446655440014",
      guard("b"),
    );
    const differentProduct = await intake.createFromCart(
      customRequest({
        productId: "product-2",
        variantId: "variant-2",
        quantity: 1,
        expectedTotalMinor: 700,
      }),
      "550e8400-e29b-41d4-a716-446655440015",
      guard("b"),
    );
    const invoice = await intake.createFromCart(
      customRequest({ needsInvoice: true, expectedTotalMinor: 2668 }),
      "550e8400-e29b-41d4-a716-446655440016",
      guard("b"),
    );
    await executor.execute(
      "UPDATE product_variants SET price_minor_usd = 1300 WHERE id = 'variant-1'",
    );
    const differentTotal = await intake.createFromCart(
      customRequest({ expectedTotalMinor: 2500 }),
      "550e8400-e29b-41d4-a716-446655440017",
      guard("b"),
    );

    expect(
      new Set([
        first.reference,
        differentDevice.reference,
        differentQuantity.reference,
        differentProduct.reference,
        invoice.reference,
        differentTotal.reference,
      ]).size,
    ).toBe(6);
    expect((await executor.execute("SELECT COUNT(*) AS count FROM quotes")).rows[0]?.count).toBe(6);
    expect(
      (await executor.execute("SELECT creation_count FROM public_quote_daily_usage")).rows[0]
        ?.creation_count,
    ).toBe(6);
  });

  it("serializes concurrent requests into one quote for the same browser fingerprint", async () => {
    const { executor, intake } = await fixture();
    const [left, right] = await Promise.all([
      intake.createFromCart(request(), "550e8400-e29b-41d4-a716-446655440018", guard("d")),
      intake.createFromCart(request(), "550e8400-e29b-41d4-a716-446655440019", guard("d")),
    ]);

    expect(left.reference).toBe(right.reference);
    expect([left.replayed, right.replayed].sort()).toEqual([false, true]);
    expect((await executor.execute("SELECT COUNT(*) AS count FROM quotes")).rows[0]?.count).toBe(1);
  });

  it("allows the same browser fingerprint again after the ten minute window", async () => {
    const { executor, intake, setNow } = await fixture();
    const first = await intake.createFromCart(
      request(),
      "550e8400-e29b-41d4-a716-446655440020",
      guard("e"),
    );
    setNow("2026-09-11T12:11:00.000Z");
    const afterExpiry = await intake.createFromCart(
      request(),
      "550e8400-e29b-41d4-a716-446655440021",
      guard("e"),
    );

    expect(afterExpiry.reference).not.toBe(first.reference);
    expect(afterExpiry.replayed).toBe(false);
    expect((await executor.execute("SELECT COUNT(*) AS count FROM quotes")).rows[0]?.count).toBe(2);
    expect(
      (await executor.execute("SELECT COUNT(*) AS count FROM public_quote_duplicate_guards"))
        .rows[0]?.count,
    ).toBe(1);
  });

  it("allows three new device quotes before requiring a verified challenge", async () => {
    const { executor, intake } = await fixture();
    const device = guard("f", false);

    for (let quantity = 1; quantity <= 3; quantity += 1) {
      const expectedTotalMinor = quantity === 1 ? 1200 : quantity * 1150;
      await intake.createFromCart(
        customRequest({ quantity, expectedTotalMinor }),
        `550e8400-e29b-41d4-a716-4466554401${String(quantity).padStart(2, "0")}`,
        device,
      );
    }

    await expect(
      intake.createFromCart(
        customRequest({ quantity: 4, expectedTotalMinor: 4600 }),
        "550e8400-e29b-41d4-a716-446655440104",
        device,
      ),
    ).rejects.toMatchObject({ code: "PUBLIC_QUOTE_TURNSTILE_REQUIRED" });

    expect((await executor.execute("SELECT COUNT(*) AS count FROM quotes")).rows[0]?.count).toBe(3);
    expect(
      (
        await executor.execute(
          "SELECT creation_count FROM public_quote_device_daily_usage WHERE visitor_hash = ?",
          ["f".repeat(64)],
        )
      ).rows[0]?.creation_count,
    ).toBe(3);
  });

  it("counts a valid challenge as the fourth device quote and never exceeds ten", async () => {
    const { executor, intake } = await fixture();
    const device = guard("9", true);

    for (let quantity = 1; quantity <= 10; quantity += 1) {
      const expectedTotalMinor = quantity === 1 ? 1200 : quantity * 1150;
      await intake.createFromCart(
        customRequest({ quantity, expectedTotalMinor }),
        `550e8400-e29b-41d4-a716-4466554402${String(quantity).padStart(2, "0")}`,
        device,
      );
    }

    await expect(
      intake.createFromCart(
        customRequest({
          productId: "product-2",
          variantId: "variant-2",
          quantity: 1,
          expectedTotalMinor: 700,
        }),
        "550e8400-e29b-41d4-a716-446655440211",
        device,
      ),
    ).rejects.toMatchObject({ code: "PUBLIC_QUOTE_DEVICE_DAILY_LIMITED" });

    expect((await executor.execute("SELECT COUNT(*) AS count FROM quotes")).rows[0]?.count).toBe(
      10,
    );
    expect(
      (
        await executor.execute(
          "SELECT creation_count FROM public_quote_device_daily_usage WHERE visitor_hash = ?",
          ["9".repeat(64)],
        )
      ).rows[0]?.creation_count,
    ).toBe(10);
    expect(
      (
        await executor.execute(
          "SELECT next_value FROM document_sequences WHERE document_type = 'quote'",
        )
      ).rows[0]?.next_value,
    ).toBe(11);
  });

  it("does not spend the device quota on a replay or on an unverified challenge", async () => {
    const { executor, intake } = await fixture();
    const device = guard("8", true);
    const first = await intake.createFromCart(
      request(),
      "550e8400-e29b-41d4-a716-446655440212",
      device,
    );

    const duplicate = await intake.createFromCart(
      request(),
      "550e8400-e29b-41d4-a716-446655440213",
      guard("8", false),
    );
    expect(duplicate).toEqual({ ...first, replayed: true });

    await intake.createFromCart(
      customRequest({ quantity: 1, expectedTotalMinor: 1200 }),
      "550e8400-e29b-41d4-a716-446655440214",
      guard("8", true),
    );

    expect(
      (
        await executor.execute(
          "SELECT creation_count FROM public_quote_device_daily_usage WHERE visitor_hash = ?",
          ["8".repeat(64)],
        )
      ).rows[0]?.creation_count,
    ).toBe(2);
  });

  it("serializes concurrent new carts without exceeding the ten quote device quota", async () => {
    const { executor, intake } = await fixture();
    const attempts = Array.from({ length: 12 }, (_, index) => {
      const quantity = index + 1;
      const expectedTotalMinor = quantity === 1 ? 1200 : quantity * 1150;
      return intake.createFromCart(
        customRequest({ quantity, expectedTotalMinor }),
        `550e8400-e29b-41d4-a716-446655440${String(index).padStart(3, "0")}`,
        guard("7", true),
      );
    });

    const settled = await Promise.allSettled(attempts);
    const successes = settled.filter((result) => result.status === "fulfilled");
    const limited = settled.filter(
      (result) =>
        result.status === "rejected" && result.reason?.code === "PUBLIC_QUOTE_DEVICE_DAILY_LIMITED",
    );
    expect(successes).toHaveLength(10);
    expect(limited).toHaveLength(2);
    expect((await executor.execute("SELECT COUNT(*) AS count FROM quotes")).rows[0]?.count).toBe(
      10,
    );
    expect(
      (
        await executor.execute(
          "SELECT creation_count FROM public_quote_device_daily_usage WHERE visitor_hash = ?",
          ["7".repeat(64)],
        )
      ).rows[0]?.creation_count,
    ).toBe(10);
  });

  it("keeps the device quota independent when the duplicate guard is disabled", async () => {
    const { executor, intake } = await fixture();
    const first = await intake.createFromCart(
      request(),
      "550e8400-e29b-41d4-a716-446655441020",
      deviceGuard("6", true),
    );
    const second = await intake.createFromCart(
      request(),
      "550e8400-e29b-41d4-a716-446655441021",
      deviceGuard("6", true),
    );

    expect(first.replayed).toBe(false);
    expect(second.replayed).toBe(false);
    expect(second.reference).not.toBe(first.reference);
    expect((await executor.execute("SELECT COUNT(*) AS count FROM quotes")).rows[0]?.count).toBe(2);
  });

  it("cleans an expired device counter when the UTC day advances", async () => {
    const { executor, intake, setNow } = await fixture();
    await intake.createFromCart(
      request(),
      "550e8400-e29b-41d4-a716-446655441022",
      deviceGuard("5", true),
    );
    setNow("2026-09-13T00:01:00.000Z");
    await intake.createFromCart(
      customRequest({
        productId: "product-2",
        variantId: "variant-2",
        quantity: 1,
        expectedTotalMinor: 700,
      }),
      "550e8400-e29b-41d4-a716-446655441023",
      deviceGuard("5", true),
    );

    const rows = await executor.execute(
      "SELECT business_date, creation_count FROM public_quote_device_daily_usage WHERE visitor_hash = ? ORDER BY business_date",
      ["5".repeat(64)],
    );
    expect(rows.rows).toEqual([{ business_date: "2026-09-13", creation_count: 1 }]);
  });
});
