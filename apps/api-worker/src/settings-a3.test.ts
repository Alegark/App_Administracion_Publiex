import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";

import {
  EXPORT_SETTINGS_ENDPOINT,
  PAYMENT_METHOD_SETTINGS_ENDPOINT,
  REMINDER_SETTINGS_ENDPOINT,
  type ExportSettingsResponse,
  type PaymentMethodSettingsResponse,
  type ReminderSettingsResponse,
} from "@publiex/api-contract";

import type { Jwk } from "./access-auth";
import { createWorkerRequestHandler } from "./index";
import { applyMigrations } from "./migrate";
import { PaymentMethodSettingsRepository } from "./payment-method-settings-repository";
import { ReminderSettingsRepository } from "./reminder-settings-repository";
import { ExportSettingsRepository } from "./export-settings-repository";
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

function sqliteExecutor(): TursoExecutor {
  const db = new DatabaseSync(":memory:");
  const execute = async (sql: string, args: readonly unknown[] = []) => {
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
  const directory = fileURLToPath(new URL("../turso/migrations", import.meta.url));
  return readdirSync(directory)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => ({
      version: name.split("_")[0] ?? "",
      sql: readFileSync(path.join(directory, name), "utf8"),
    }));
}

function authorizedRequest(pathname: string, token: string, init: RequestInit = {}): Request {
  const headers = new Headers(init.headers);
  headers.set("cf-access-jwt-assertion", token);
  return new Request(`https://publiex.test${pathname}`, { ...init, headers });
}

async function setup() {
  const executor = sqliteExecutor();
  await applyMigrations(executor, loadMigrations());
  let sequence = 0;
  const clock: TursoClock = {
    nowIso: () => "2026-08-27T12:00:00.000Z",
    uuid: () => `settings-a3-${++sequence}`,
  };
  const token = await signToken();
  const handler = createWorkerRequestHandler({
    version: "test",
    accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
    turso: { executor, clock },
  });
  return { executor, handler, token, clock };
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

describe("SET-A3 persistencia y API", () => {
  it("crea defaults de recordatorios y métodos sin convertir cuentas en secretos", async () => {
    const { executor } = await setup();
    const reminders = await new ReminderSettingsRepository(executor).get();
    const payments = await new PaymentMethodSettingsRepository(executor).get();

    expect(reminders).toMatchObject({
      order_done_not_delivered_days: 3,
      quote_review_days: 3,
      inactive_customer_months: 6,
      email_after_done_enabled: false,
      revision: 1,
    });
    expect(payments.methods).toHaveLength(5);
    expect(payments.accounts).toEqual([]);
  });

  it("actualiza recordatorios con conflicto optimista y deja auditoría", async () => {
    const { executor, clock } = await setup();
    const repository = new ReminderSettingsRepository(executor, clock);
    const current = await repository.get();
    if (!current) throw new Error("faltan defaults");

    const updated = await repository.put(
      {
        order_done_not_delivered_days: current.order_done_not_delivered_days,
        quote_review_days: current.quote_review_days,
        inactive_customer_months: current.inactive_customer_months,
        email_after_done_enabled: true,
        revision: current.revision,
      },
      "user-1",
      "request-reminder",
    );
    expect(updated.revision).toBe(2);
    expect(updated.email_after_done_enabled).toBe(true);
    await expect(
      repository.put(
        {
          order_done_not_delivered_days: current.order_done_not_delivered_days,
          quote_review_days: 4,
          inactive_customer_months: current.inactive_customer_months,
          email_after_done_enabled: current.email_after_done_enabled,
          revision: current.revision,
        },
        "user-1",
        "request-stale",
      ),
    ).rejects.toThrow("modificado");
    const audit = await executor.execute(
      "SELECT entity_type, entity_id, action FROM audit_log WHERE entity_type = ?",
      ["reminder_settings"],
    );
    expect(audit.rows).toHaveLength(1);
  });

  it("actualiza etiquetas/orden y crea una cuenta sin alterar código ni moneda", async () => {
    const { executor, clock } = await setup();
    const repository = new PaymentMethodSettingsRepository(executor, clock);
    const current = await repository.get();
    const cash = current.methods.find((method) => method.code === "CASH_USD");
    if (!cash) throw new Error("falta método seed");

    const updated = await repository.put(
      {
        methods: current.methods.map(
          ({ code, label, currency, is_active, display_order, revision }) =>
            code === cash.code
              ? { code, label: "Caja USD", currency, is_active, display_order: 9, revision }
              : { code, label, currency, is_active, display_order, revision },
        ),
        accounts: [
          {
            id: null,
            method_code: cash.code,
            label: "Caja principal",
            details: "Solo mostrar al operador",
            is_active: true,
            display_order: 1,
            revision: 0,
          },
        ],
      },
      "user-1",
      "request-payments",
    );
    expect(updated.methods.find((method) => method.code === cash.code)).toMatchObject({
      label: "Caja USD",
      display_order: 9,
      revision: 2,
    });
    expect(updated.accounts[0]).toMatchObject({
      method_code: "CASH_USD",
      details: "Solo mostrar al operador",
      revision: 1,
    });
    await expect(
      repository.put(
        {
          methods: current.methods.map(
            ({ code, label, currency, is_active, display_order, revision }) =>
              code === cash.code
                ? { code, label, currency: "VES", is_active, display_order, revision }
                : { code, label, currency, is_active, display_order, revision },
          ),
          accounts: [],
        },
        "user-1",
        "request-invalid",
      ),
    ).rejects.toThrow();
    const audit = await executor.execute(
      "SELECT entity_type FROM audit_log WHERE entity_type IN (?, ?)",
      ["payment_method_settings", "payment_method_accounts"],
    );
    expect(audit.rows.length).toBeGreaterThanOrEqual(1);
  });

  it("crea métodos nuevos con revisión cero y conserva su código para pagos futuros", async () => {
    const { executor, clock } = await setup();
    const repository = new PaymentMethodSettingsRepository(executor, clock);
    const current = await repository.get();
    const code = "CUSTOM_ZELLE";

    const created = await repository.put(
      {
        methods: [
          ...current.methods.map(
            ({ code, label, currency, is_active, display_order, revision }) => ({
              code,
              label,
              currency,
              is_active,
              display_order,
              revision,
            }),
          ),
          {
            code,
            label: "Zelle",
            currency: "USD",
            is_active: true,
            display_order: 6,
            revision: 0,
          },
        ],
        accounts: [],
      },
      "user-1",
      "request-new-method",
    );
    const added = created.methods.find((method) => method.code === code);
    expect(added).toMatchObject({
      label: "Zelle",
      currency: "USD",
      is_active: true,
      display_order: 6,
      revision: 1,
    });

    const renamed = await repository.put(
      {
        methods: created.methods.map(
          ({ code, label, currency, is_active, display_order, revision }) =>
            code === "CUSTOM_ZELLE"
              ? { code, label: "Pago Zelle", currency, is_active, display_order, revision }
              : { code, label, currency, is_active, display_order, revision },
        ),
        accounts: [],
      },
      "user-1",
      "request-rename-method",
    );
    expect(renamed.methods.find((method) => method.code === code)).toMatchObject({
      label: "Pago Zelle",
      revision: 2,
    });
    const settings = await executor.execute(
      "SELECT code, revision FROM payment_method_settings WHERE code = ?",
      [code],
    );
    expect(settings.rows).toEqual([{ code, revision: 2 }]);
  });

  it("expone ambos endpoints protegidos con Access", async () => {
    const denied = await createWorkerRequestHandler()(
      new Request(`https://publiex.test${REMINDER_SETTINGS_ENDPOINT}`),
    );
    expect(denied.status).toBe(401);

    const { handler, token } = await setup();
    const reminderResponse = await handler(authorizedRequest(REMINDER_SETTINGS_ENDPOINT, token), {
      ACCESS_TEAM_DOMAIN: TEAM,
      ACCESS_AUD: AUD,
    });
    const paymentResponse = await handler(
      authorizedRequest(PAYMENT_METHOD_SETTINGS_ENDPOINT, token),
      { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD },
    );
    expect(reminderResponse.status).toBe(200);
    expect(((await reminderResponse.json()) as ReminderSettingsResponse).request_id).toEqual(
      expect.any(String),
    );
    expect(paymentResponse.status).toBe(200);
    expect(((await paymentResponse.json()) as PaymentMethodSettingsResponse).methods).toHaveLength(
      5,
    );
  });

  it("actualiza recordatorios por HTTP y rechaza secretos en métodos de pago", async () => {
    const { handler, token } = await setup();
    const accessOptions = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD };
    const reminderGet = await handler(
      authorizedRequest(REMINDER_SETTINGS_ENDPOINT, token),
      accessOptions,
    );
    const reminder = (await reminderGet.json()) as ReminderSettingsResponse;
    const reminderPut = await handler(
      authorizedRequest(REMINDER_SETTINGS_ENDPOINT, token, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          order_done_not_delivered_days: 5,
          quote_review_days: 4,
          inactive_customer_months: 8,
          email_after_done_enabled: false,
          revision: reminder.revision,
        }),
      }),
      accessOptions,
    );
    expect(reminderPut.status).toBe(200);
    expect(((await reminderPut.json()) as ReminderSettingsResponse).revision).toBe(2);

    const paymentGet = await handler(
      authorizedRequest(PAYMENT_METHOD_SETTINGS_ENDPOINT, token),
      accessOptions,
    );
    const paymentSettings = (await paymentGet.json()) as PaymentMethodSettingsResponse;
    const firstMethod = paymentSettings.methods[0];
    if (!firstMethod) throw new Error("falta método seed");
    const invalidPaymentPut = await handler(
      authorizedRequest(PAYMENT_METHOD_SETTINGS_ENDPOINT, token, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          methods: [
            {
              code: firstMethod.code,
              label: firstMethod.label,
              currency: firstMethod.currency,
              is_active: firstMethod.is_active,
              display_order: firstMethod.display_order,
              revision: firstMethod.revision,
              secret: "no guardar",
            },
          ],
          accounts: [],
        }),
      }),
      accessOptions,
    );
    expect(invalidPaymentPut.status).toBe(400);
  });
});

describe("SET-A4 exportes de configuración", () => {
  it("crea una preferencia de carpeta vacía y la actualiza con revisión optimista", async () => {
    const { executor, clock } = await setup();
    const repository = new ExportSettingsRepository(executor, clock);
    const current = await repository.get();
    expect(current).toMatchObject({ default_folder: "", revision: 1 });
    if (!current) throw new Error("faltan defaults de exportes");

    const updated = await repository.put(
      { default_folder: "Descargas/Publiex", revision: current.revision },
      "user-1",
      "request-exports",
    );
    expect(updated).toMatchObject({ default_folder: "Descargas/Publiex", revision: 2 });
    await expect(
      repository.put({ default_folder: "otra", revision: current.revision }, "user-1", "stale"),
    ).rejects.toThrow("modificado");
    const audit = await executor.execute(
      "SELECT entity_type, entity_id, action FROM audit_log WHERE entity_type = ?",
      ["export_settings"],
    );
    expect(audit.rows).toHaveLength(1);
  });

  it("protege el endpoint de exportes y no acepta campos secretos", async () => {
    const denied = await createWorkerRequestHandler()(
      new Request(`https://publiex.test${EXPORT_SETTINGS_ENDPOINT}`),
    );
    expect(denied.status).toBe(401);

    const { handler, token } = await setup();
    const accessOptions = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD };
    const getResponse = await handler(
      authorizedRequest(EXPORT_SETTINGS_ENDPOINT, token),
      accessOptions,
    );
    expect(getResponse.status).toBe(200);
    const current = (await getResponse.json()) as ExportSettingsResponse;
    const putResponse = await handler(
      authorizedRequest(EXPORT_SETTINGS_ENDPOINT, token, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          default_folder: "Descargas/Publiex",
          revision: current.revision,
          secret: "no guardar",
        }),
      }),
      accessOptions,
    );
    expect(putResponse.status).toBe(400);
  });
});
