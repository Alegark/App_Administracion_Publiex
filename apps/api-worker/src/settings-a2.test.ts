import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";

import {
  COMPANY_PROFILE_ENDPOINT,
  DOCUMENT_SETTINGS_ENDPOINT,
  QUOTES_ENDPOINT,
  type CompanyProfileResponse,
  type DocumentSettingsResponse,
} from "@publiex/api-contract";
import { createWorkerRequestHandler } from "./index";
import type { Jwk } from "./access-auth";
import { applyMigrations } from "./migrate";
import type { TursoExecutor } from "./turso";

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

function migrationSql(): string[] {
  const dir = fileURLToPath(new URL("../turso/migrations", import.meta.url));
  return readdirSync(dir)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => readFileSync(path.join(dir, name), "utf8"));
}

function authorizedRequest(pathname: string, token: string, init: RequestInit = {}): Request {
  const headers = new Headers(init.headers);
  headers.set("cf-access-jwt-assertion", token);
  return new Request(`https://publiex.test${pathname}`, { ...init, headers });
}

async function setup() {
  const executor = sqliteExecutor();
  await applyMigrations(
    executor,
    migrationSql().map((sql, index) => ({ version: String(index + 1).padStart(4, "0"), sql })),
  );
  const token = await signToken();
  const handler = createWorkerRequestHandler({
    version: "test",
    accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
    turso: {
      executor,
      clock: { nowIso: () => "2026-08-27T12:00:00.000Z", uuid: () => crypto.randomUUID() },
    },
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

describe("SET-A2 company and document settings API", () => {
  it("requires Access for the new company endpoint", async () => {
    const response = await createWorkerRequestHandler()(
      new Request(`https://publiex.test${COMPANY_PROFILE_ENDPOINT}`),
    );
    expect(response.status).toBe(401);
  });

  it("returns default company and document settings from Turso", async () => {
    const { handler, token } = await setup();
    const companyResponse = await handler(authorizedRequest(COMPANY_PROFILE_ENDPOINT, token), {
      ACCESS_TEAM_DOMAIN: TEAM,
      ACCESS_AUD: AUD,
    });
    const documentsResponse = await handler(authorizedRequest(DOCUMENT_SETTINGS_ENDPOINT, token), {
      ACCESS_TEAM_DOMAIN: TEAM,
      ACCESS_AUD: AUD,
    });

    expect(companyResponse.status).toBe(200);
    expect(((await companyResponse.json()) as CompanyProfileResponse).trade_name).toBe(
      "Publiex Maracaibo",
    );
    expect(documentsResponse.status).toBe(200);
    const documents = (await documentsResponse.json()) as DocumentSettingsResponse;
    expect(documents.tax_enabled).toBe(true);
    expect(documents.tax_rate_basis_points).toBe(1600);
    expect(documents.sequences).toHaveLength(3);
  });

  it("updates company data and keeps the optimistic revision", async () => {
    const { handler, token } = await setup();
    const read = await handler(authorizedRequest(COMPANY_PROFILE_ENDPOINT, token), {
      ACCESS_TEAM_DOMAIN: TEAM,
      ACCESS_AUD: AUD,
    });
    const current = (await read.json()) as CompanyProfileResponse;
    const companyRequest = {
      legal_name: current.legal_name,
      trade_name: current.trade_name,
      tax_id: current.tax_id,
      phone: current.phone,
      email: current.email,
      address: current.address,
      city: current.city,
      bank_details: current.bank_details,
      payment_details: current.payment_details,
      logo_object_key: current.logo_object_key,
      revision: current.revision,
    };
    const update = await handler(
      authorizedRequest(COMPANY_PROFILE_ENDPOINT, token, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...companyRequest,
          trade_name: "Publiex Actualizado",
        }),
      }),
      { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD },
    );

    expect(update.status).toBe(200);
    expect(await update.json()).toMatchObject({ trade_name: "Publiex Actualizado", revision: 2 });
  });

  it("rejects invalid company email and stale company revision", async () => {
    const { handler, token } = await setup();
    const read = await handler(authorizedRequest(COMPANY_PROFILE_ENDPOINT, token), {
      ACCESS_TEAM_DOMAIN: TEAM,
      ACCESS_AUD: AUD,
    });
    const current = (await read.json()) as CompanyProfileResponse;
    const companyRequest = {
      legal_name: current.legal_name,
      trade_name: current.trade_name,
      tax_id: current.tax_id,
      phone: current.phone,
      email: current.email,
      address: current.address,
      city: current.city,
      bank_details: current.bank_details,
      payment_details: current.payment_details,
      logo_object_key: current.logo_object_key,
      revision: current.revision,
    };
    const invalid = await handler(
      authorizedRequest(COMPANY_PROFILE_ENDPOINT, token, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...companyRequest,
          email: "not-an-email",
        }),
      }),
      { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD },
    );
    expect(invalid.status).toBe(400);

    const stale = await handler(
      authorizedRequest(COMPANY_PROFILE_ENDPOINT, token, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...companyRequest, revision: 99 }),
      }),
      { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD },
    );
    expect(stale.status).toBe(409);
  });

  it("updates document defaults and sequences while rejecting an invalid tax rate", async () => {
    const { handler, token } = await setup();
    const read = await handler(authorizedRequest(DOCUMENT_SETTINGS_ENDPOINT, token), {
      ACCESS_TEAM_DOMAIN: TEAM,
      ACCESS_AUD: AUD,
    });
    const current = (await read.json()) as DocumentSettingsResponse;
    const documentRequest = {
      tax_enabled: current.tax_enabled,
      tax_rate_basis_points: current.tax_rate_basis_points,
      default_payment_method: current.default_payment_method,
      default_delivery_note: current.default_delivery_note,
      default_terms: current.default_terms,
      revision: current.revision,
      sequences: current.sequences.map(
        ({ document_type, prefix, next_value, padding, revision }) => ({
          document_type,
          prefix,
          next_value,
          padding,
          revision,
        }),
      ),
    };
    const update = await handler(
      authorizedRequest(DOCUMENT_SETTINGS_ENDPOINT, token, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...documentRequest,
          tax_enabled: false,
          tax_rate_basis_points: 0,
          default_payment_method: "Transferencia",
          default_delivery_note: "Entrega en 7 días.",
          default_terms: "Válido por 15 días.",
          sequences: documentRequest.sequences.map((sequence) => ({
            ...sequence,
            prefix: sequence.document_type === "receipt" ? "R-" : sequence.prefix,
          })),
        }),
      }),
      { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD },
    );
    expect(update.status).toBe(200);
    expect(await update.json()).toMatchObject({ tax_enabled: false, revision: 2 });

    const invalid = await handler(
      authorizedRequest(DOCUMENT_SETTINGS_ENDPOINT, token, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...documentRequest, tax_rate_basis_points: 10001 }),
      }),
      { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD },
    );
    expect(invalid.status).toBe(400);
  });

  it("marca números emitidos y bloquea cambios de formato o retrocesos", async () => {
    const { handler, token } = await setup();
    const env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD };
    const initialResponse = await handler(
      authorizedRequest(DOCUMENT_SETTINGS_ENDPOINT, token),
      env,
    );
    const initial = (await initialResponse.json()) as DocumentSettingsResponse;
    expect(initial.sequences.find((sequence) => sequence.document_type === "quote")).toMatchObject({
      has_issued_documents: false,
    });

    const create = await handler(
      authorizedRequest(QUOTES_ENDPOINT, token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "88888888-8888-4888-8888-888888888888",
        },
        body: JSON.stringify({
          currency: "USD",
          business_date: "2026-08-27",
          customer_id: null,
          customer_name_snapshot: null,
          contact_phone_snapshot: null,
          contact_email_snapshot: null,
          general_discount_minor: 0,
          tax_enabled: false,
          tax_rate_basis_points: 0,
          items: [
            {
              sort_order: 0,
              category_name_snapshot: "Prueba",
              product_name_snapshot: "Documento",
              quantity: 1,
              listed_unit_price_minor: 100,
              applied_unit_price_minor: 100,
              is_custom: true,
            },
          ],
        }),
      }),
      env,
    );
    expect(create.status).toBe(201);

    const emittedResponse = await handler(
      authorizedRequest(DOCUMENT_SETTINGS_ENDPOINT, token),
      env,
    );
    const emitted = (await emittedResponse.json()) as DocumentSettingsResponse;
    const quoteSequence = emitted.sequences.find((sequence) => sequence.document_type === "quote");
    if (!quoteSequence) throw new Error("falta secuencia de cotizaciones");
    expect(quoteSequence.has_issued_documents).toBe(true);

    const formatChange = await handler(
      authorizedRequest(DOCUMENT_SETTINGS_ENDPOINT, token, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          tax_enabled: emitted.tax_enabled,
          tax_rate_basis_points: emitted.tax_rate_basis_points,
          default_payment_method: emitted.default_payment_method,
          default_delivery_note: emitted.default_delivery_note,
          default_terms: emitted.default_terms,
          revision: emitted.revision,
          sequences: emitted.sequences.map(
            ({ document_type, prefix, next_value, padding, revision }) => ({
              document_type,
              prefix: document_type === "quote" ? "Q-" : prefix,
              next_value,
              padding,
              revision,
            }),
          ),
        }),
      }),
      env,
    );
    expect(formatChange.status).toBe(400);

    const retreat = await handler(
      authorizedRequest(DOCUMENT_SETTINGS_ENDPOINT, token, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          tax_enabled: emitted.tax_enabled,
          tax_rate_basis_points: emitted.tax_rate_basis_points,
          default_payment_method: emitted.default_payment_method,
          default_delivery_note: emitted.default_delivery_note,
          default_terms: emitted.default_terms,
          revision: emitted.revision,
          sequences: emitted.sequences.map(
            ({ document_type, prefix, next_value, padding, revision }) => ({
              document_type,
              prefix,
              next_value: document_type === "quote" ? 1 : next_value,
              padding,
              revision,
            }),
          ),
        }),
      }),
      env,
    );
    expect(retreat.status).toBe(400);
  });
});
