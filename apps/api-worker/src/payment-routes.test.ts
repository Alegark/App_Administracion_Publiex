import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";

import type { CreatePaymentRequest } from "@publiex/api-contract";

import type { Jwk } from "./access-auth";
import { createWorkerRequestHandler } from "./index";
import { applyMigrations } from "./migrate";
import type { TursoClock, TursoExecutor } from "./turso";

const TEAM = "publiex-test";
const AUD = "0123456789abcdef0123456789abcdef";
const ISSUER = `https://${TEAM}.cloudflareaccess.com`;
const NOW_SECONDS = 1_700_000_000;

let publicJwk: Jwk;
let privateKey: CryptoKey;

function b64urlEncode(value: string | Uint8Array): string {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function signToken(): Promise<string> {
  const header = { alg: "RS256", typ: "JWT", kid: "test-key" };
  const payload = {
    sub: "user-1",
    email: "owner@publiex.test",
    iss: ISSUER,
    aud: AUD,
    type: "app",
    exp: NOW_SECONDS + 300,
  };
  const headerB64 = b64urlEncode(JSON.stringify(header));
  const payloadB64 = b64urlEncode(JSON.stringify(payload));
  const data = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const signature = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", privateKey, data));
  return `${headerB64}.${payloadB64}.${b64urlEncode(signature)}`;
}

function authorizedEnv() {
  return { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD };
}

function authorizedRequest(pathname: string, token: string, init: RequestInit = {}): Request {
  const headers = new Headers(init.headers);
  headers.set("cf-access-jwt-assertion", token);
  return new Request(`https://publiex.test${pathname}`, { ...init, headers });
}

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

async function seedOrderItem(executor: TursoExecutor, orderId = "order-1") {
  await executor.execute(
    `INSERT INTO order_items (
       id, order_id, sort_order, product_id, product_variant_id,
       category_name_snapshot, product_name_snapshot, variant_name_snapshot,
       description_snapshot, quantity, listed_unit_price_minor,
       applied_unit_price_minor, quantity_discount_per_unit_minor,
       manual_line_discount_minor, gross_minor, quantity_discount_total_minor,
       manual_line_discount_total_minor, allocated_general_discount_minor,
       taxable_minor, tax_minor, line_total_minor, is_custom, created_at
     ) VALUES (?, ?, 0, NULL, NULL, ?, ?, NULL, NULL, 1, 1000, 1000, 0, 0,
       1000, 0, 0, 0, 1000, 0, 1000, 0, ?)`,
    [`${orderId}-item-1`, orderId, "Carteleras", "Producto de prueba", "2026-08-26T00:00:00.000Z"],
  );
}

function paymentInput(orderId = "order-1", overrides: Partial<CreatePaymentRequest> = {}) {
  const { idempotency_key: _ignored, ...rest } = {
    order_id: orderId,
    currency: "USD" as const,
    amount_minor: 250,
    method_code: "CASH_USD",
    ...overrides,
  };
  void _ignored;
  return rest;
}

async function readBody(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>;
}

async function setup(totalMinor = 1000, status = "pending") {
  const executor = sqliteExecutor();
  await applyMigrations(executor, loadMigrations());
  let sequence = 0;
  let timeSequence = 0;
  const clock: TursoClock = {
    nowIso: () => `2026-08-26T00:00:00.${String(timeSequence++).padStart(3, "0")}Z`,
    uuid: () => `payment-route-${++sequence}`,
  };
  await seedOrder(executor, "order-1", totalMinor, status);
  const token = await signToken();
  const handler = createWorkerRequestHandler({
    version: "test",
    accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
    turso: { executor, clock },
  });
  return { executor, handler, token };
}

beforeAll(async () => {
  const pair = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  );
  privateKey = pair.privateKey;
  const jwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  publicJwk = { ...jwk, kid: "test-key" };
});

describe("payment routes", () => {
  it("protege todos los endpoints con Access y exige Turso", async () => {
    const denied = await createWorkerRequestHandler()(
      new Request("https://publiex.test/api/v1/payments/methods"),
    );
    expect(denied.status).toBe(401);

    const token = await signToken();
    const handler = createWorkerRequestHandler({
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
    });
    const unavailable = await handler(
      authorizedRequest("/api/v1/payments/methods", token),
      authorizedEnv(),
    );
    const body = (await readBody(unavailable)) as { error: { code: string } };
    expect(unavailable.status).toBe(503);
    expect(body.error.code).toBe("SERVICE_UNAVAILABLE");
  });

  it("lista metodos activos con request_id", async () => {
    const { handler, token } = await setup();
    const response = await handler(
      authorizedRequest("/api/v1/payments/methods", token),
      authorizedEnv(),
    );
    const body = (await readBody(response)) as {
      methods: Array<{ is_active: boolean }>;
      request_id: string;
    };
    expect(response.status).toBe(200);
    expect(body.methods).toHaveLength(5);
    expect(body.methods.every((method: { is_active: boolean }) => method.is_active)).toBe(true);
    expect(body.request_id).toEqual(expect.any(String));
  });

  it("lista pagos y saldo del pedido", async () => {
    const { handler, token } = await setup();
    const empty = await handler(
      authorizedRequest("/api/v1/payments/by-order/order-1", token),
      authorizedEnv(),
    );
    expect(empty.status).toBe(200);
    expect(await readBody(empty)).toMatchObject({ payments: [] });

    const key = "11111111-1111-4111-8111-111111111111";
    const created = await handler(
      authorizedRequest("/api/v1/payments", token, {
        method: "POST",
        headers: { "content-type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify(paymentInput()),
      }),
      authorizedEnv(),
    );
    expect(created.status).toBe(201);

    const listed = await handler(
      authorizedRequest("/api/v1/payments/by-order/order-1", token),
      authorizedEnv(),
    );
    expect(await readBody(listed)).toMatchObject({
      payments: [expect.objectContaining({ order_id: "order-1", amount_minor: 250 })],
    });

    const balance = await handler(
      authorizedRequest("/api/v1/payments/by-order/order-1/balance", token),
      authorizedEnv(),
    );
    expect(await readBody(balance)).toMatchObject({
      order_id: "order-1",
      balance: { total_minor: 1000, paid_minor: 250, balance_minor: 750, currency: "USD" },
    });
  });

  it("expone el listado global paginado y rechaza filtros desconocidos", async () => {
    const { handler, token } = await setup();
    const key = "55555555-5555-4555-8555-555555555555";
    const created = await handler(
      authorizedRequest("/api/v1/payments", token, {
        method: "POST",
        headers: { "content-type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify(paymentInput()),
      }),
      authorizedEnv(),
    );
    expect(created.status).toBe(201);

    const listed = await handler(
      authorizedRequest("/api/v1/payments?currency=USD&limit=10&offset=0", token),
      authorizedEnv(),
    );
    expect(listed.status).toBe(200);
    expect(await readBody(listed)).toMatchObject({
      total: 1,
      limit: 10,
      offset: 0,
      payments: [
        expect.objectContaining({
          order_id: "order-1",
          order_document_number: "order-order-1",
          customer_name_snapshot: "Cliente de prueba",
        }),
      ],
    });

    const invalid = await handler(
      authorizedRequest("/api/v1/payments?unknown=x", token),
      authorizedEnv(),
    );
    expect(invalid.status).toBe(400);
    expect(await readBody(invalid)).toMatchObject({ error: { code: "VALIDATION_ERROR" } });
  });

  it("registra pagos con idempotencia y devuelve ETag", async () => {
    const { handler, token } = await setup();
    const key = "22222222-2222-4222-8222-222222222222";
    const init: RequestInit = {
      method: "POST",
      headers: { "content-type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify(paymentInput()),
    };
    const first = await handler(
      authorizedRequest("/api/v1/payments", token, init),
      authorizedEnv(),
    );
    const firstBody = (await readBody(first)) as { payment: unknown };
    const replay = await handler(
      authorizedRequest("/api/v1/payments", token, init),
      authorizedEnv(),
    );
    const replayBody = (await readBody(replay)) as { payment: unknown };

    expect(first.status).toBe(201);
    expect(first.headers.get("etag")).toBe('"1"');
    expect(replay.status).toBe(201);
    expect(replayBody.payment).toEqual(firstBody.payment);
  });

  it("rechaza conflicto de idempotencia y pagos sobre el saldo sin filtrar datos internos", async () => {
    const { handler, token } = await setup(100);
    const key = "33333333-3333-4333-8333-333333333333";
    const first = await handler(
      authorizedRequest("/api/v1/payments", token, {
        method: "POST",
        headers: { "content-type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify(paymentInput("order-1", { amount_minor: 50 })),
      }),
      authorizedEnv(),
    );
    expect(first.status).toBe(201);

    const conflict = await handler(
      authorizedRequest("/api/v1/payments", token, {
        method: "POST",
        headers: { "content-type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify(paymentInput("order-1", { amount_minor: 25 })),
      }),
      authorizedEnv(),
    );
    const conflictBody = (await readBody(conflict)) as { error: { code: string } };
    expect(conflict.status).toBe(409);
    expect(conflictBody.error.code).toBe("IDEMPOTENCY_CONFLICT");

    const over = await handler(
      authorizedRequest("/api/v1/payments", token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "44444444-4444-4444-8444-444444444444",
        },
        body: JSON.stringify(paymentInput("order-1", { amount_minor: 51 })),
      }),
      authorizedEnv(),
    );
    const overBody = (await readBody(over)) as { error: { code: string } };
    expect(over.status).toBe(409);
    expect(overBody.error.code).toBe("PAYMENT_EXCEEDS_BALANCE");
    expect(JSON.stringify(overBody)).not.toContain("balance_minor_usd");
    expect(JSON.stringify(overBody)).not.toContain("attempt_minor_usd");
  });

  it("valida metodo HTTP, idempotency key y rutas de pedido", async () => {
    const { handler, token } = await setup();
    const methodsPost = await handler(
      authorizedRequest("/api/v1/payments/methods", token, { method: "POST" }),
      authorizedEnv(),
    );
    expect(methodsPost.status).toBe(405);

    const missingKey = await handler(
      authorizedRequest("/api/v1/payments", token, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(paymentInput()),
      }),
      authorizedEnv(),
    );
    expect(missingKey.status).toBe(400);

    const unknownAction = await handler(
      authorizedRequest("/api/v1/payments/by-order/order-1/unknown", token),
      authorizedEnv(),
    );
    expect(unknownAction.status).toBe(404);
  });

  it("emite, repite y consulta el recibo privado desde el snapshot del pedido", async () => {
    const { executor, handler, token } = await setup();
    await seedOrderItem(executor);

    const before = await handler(
      authorizedRequest("/api/v1/orders/order-1/receipts", token),
      authorizedEnv(),
    );
    expect(before.status).toBe(404);

    const key = "66666666-6666-4666-8666-666666666666";
    const init: RequestInit = {
      method: "POST",
      headers: { "content-type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify({}),
    };
    const first = await handler(
      authorizedRequest("/api/v1/orders/order-1/receipts", token, init),
      authorizedEnv(),
    );
    const firstBody = (await readBody(first)) as {
      receipt: { id: string; document_number: string; items: Array<{ quantity: number }> };
    };
    expect(first.status).toBe(201);
    expect(first.headers.get("etag")).toBe('"00001"');
    expect(firstBody.receipt).toMatchObject({
      document_number: "00001",
      order_id: "order-1",
      items: [{ quantity: 1, product_name_snapshot: "Producto de prueba" }],
    });

    const replay = await handler(
      authorizedRequest("/api/v1/orders/order-1/receipts", token, init),
      authorizedEnv(),
    );
    const replayBody = (await readBody(replay)) as { receipt: unknown };
    expect(replay.status).toBe(201);
    expect(replayBody.receipt).toEqual(firstBody.receipt);

    const conflict = await handler(
      authorizedRequest("/api/v1/orders/order-1/receipts", token, {
        ...init,
        body: JSON.stringify({ generated_for_payment_id: "payment-other" }),
      }),
      authorizedEnv(),
    );
    expect(conflict.status).toBe(409);
    expect(await readBody(conflict)).toMatchObject({ error: { code: "IDEMPOTENCY_CONFLICT" } });

    const latest = await handler(
      authorizedRequest("/api/v1/orders/order-1/receipts", token),
      authorizedEnv(),
    );
    expect(latest.status).toBe(200);
    expect(await readBody(latest)).toMatchObject({ receipt: firstBody.receipt });

    const unsupported = await handler(
      authorizedRequest("/api/v1/orders/order-1/receipts", token, { method: "PUT" }),
      authorizedEnv(),
    );
    expect(unsupported.status).toBe(405);
  });
});
