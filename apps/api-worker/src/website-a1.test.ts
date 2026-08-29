import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";

import {
  WEBSITE_ENDPOINT,
  WEBSITE_PUBLICATION_ENDPOINT,
  WEBSITE_RATE_ENDPOINT,
  type WebsiteOverviewResponse,
  type WebsitePublicationResponse,
  type WebsiteRateResponse,
} from "@publiex/api-contract";
import { createWorkerRequestHandler } from "./index";
import type { Jwk } from "./access-auth";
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

function authorizedEnv() {
  return { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD };
}

async function setup() {
  const executor = sqliteExecutor();
  await applyMigrations(executor, loadMigrations());
  let sequence = 0;
  const clock: TursoClock = {
    nowIso: () => "2026-08-27T12:00:00.000Z",
    uuid: () => `website-a1-${++sequence}`,
  };
  const token = await signToken();
  const handler = createWorkerRequestHandler({
    version: "test",
    accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
    turso: { executor, clock },
  });
  return { handler, token, executor };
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

describe("WEB-A1 control privado de Página web", () => {
  it("protege el resumen y devuelve la configuración inicial desde Turso", async () => {
    const denied = await createWorkerRequestHandler()(
      new Request(`https://publiex.test${WEBSITE_ENDPOINT}`),
    );
    expect(denied.status).toBe(401);

    const { handler, token } = await setup();
    const response = await handler(authorizedRequest(WEBSITE_ENDPOINT, token), authorizedEnv());
    expect(response.status).toBe(200);
    const body = (await response.json()) as WebsiteOverviewResponse;
    expect(body.rate).toBeNull();
    expect(body.publication).toMatchObject({
      status: "offline",
      automatic_publish: false,
      products_total: 0,
      products_visible: 0,
      images_total: 0,
      revision: 1,
    });
  });

  it("crea la primera tasa en centésimas y conserva historial", async () => {
    const { handler, token } = await setup();
    const update = await handler(
      authorizedRequest(WEBSITE_RATE_ENDPOINT, token, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ves_minor_per_usd: 10050,
          source: "manual",
          expected_revision: null,
        }),
      }),
      authorizedEnv(),
    );
    expect(update.status).toBe(200);
    const first = (await update.json()) as WebsiteRateResponse;
    expect(first.current).toMatchObject({ ves_minor_per_usd: 10050, revision: 1 });
    expect(first.history).toHaveLength(1);

    const stale = await handler(
      authorizedRequest(WEBSITE_RATE_ENDPOINT, token, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ves_minor_per_usd: 10100,
          source: "manual",
          expected_revision: null,
        }),
      }),
      authorizedEnv(),
    );
    expect(stale.status).toBe(409);

    const second = await handler(
      authorizedRequest(WEBSITE_RATE_ENDPOINT, token, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ves_minor_per_usd: 10100, source: "BCV", expected_revision: 1 }),
      }),
      authorizedEnv(),
    );
    expect(second.status).toBe(200);
    const history = (await second.json()) as WebsiteRateResponse;
    expect(history.current).toMatchObject({ ves_minor_per_usd: 10100, revision: 2, source: "BCV" });
    expect(history.history).toHaveLength(2);
  });

  it("actualiza publicación automática con revisión optimista y audita el cambio", async () => {
    const { handler, token, executor } = await setup();
    const update = await handler(
      authorizedRequest(WEBSITE_PUBLICATION_ENDPOINT, token, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ automatic_publish: true, revision: 1 }),
      }),
      authorizedEnv(),
    );
    expect(update.status).toBe(200);
    const body = (await update.json()) as WebsitePublicationResponse;
    expect(body.publication).toMatchObject({ automatic_publish: true, revision: 2 });

    const stale = await handler(
      authorizedRequest(WEBSITE_PUBLICATION_ENDPOINT, token, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ automatic_publish: false, revision: 1 }),
      }),
      authorizedEnv(),
    );
    expect(stale.status).toBe(409);

    const audit = await executor.execute(
      "SELECT entity_type, action, request_id FROM audit_log WHERE entity_type = ?",
      ["website_settings"],
    );
    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0]).toMatchObject({ entity_type: "website_settings", action: "update" });
  });
});
