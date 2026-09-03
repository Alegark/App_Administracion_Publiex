import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";

import type { TursoClock, TursoExecutor } from "./turso";
import type { Jwk } from "./access-auth";
import { createWorkerRequestHandler } from "./index";
import { applyMigrations } from "./migrate";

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

async function readBody<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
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

describe("F5-G1 — trazabilidad comercial local", () => {
  it("conserva snapshots, idempotencia y trazabilidad al pasar de cotización a entrega", async () => {
    const executor = sqliteExecutor();
    await applyMigrations(executor, loadMigrations());

    let uuidSequence = 0;
    let timeSequence = 0;
    const clock: TursoClock = {
      nowIso: () => `2026-09-02T12:00:00.${String(timeSequence++).padStart(3, "0")}Z`,
      uuid: () => `f5-g1-${String(++uuidSequence).padStart(4, "0")}`,
    };
    const token = await signToken();
    const makeHandler = () =>
      createWorkerRequestHandler({
        version: "test",
        accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
        turso: { executor, clock },
      });
    const handler = makeHandler();

    function request(url: string, init: RequestInit = {}): Request {
      const headers = new Headers(init.headers);
      headers.set("cf-access-jwt-assertion", token);
      return new Request(`https://publiex.test${url}`, { ...init, headers });
    }

    await executor.execute(
      `INSERT INTO categories (id, name, slug, is_active, revision, created_at, updated_at)
       VALUES (?, ?, ?, 1, 1, ?, ?)`,
      [
        "f5-g1-category",
        "Habladores",
        "habladores",
        "2026-09-02T12:00:00.000Z",
        "2026-09-02T12:00:00.000Z",
      ],
    );

    const customerInput = {
      type: "persona" as const,
      name: "Ana F5-G1",
      phone: "+584141234567",
      whatsapp_available: true,
      email: "ana.f5-g1@example.test",
    };
    const customerCreate = await handler(
      request("/api/v1/customers", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "f5a10001-0000-4000-8000-000000000001",
        },
        body: JSON.stringify(customerInput),
      }),
      authorizedEnv(),
    );
    expect(customerCreate.status).toBe(201);
    const customerBody = await readBody<{ customer: { id: string } }>(customerCreate);
    const customerId = String(customerBody.customer.id);

    const productInput = {
      name: "Cartel histórico",
      category_id: "f5-g1-category",
      description: null,
      base_price_minor_usd: 4200,
      variants: [{ sort_order: 0, name: "Formato grande", price_minor_usd: 5000 }],
    };
    const productCreate = await handler(
      request("/api/v1/products", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "f5a10002-0000-4000-8000-000000000002",
        },
        body: JSON.stringify(productInput),
      }),
      authorizedEnv(),
    );
    expect(productCreate.status).toBe(201);
    const productBody = await readBody<{
      product: { id: string; variants: Array<{ id: string }> };
    }>(productCreate);
    const productId = String(productBody.product.id);
    const variantId = String(productBody.product.variants[0]?.id);

    const quoteInput = {
      currency: "USD" as const,
      business_date: "2026-09-02",
      customer_id: customerId,
      customer_name_snapshot: "Nombre ignorado por cliente vinculado",
      contact_phone_snapshot: "+58000000000",
      contact_email_snapshot: "ignored@example.test",
      general_discount_minor: 0,
      tax_enabled: false,
      tax_rate_basis_points: 0,
      items: [
        {
          sort_order: 0,
          product_id: productId,
          product_variant_id: variantId,
          description_snapshot: "Snapshot inicial",
          quantity: 2,
          applied_unit_price_minor: 4500,
          is_custom: false,
        },
      ],
    };
    const quoteCreate = await handler(
      request("/api/v1/quotes", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "f5a10003-0000-4000-8000-000000000003",
        },
        body: JSON.stringify(quoteInput),
      }),
      authorizedEnv(),
    );
    expect(quoteCreate.status).toBe(201);
    expect(quoteCreate.headers.get("etag")).toBe('"1"');
    const quoteBody = await readBody<{ quote: { id: string; [key: string]: unknown } }>(
      quoteCreate,
    );
    const quoteId = String(quoteBody.quote.id);
    expect(quoteBody.quote).toMatchObject({
      customer_id: customerId,
      customer_name_snapshot: customerInput.name,
      total_minor: 9000,
      items: [
        {
          product_id: productId,
          product_variant_id: variantId,
          category_name_snapshot: "Habladores",
          product_name_snapshot: "Cartel histórico",
          variant_name_snapshot: "Formato grande",
          description_snapshot: "Snapshot inicial",
          listed_unit_price_minor: 5000,
          applied_unit_price_minor: 4500,
          line_total_minor: 9000,
        },
      ],
    });

    const conversionInit = {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "Idempotency-Key": "f5a10004-0000-4000-8000-000000000004",
      },
      body: "{}",
    } satisfies RequestInit;
    const conversion = await handler(
      request(`/api/v1/orders/from-quote/${quoteId}`, conversionInit),
      authorizedEnv(),
    );
    expect(conversion.status).toBe(201);
    expect(conversion.headers.get("etag")).toBe('"1"');
    const conversionBody = await readBody<{ order: { id: string; [key: string]: unknown } }>(
      conversion,
    );
    const orderId = String(conversionBody.order.id);
    const conversionReplay = await handler(
      request(`/api/v1/orders/from-quote/${quoteId}`, conversionInit),
      authorizedEnv(),
    );
    expect(conversionReplay.status).toBe(201);
    expect((await readBody<{ order: { id: string } }>(conversionReplay)).order.id).toBe(orderId);
    expect(conversionBody.order).toMatchObject({
      source_quote_id: quoteId,
      status: "pending",
      cut_requested: false,
      total_minor: 9000,
      paid_minor: 0,
      balance_minor: 9000,
    });

    const reloadedAfterConversion = makeHandler();
    const reloadedOrderResponse = await reloadedAfterConversion(
      request(`/api/v1/orders/${orderId}`),
      authorizedEnv(),
    );
    expect(reloadedOrderResponse.status).toBe(200);
    expect(reloadedOrderResponse.headers.get("etag")).toBe('"1"');
    const reloadedOrderBody = await readBody<{ order: Record<string, unknown> }>(
      reloadedOrderResponse,
    );
    expect(reloadedOrderBody.order).toMatchObject({
      source_quote_id: quoteId,
      customer_id: customerId,
      customer_name_snapshot: customerInput.name,
      items: [
        {
          product_id: productId,
          product_variant_id: variantId,
          product_name_snapshot: "Cartel histórico",
          variant_name_snapshot: "Formato grande",
          description_snapshot: "Snapshot inicial",
          line_total_minor: 9000,
        },
      ],
    });

    const partialPaymentInput = {
      order_id: orderId,
      currency: "USD" as const,
      amount_minor: 4000,
      method_code: "CASH_USD",
    };
    const partialPaymentInit = {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "Idempotency-Key": "f5a10005-0000-4000-8000-000000000005",
      },
      body: JSON.stringify(partialPaymentInput),
    } satisfies RequestInit;
    const partialPayment = await handler(
      request("/api/v1/payments", partialPaymentInit),
      authorizedEnv(),
    );
    expect(partialPayment.status).toBe(201);
    const partialPaymentBody = await readBody<{ payment: { id: string } }>(partialPayment);
    const partialPaymentId = String(partialPaymentBody.payment.id);
    const partialPaymentReplay = await handler(
      request("/api/v1/payments", partialPaymentInit),
      authorizedEnv(),
    );
    expect(partialPaymentReplay.status).toBe(201);
    expect((await readBody<{ payment: { id: string } }>(partialPaymentReplay)).payment.id).toBe(
      partialPaymentId,
    );

    const partialBalance = await handler(
      request(`/api/v1/payments/by-order/${orderId}/balance`),
      authorizedEnv(),
    );
    expect(partialBalance.status).toBe(200);
    expect(
      (
        await readBody<{
          balance: {
            total_minor: number;
            paid_minor: number;
            balance_minor: number;
            currency: string;
          };
        }>(partialBalance)
      ).balance,
    ).toEqual({
      total_minor: 9000,
      paid_minor: 4000,
      balance_minor: 5000,
      currency: "USD",
    });

    const finalPaymentInput = { ...partialPaymentInput, amount_minor: 5000 };
    const finalPayment = await handler(
      request("/api/v1/payments", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "f5a10006-0000-4000-8000-000000000006",
        },
        body: JSON.stringify(finalPaymentInput),
      }),
      authorizedEnv(),
    );
    expect(finalPayment.status).toBe(201);
    const finalPaymentId = String(
      (await readBody<{ payment: { id: string } }>(finalPayment)).payment.id,
    );

    const fullBalance = await handler(
      request(`/api/v1/payments/by-order/${orderId}/balance`),
      authorizedEnv(),
    );
    expect(fullBalance.status).toBe(200);
    expect(
      (
        await readBody<{
          balance: {
            total_minor: number;
            paid_minor: number;
            balance_minor: number;
            currency: string;
          };
        }>(fullBalance)
      ).balance,
    ).toEqual({
      total_minor: 9000,
      paid_minor: 9000,
      balance_minor: 0,
      currency: "USD",
    });
    const payments = await handler(
      request(`/api/v1/payments/by-order/${orderId}`),
      authorizedEnv(),
    );
    expect(payments.status).toBe(200);
    expect((await readBody<{ payments: unknown[] }>(payments)).payments).toHaveLength(2);

    const cutRequested = await handler(
      request(`/api/v1/orders/${orderId}/cut-requested`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "f5a10007-0000-4000-8000-000000000007",
          "If-Match": '"3"',
        },
        body: JSON.stringify({ requested: true }),
      }),
      authorizedEnv(),
    );
    expect(cutRequested.status).toBe(200);
    expect(cutRequested.headers.get("etag")).toBe('"4"');
    expect(
      (await readBody<{ order: { cut_requested: boolean } }>(cutRequested)).order.cut_requested,
    ).toBe(true);

    const doneInit = {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "Idempotency-Key": "f5a10008-0000-4000-8000-000000000008",
        "If-Match": '"4"',
      },
      body: JSON.stringify({ status: "done" }),
    } satisfies RequestInit;
    const done = await handler(
      request(`/api/v1/orders/${orderId}/status`, doneInit),
      authorizedEnv(),
    );
    expect(done.status).toBe(200);
    expect(done.headers.get("etag")).toBe('"5"');
    expect((await readBody<{ order: Record<string, unknown> }>(done)).order).toMatchObject({
      status: "done",
      cut_requested: false,
    });
    const doneReplay = await handler(
      request(`/api/v1/orders/${orderId}/status`, doneInit),
      authorizedEnv(),
    );
    expect(doneReplay.status).toBe(200);
    expect((await readBody<{ order: { status: string } }>(doneReplay)).order.status).toBe("done");

    const delivered = await handler(
      request(`/api/v1/orders/${orderId}/status`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "f5a10009-0000-4000-8000-000000000009",
          "If-Match": '"5"',
        },
        body: JSON.stringify({ status: "delivered" }),
      }),
      authorizedEnv(),
    );
    expect(delivered.status).toBe(200);
    expect(delivered.headers.get("etag")).toBe('"6"');
    expect((await readBody<{ order: Record<string, unknown> }>(delivered)).order).toMatchObject({
      status: "delivered",
      cut_requested: false,
      paid_minor: 9000,
      balance_minor: 0,
    });

    const receipt = await handler(
      request(`/api/v1/orders/${orderId}/receipts`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "f5a10010-0000-4000-8000-000000000010",
        },
        body: JSON.stringify({ generated_for_payment_id: finalPaymentId }),
      }),
      authorizedEnv(),
    );
    expect(receipt.status).toBe(201);
    const receiptBody = await readBody<{ receipt: { id: string; [key: string]: unknown } }>(
      receipt,
    );
    const receiptId = String(receiptBody.receipt.id);
    expect(receiptBody.receipt).toMatchObject({
      order_id: orderId,
      order_status: "delivered",
      total_minor: 9000,
      paid_minor: 9000,
      balance_minor: 0,
      generated_for_payment_id: finalPaymentId,
      items: [
        {
          product_name_snapshot: "Cartel histórico",
          variant_name_snapshot: "Formato grande",
          description_snapshot: "Snapshot inicial",
          line_total_minor: 9000,
        },
      ],
    });

    await executor.execute(
      "UPDATE products SET name = ?, base_price_minor_usd = ?, revision = revision + 1 WHERE id = ?",
      ["Producto cambiado", 9999, productId],
    );
    await executor.execute(
      "UPDATE product_variants SET name = ?, price_minor_usd = ? WHERE id = ?",
      ["Variante cambiada", 9999, variantId],
    );

    const reloadedHandler = makeHandler();
    const reloadedQuote = await reloadedHandler(
      request(`/api/v1/quotes/${quoteId}`),
      authorizedEnv(),
    );
    expect(reloadedQuote.status).toBe(200);
    expect((await readBody<{ quote: Record<string, unknown> }>(reloadedQuote)).quote).toMatchObject(
      {
        status: "converted",
        converted_order_id: orderId,
        total_minor: 9000,
        items: [
          {
            product_name_snapshot: "Cartel histórico",
            variant_name_snapshot: "Formato grande",
            listed_unit_price_minor: 5000,
            applied_unit_price_minor: 4500,
            line_total_minor: 9000,
          },
        ],
      },
    );
    const finalOrder = await reloadedHandler(request(`/api/v1/orders/${orderId}`), authorizedEnv());
    expect(finalOrder.status).toBe(200);
    expect(finalOrder.headers.get("etag")).toBe('"6"');
    expect((await readBody<{ order: Record<string, unknown> }>(finalOrder)).order).toMatchObject({
      source_quote_id: quoteId,
      status: "delivered",
      total_minor: 9000,
      paid_minor: 9000,
      balance_minor: 0,
      items: [
        {
          product_name_snapshot: "Cartel histórico",
          variant_name_snapshot: "Formato grande",
          line_total_minor: 9000,
        },
      ],
    });
    const reloadedReceipt = await reloadedHandler(
      request(`/api/v1/orders/${orderId}/receipts`),
      authorizedEnv(),
    );
    expect(reloadedReceipt.status).toBe(200);
    expect(
      (await readBody<{ receipt: Record<string, unknown> }>(reloadedReceipt)).receipt,
    ).toMatchObject({
      id: receiptId,
      order_status: "delivered",
      total_minor: 9000,
      items: [
        {
          product_name_snapshot: "Cartel histórico",
          variant_name_snapshot: "Formato grande",
          line_total_minor: 9000,
        },
      ],
    });

    const sourceCount = await executor.execute(
      "SELECT COUNT(*) AS count FROM orders WHERE source_quote_id = ?",
      [quoteId],
    );
    const quoteEvents = await executor.execute(
      "SELECT COUNT(*) AS count FROM quote_events WHERE quote_id = ? AND event_type = 'converted'",
      [quoteId],
    );
    const orderEvents = await executor.execute(
      "SELECT COUNT(*) AS count FROM order_events WHERE order_id = ? AND event_type IN ('converted', 'status_changed')",
      [orderId],
    );
    const paymentCount = await executor.execute(
      "SELECT COUNT(*) AS count FROM payments WHERE order_id = ?",
      [orderId],
    );
    const documentFiles = await executor.execute("SELECT COUNT(*) AS count FROM document_files");
    const finalState = await executor.execute(
      "SELECT total_minor, paid_minor, balance_minor, status, cut_requested FROM orders WHERE id = ?",
      [orderId],
    );
    expect(Number(sourceCount.rows[0]?.count)).toBe(1);
    expect(Number(quoteEvents.rows[0]?.count)).toBe(1);
    expect(Number(orderEvents.rows[0]?.count)).toBe(3);
    expect(Number(paymentCount.rows[0]?.count)).toBe(2);
    expect(Number(documentFiles.rows[0]?.count)).toBe(0);
    expect(finalState.rows[0]).toMatchObject({
      total_minor: 9000,
      paid_minor: 9000,
      balance_minor: 0,
      status: "delivered",
      cut_requested: 0,
    });
  });
});
