import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import type { CreatePaymentRequest } from "@publiex/api-contract";

import { applyMigrations } from "./migrate";
import {
  OrderDeliveredWithBalanceError,
  OrderNotFoundError,
  PaymentExceedsBalanceError,
  PaymentRepository,
  PaymentValidationError,
  UnsupportedCurrencyError,
} from "./payment-repository";
import type { TursoClock, TursoExecutor } from "./turso";

interface SqliteHarness {
  readonly executor: TursoExecutor;
}

function sqliteExecutor(): SqliteHarness {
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

  const executor: TursoExecutor = {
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

  return {
    executor,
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

async function seedOrder(
  executor: TursoExecutor,
  id: string,
  totalMinor: number,
  status = "pending",
) {
  await executor.execute(
    `INSERT INTO orders (
       id, document_number, status, cut_requested, customer_name_snapshot, currency,
       business_date, items_subtotal_minor, general_discount_minor, tax_enabled,
       tax_rate_basis_points, tax_minor, total_minor, paid_minor, balance_minor,
       revision, created_by, updated_by, created_at, updated_at
     ) VALUES (?, ?, ?, 0, 'Cliente de prueba', 'USD', '2026-08-26', ?, 0, 0, 0, 0, ?, 0, ?, 1,
       'owner', 'owner', '2026-08-26T00:00:00.000Z', '2026-08-26T00:00:00.000Z')`,
    [id, `order-${id}`, status, totalMinor, totalMinor, totalMinor],
  );
}

async function setup(totalMinor = 1000, status = "pending") {
  const sqlite = sqliteExecutor();
  await applyMigrations(sqlite.executor, loadMigrations());
  let sequence = 0;
  let timeSequence = 0;
  const clock: TursoClock = {
    nowIso: () => {
      const suffix = String(timeSequence++).padStart(3, "0");
      return `2026-08-26T00:00:00.${suffix}Z`;
    },
    uuid: () => `payment-record-${++sequence}`,
  };
  const repository = new PaymentRepository(sqlite.executor, clock);
  await seedOrder(sqlite.executor, "order-1", totalMinor, status);
  return { ...sqlite, clock, repository };
}

function paymentInput(orderId = "order-1", overrides: Partial<CreatePaymentRequest> = {}) {
  return {
    order_id: orderId,
    currency: "USD",
    amount_minor: 250,
    method_code: "CASH_USD",
    idempotency_key: `payment-key-${orderId}-${overrides.amount_minor ?? 250}`,
    ...overrides,
  } satisfies CreatePaymentRequest;
}

describe("PaymentRepository", () => {
  it("registra un pago USD y actualiza el saldo sin cambiar el estado de produccion", async () => {
    const { repository, executor } = await setup(1000, "pending");

    const payment = await repository.create(paymentInput(), "owner", "payment-usd");

    expect(payment).toMatchObject({
      order_id: "order-1",
      currency: "USD",
      amount_minor: 250,
      payment_method_code: "CASH_USD",
      method_label_snapshot: "Efectivo USD",
      exchange_rate_minor_per_usd: null,
      revision: 1,
    });
    expect(
      await executor.execute("SELECT status, cut_requested, paid_minor, balance_minor FROM orders"),
    ).toEqual({
      rows: [{ status: "pending", cut_requested: 0, paid_minor: 250, balance_minor: 750 }],
      rowsAffected: 1,
    });
  });

  it("registra VES con snapshot de tasa, equivalente USD y residuo en la nota", async () => {
    const { repository, executor } = await setup(1000);

    const payment = await repository.create(
      paymentInput("order-1", {
        currency: "VES",
        amount_minor: 12_345,
        method_code: "CASH_VES",
        exchange_rate_minor_per_usd: 10_000,
      }),
      "owner",
      "payment-ves",
    );

    expect(payment).toMatchObject({
      currency: "VES",
      amount_minor: 12_345,
      exchange_rate_minor_per_usd: 10_000,
      note: "Residuo no aplicado: 45 unidades VES",
    });
    expect(
      (
        await executor.execute("SELECT paid_minor, balance_minor FROM orders WHERE id = ?", [
          "order-1",
        ])
      ).rows[0],
    ).toEqual({ paid_minor: 123, balance_minor: 877 });
  });

  it("convierte VES a centavos USD conservando la escala de la tasa", async () => {
    const { repository, executor } = await setup(500);

    await repository.create(
      paymentInput("order-1", {
        currency: "VES",
        amount_minor: 10_050,
        method_code: "CASH_VES",
        exchange_rate_minor_per_usd: 10_050,
      }),
      "owner",
      "payment-ves-scale",
    );

    expect(
      (
        await executor.execute("SELECT paid_minor, balance_minor FROM orders WHERE id = ?", [
          "order-1",
        ])
      ).rows[0],
    ).toEqual({ paid_minor: 100, balance_minor: 400 });
  });

  it("rechaza un pago VES que no alcanza un centavo USD", async () => {
    const { repository, executor } = await setup(500);

    await expect(
      repository.create(
        paymentInput("order-1", {
          currency: "VES",
          amount_minor: 1,
          method_code: "CASH_VES",
          exchange_rate_minor_per_usd: 10_050,
        }),
        "owner",
        "payment-ves-zero-equivalent",
      ),
    ).rejects.toBeInstanceOf(PaymentValidationError);

    expect(
      (
        await executor.execute("SELECT paid_minor, balance_minor FROM orders WHERE id = ?", [
          "order-1",
        ])
      ).rows[0],
    ).toEqual({ paid_minor: 0, balance_minor: 500 });
  });

  it("acepta un pago que iguala exactamente el saldo", async () => {
    const { repository } = await setup(1000);
    const payment = await repository.create(
      paymentInput("order-1", { amount_minor: 1000 }),
      "owner",
      "payment-exact",
    );
    expect(payment.amount_minor).toBe(1000);
    await expect(repository.getOrderBalance("order-1")).resolves.toMatchObject({
      paid_minor: 1000,
      balance_minor: 0,
    });
  });

  it("rechaza pagos que superan el saldo y registra el evento de rechazo", async () => {
    const { repository, executor } = await setup(1000);

    await expect(
      repository.create(paymentInput("order-1", { amount_minor: 1001 }), "owner", "payment-over"),
    ).rejects.toBeInstanceOf(PaymentExceedsBalanceError);
    expect(
      await executor.execute("SELECT event_type FROM business_events WHERE event_type = ?", [
        "payment.exceeds_balance",
      ]),
    ).toEqual({ rows: [{ event_type: "payment.exceeds_balance" }], rowsAffected: 1 });
  });

  it("rechaza moneda sin metodo activo", async () => {
    const { repository, executor } = await setup();
    await executor.execute("UPDATE payment_methods SET is_active = 0 WHERE currency = 'VES'");

    await expect(
      repository.create(
        paymentInput("order-1", {
          currency: "VES",
          amount_minor: 100,
          method_code: null,
          exchange_rate_minor_per_usd: 100,
        }),
        "owner",
        "payment-no-ves",
      ),
    ).rejects.toBeInstanceOf(UnsupportedCurrencyError);
  });

  it("rechaza pedido inexistente", async () => {
    const { repository } = await setup();
    await expect(
      repository.create(paymentInput("missing"), "owner", "payment-missing-order"),
    ).rejects.toBeInstanceOf(OrderNotFoundError);
  });

  it("rechaza pago en pedido entregado sin saldo", async () => {
    const { repository } = await setup(0, "delivered");
    await expect(
      repository.create(paymentInput("order-1"), "owner", "payment-delivered"),
    ).rejects.toBeInstanceOf(OrderDeliveredWithBalanceError);
  });

  it("permite abonar un pedido entregado que conserva saldo pendiente", async () => {
    const { repository } = await setup(1000, "delivered");
    await expect(
      repository.create(
        paymentInput("order-1", { amount_minor: 250 }),
        "owner",
        "payment-delivered-balance",
      ),
    ).resolves.toMatchObject({ order_id: "order-1", amount_minor: 250 });
  });

  it("serializa dos altas concurrentes y solo permite cubrir el saldo una vez", async () => {
    const { repository } = await setup(1000);
    const results = await Promise.allSettled([
      repository.create(paymentInput("order-1", { amount_minor: 700 }), "owner", "payment-race-a"),
      repository.create(paymentInput("order-1", { amount_minor: 500 }), "owner", "payment-race-b"),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((result) => result.status === "rejected");
    expect(rejected?.status === "rejected" ? rejected.reason : undefined).toBeInstanceOf(
      PaymentExceedsBalanceError,
    );
  });

  it("reproduce el mismo pago con idempotency_key sin duplicarlo", async () => {
    const { repository, executor } = await setup();
    const input = paymentInput("order-1", { amount_minor: 250, idempotency_key: "payment-key-1" });
    const first = await repository.create(input, "owner", "payment-idempotent");
    const replay = await repository.create(input, "owner", "payment-idempotent");

    expect(replay).toEqual(first);
    expect(
      await executor.execute("SELECT COUNT(*) AS count FROM payments WHERE order_id = ?", [
        "order-1",
      ]),
    ).toEqual({ rows: [{ count: 1 }], rowsAffected: 1 });
  });

  it("rechaza un alta sin idempotency_key", async () => {
    const { repository } = await setup();
    await expect(
      repository.create(
        {
          order_id: "order-1",
          currency: "USD",
          amount_minor: 250,
          method_code: "CASH_USD",
        } as CreatePaymentRequest,
        "owner",
        "payment-missing-key",
      ),
    ).rejects.toBeInstanceOf(PaymentValidationError);
  });

  it("audita y publica el evento recorded al crear un pago", async () => {
    const { repository, executor } = await setup();
    const payment = await repository.create(paymentInput(), "owner", "payment-audit");

    expect(
      await executor.execute(
        "SELECT entity_type, entity_id, action, request_id FROM audit_log WHERE entity_id = ?",
        [payment.id],
      ),
    ).toEqual({
      rows: [
        {
          entity_type: "payment",
          entity_id: payment.id,
          action: "create",
          request_id: "payment-audit",
        },
      ],
      rowsAffected: 1,
    });
    expect(
      await executor.execute(
        "SELECT event_type, entity_type, entity_id FROM business_events WHERE entity_id = ?",
        [payment.id],
      ),
    ).toEqual({
      rows: [{ event_type: "payment.recorded", entity_type: "payment", entity_id: payment.id }],
      rowsAffected: 1,
    });
  });

  it("lista pagos en orden cronologico y expone el saldo", async () => {
    const { repository } = await setup(1000);
    await repository.create(paymentInput("order-1", { amount_minor: 100 }), "owner", "payment-1");
    await repository.create(paymentInput("order-1", { amount_minor: 200 }), "owner", "payment-2");

    const payments = await repository.listByOrder("order-1");
    expect(payments.map((payment) => payment.amount_minor)).toEqual([100, 200]);
    await expect(repository.getOrderBalance("order-1")).resolves.toEqual({
      total_minor: 1000,
      paid_minor: 300,
      balance_minor: 700,
      currency: "USD",
    });
  });

  it("lista pagos globales con snapshots de pedido, filtros y paginacion estable", async () => {
    const { repository, executor } = await setup(2000);
    await executor.execute(
      `INSERT INTO orders (
         id, document_number, status, cut_requested, customer_name_snapshot, currency,
         business_date, items_subtotal_minor, general_discount_minor, tax_enabled,
         tax_rate_basis_points, tax_minor, total_minor, paid_minor, balance_minor,
         revision, created_by, updated_by, created_at, updated_at
       ) VALUES ('order-2', 'PED-00002', 'pending', 0, 'Ana Torres', 'USD', '2026-08-25',
         1000, 0, 0, 0, 0, 1000, 0, 1000, 1, 'owner', 'owner',
         '2026-08-25T00:00:00.000Z', '2026-08-25T00:00:00.000Z')`,
    );
    await repository.create(paymentInput("order-1", { amount_minor: 100 }), "owner", "payment-1");
    await repository.create(
      paymentInput("order-2", { amount_minor: 200, method_code: "CASH_USD" }),
      "owner",
      "payment-2",
    );

    const page = await repository.list({ limit: 1, offset: 0 });
    expect(page.total).toBe(2);
    expect(page.payments).toHaveLength(1);
    expect(page.payments[0]).toMatchObject({
      order_id: "order-2",
      order_document_number: "PED-00002",
      customer_name_snapshot: "Ana Torres",
      amount_minor: 200,
    });

    const filtered = await repository.list({
      currency: "USD",
      method_code: "CASH_USD",
      date_from: "2026-08-26",
      date_to: "2026-08-26",
      limit: 25,
      offset: 0,
    });
    expect(filtered.total).toBe(2);
  });

  it("lista los metodos iniciales activos", async () => {
    const { repository } = await setup();
    await expect(repository.listActiveMethods()).resolves.toEqual([
      {
        code: "CASH_USD",
        label: "Efectivo USD",
        currency: "USD",
        is_active: true,
        display_order: 1,
      },
      {
        code: "CASH_VES",
        label: "Efectivo Bs.",
        currency: "VES",
        is_active: true,
        display_order: 2,
      },
      {
        code: "PAGO_MOVIL",
        label: "Pago móvil",
        currency: "VES",
        is_active: true,
        display_order: 3,
      },
      {
        code: "TRANSFER",
        label: "Transferencia bancaria",
        currency: "VES",
        is_active: true,
        display_order: 4,
      },
      {
        code: "USDT",
        label: "USDT",
        currency: "USD",
        is_active: true,
        display_order: 5,
      },
    ]);
  });

  it("valida importe, moneda, metodo inactivo y limites de texto", async () => {
    const { repository, executor } = await setup();
    await expect(
      repository.create(paymentInput("order-1", { amount_minor: 0 }), "owner", "invalid-zero"),
    ).rejects.toBeInstanceOf(PaymentValidationError);
    await expect(
      repository.create(
        { ...paymentInput(), currency: "EUR" as never },
        "owner",
        "invalid-currency",
      ),
    ).rejects.toBeInstanceOf(UnsupportedCurrencyError);
    await executor.execute("UPDATE payment_methods SET is_active = 0 WHERE code = 'CASH_USD'");
    await expect(
      repository.create(paymentInput(), "owner", "invalid-method"),
    ).rejects.toBeInstanceOf(PaymentValidationError);
    await expect(
      repository.create(
        paymentInput("order-1", { reference: "r".repeat(121) }),
        "owner",
        "invalid-reference",
      ),
    ).rejects.toBeInstanceOf(PaymentValidationError);
    await expect(
      repository.create(
        paymentInput("order-1", { note: "n".repeat(501) }),
        "owner",
        "invalid-note",
      ),
    ).rejects.toBeInstanceOf(PaymentValidationError);
  });
});
