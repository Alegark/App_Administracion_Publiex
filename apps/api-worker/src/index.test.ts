import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";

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

function authorizedHandler() {
  return createWorkerRequestHandler({
    version: "test",
    accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
  });
}

function authorizedEnv() {
  return { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD };
}

function requestWithToken(path: string, token?: string): Request {
  const headers = new Headers();
  if (token) headers.set("cf-access-jwt-assertion", token);

  return new Request(`https://publiex.test${path}`, { headers });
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

describe("api worker", () => {
  it("responde el health check versionado sin datos privados", async () => {
    const response = await createWorkerRequestHandler({ version: "test" })(
      new Request("https://publiex.test/api/v1/health"),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({
      service: "publiex-admin",
      status: "ok",
      version: "test",
    });
  });

  it("devuelve un error uniforme para rutas API desconocidas", async () => {
    const response = await createWorkerRequestHandler()(
      new Request("https://publiex.test/api/v1/no-existe"),
    );
    const body = (await response.json()) as { error: { code: string; request_id: string } };

    expect(response.status).toBe(404);
    expect(body.error.code).toBe("NOT_FOUND");
    expect(body.error.request_id).toBeTruthy();
  });

  it("rechaza la sesion sin identidad de Access", async () => {
    const response = await authorizedHandler()(
      requestWithToken("/api/v1/session"),
      authorizedEnv(),
    );
    const body = (await response.json()) as { error: { code: string } };

    expect(response.status).toBe(401);
    expect(body.error.code).toBe("UNAUTHORIZED");
  });

  it("devuelve la sesion para una identidad valida de Access", async () => {
    const token = await signToken();
    const response = await authorizedHandler()(
      requestWithToken("/api/v1/session", token),
      authorizedEnv(),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      user: { id: "user-1", display_name: "owner@publiex.test", roles: ["owner_admin"] },
    });
  });

  it("protege la ruta de control con Access", async () => {
    const denied = await authorizedHandler()(requestWithToken("/api/v1/control"), authorizedEnv());
    expect(denied.status).toBe(401);

    const token = await signToken();
    const allowed = await authorizedHandler()(
      requestWithToken("/api/v1/control", token),
      authorizedEnv(),
    );
    expect(allowed.status).toBe(200);
    expect(await allowed.json()).toMatchObject({ authorized: true });
  });
});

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

function loadMigrationSql(): string[] {
  const dir = fileURLToPath(new URL("../turso/migrations", import.meta.url));

  return readdirSync(dir)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => readFileSync(path.join(dir, name), "utf8"));
}

describe("control settings (Turso)", () => {
  async function setup() {
    const executor = sqliteExecutor();
    await applyMigrations(
      executor,
      loadMigrationSql().map((sql, index) => ({
        version: String(index + 1).padStart(4, "0"),
        sql,
      })),
    );
    const token = await signToken();
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      turso: { executor },
    });

    return { executor, handler, token };
  }

  function authorizedRequest(url: string, token: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set("cf-access-jwt-assertion", token);

    return new Request(`https://publiex.test${url}`, { ...init, headers });
  }

  it("requiere autenticacion Access", async () => {
    const response = await createWorkerRequestHandler()(
      new Request("https://publiex.test/api/v1/control/settings?key=tasa"),
    );

    expect(response.status).toBe(401);
  });

  it("escribe y lee una configuracion autorizada", async () => {
    const { handler, token } = await setup();

    const put = await handler(
      authorizedRequest("/api/v1/control/settings", token, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key: "tasa", value: "100.50" }),
      }),
      authorizedEnv(),
    );
    expect(put.status).toBe(200);
    expect(await put.json()).toMatchObject({ key: "tasa", value: "100.50", revision: 1 });

    const get = await handler(
      authorizedRequest("/api/v1/control/settings?key=tasa", token),
      authorizedEnv(),
    );
    expect(get.status).toBe(200);
    expect(await get.json()).toMatchObject({ key: "tasa", value: "100.50", revision: 1 });
  });

  it("rechaza un cuerpo invalido", async () => {
    const { handler, token } = await setup();

    const response = await handler(
      authorizedRequest("/api/v1/control/settings", token, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key: "tasa" }),
      }),
      authorizedEnv(),
    );

    expect(response.status).toBe(400);
  });

  it("devuelve 503 cuando la base no esta configurada", async () => {
    const token = await signToken();
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
    });

    const response = await handler(
      authorizedRequest("/api/v1/control/settings?key=tasa", token),
      authorizedEnv(),
    );
    const body = (await response.json()) as { error: { code: string } };

    expect(response.status).toBe(503);
    expect(body.error.code).toBe("SERVICE_UNAVAILABLE");
  });

  it("devuelve 503 cuando Turso falla sin afirmar que guardo", async () => {
    const token = await signToken();
    const failingExecutor: TursoExecutor = {
      async execute() {
        throw new Error("sin conexion");
      },
    };
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      turso: { executor: failingExecutor },
    });

    const response = await handler(
      authorizedRequest("/api/v1/control/settings?key=tasa", token),
      authorizedEnv(),
    );
    const body = (await response.json()) as { error: { code: string } };

    expect(response.status).toBe(503);
    expect(body.error.code).toBe("SERVICE_UNAVAILABLE");
  });
});

describe("marketing campaigns API", () => {
  async function setup() {
    const executor = sqliteExecutor();
    await applyMigrations(
      executor,
      loadMigrationSql().map((sql, index) => ({
        version: String(index + 1).padStart(4, "0"),
        sql,
      })),
    );
    await executor.execute(
      `INSERT INTO customers (
         id, type, name, email, revision, deleted_at, created_at, updated_at
       ) VALUES (?, 'persona', ?, ?, 1, NULL, ?, ?)`,
      [
        "customer-marketing",
        "Carlos",
        "carlos@example.com",
        "2026-08-20T00:00:00.000Z",
        "2026-08-20T00:00:00.000Z",
      ],
    );
    const token = await signToken();
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      turso: {
        executor,
        clock: { nowIso: () => "2026-08-20T00:00:00.000Z", uuid: () => crypto.randomUUID() },
      },
    });
    return { handler, token };
  }

  function authorizedRequest(url: string, token: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set("cf-access-jwt-assertion", token);
    return new Request(`https://publiex.test${url}`, { ...init, headers });
  }

  const campaignInput = {
    name: "Reactivación",
    subject: "Novedades",
    message: "Hola",
    selection: "all",
  };
  const key = "11111111-1111-4111-8111-111111111111";

  it("exige Access y Turso antes de operar campañas", async () => {
    const unauthenticated = await createWorkerRequestHandler()(
      new Request("https://publiex.test/api/v1/marketing/campaigns"),
    );
    expect(unauthenticated.status).toBe(401);
    const token = await signToken();
    const noDatabase = await createWorkerRequestHandler({
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
    })(authorizedRequest("/api/v1/marketing/campaigns", token), authorizedEnv());
    expect(noDatabase.status).toBe(503);
  });

  it("crea con idempotencia, lista resumen, obtiene detalle codificado y actualiza con If-Match", async () => {
    const { handler, token } = await setup();
    const create = await handler(
      authorizedRequest("/api/v1/marketing/campaigns", token, {
        method: "POST",
        headers: { "content-type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify(campaignInput),
      }),
      authorizedEnv(),
    );
    expect(create.status).toBe(201);
    expect(create.headers.get("etag")).toBe('"1"');
    const created = (await create.json()) as { campaign: { id: string } };

    const list = await handler(
      authorizedRequest("/api/v1/marketing/campaigns", token),
      authorizedEnv(),
    );
    expect(list.status).toBe(200);
    const listed = (await list.json()) as {
      campaigns: Array<{ recipient_count: number; recipients?: unknown }>;
    };
    expect(listed).toMatchObject({ campaigns: [{ recipient_count: 1 }] });
    expect(listed.campaigns[0]).not.toHaveProperty("recipients");

    const detail = await handler(
      authorizedRequest(
        `/api/v1/marketing/campaigns/${encodeURIComponent(`${created.campaign.id} / detalle`)}`,
        token,
      ),
      authorizedEnv(),
    );
    expect(detail.status).toBe(404);
    const realDetail = await handler(
      authorizedRequest(
        `/api/v1/marketing/campaigns/${encodeURIComponent(created.campaign.id)}`,
        token,
      ),
      authorizedEnv(),
    );
    expect(realDetail.status).toBe(200);
    expect(realDetail.headers.get("etag")).toBe('"1"');

    const update = await handler(
      authorizedRequest(
        `/api/v1/marketing/campaigns/${encodeURIComponent(created.campaign.id)}`,
        token,
        {
          method: "PATCH",
          headers: {
            "content-type": "application/json",
            "Idempotency-Key": "22222222-2222-4222-8222-222222222222",
            "If-Match": '"1"',
          },
          body: JSON.stringify({ subject: "Nuevo asunto" }),
        },
      ),
      authorizedEnv(),
    );
    expect(update.status).toBe(200);
    expect(update.headers.get("etag")).toBe('"2"');

    const stale = await handler(
      authorizedRequest(`/api/v1/marketing/campaigns/${created.campaign.id}`, token, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "55555555-5555-4555-8555-555555555555",
          "If-Match": '"1"',
        },
        body: JSON.stringify({ subject: "Obsoleto" }),
      }),
      authorizedEnv(),
    );
    expect(stale.status).toBe(409);
    expect(((await stale.json()) as { error: { code: string } }).error.code).toBe(
      "REVISION_CONFLICT",
    );

    const missing = await handler(
      authorizedRequest("/api/v1/marketing/campaigns/inexistente", token, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "66666666-6666-4666-8666-666666666666",
          "If-Match": '"1"',
        },
        body: JSON.stringify({ subject: "No existe" }),
      }),
      authorizedEnv(),
    );
    expect(missing.status).toBe(404);
  });

  it("rechaza métodos, cuerpos, claves e If-Match inválidos y mapea conflictos", async () => {
    const { handler, token } = await setup();
    const method = await handler(
      authorizedRequest("/api/v1/marketing/campaigns", token, { method: "DELETE" }),
      authorizedEnv(),
    );
    expect(method.status).toBe(405);
    const missingKey = await handler(
      authorizedRequest("/api/v1/marketing/campaigns", token, {
        method: "POST",
        body: JSON.stringify(campaignInput),
      }),
      authorizedEnv(),
    );
    expect(missingKey.status).toBe(400);
    const invalidBody = await handler(
      authorizedRequest("/api/v1/marketing/campaigns", token, {
        method: "POST",
        headers: { "Idempotency-Key": key, "content-type": "application/json" },
        body: "not-json",
      }),
      authorizedEnv(),
    );
    expect(invalidBody.status).toBe(400);
    const created = await handler(
      authorizedRequest("/api/v1/marketing/campaigns", token, {
        method: "POST",
        headers: { "Idempotency-Key": key, "content-type": "application/json" },
        body: JSON.stringify(campaignInput),
      }),
      authorizedEnv(),
    );
    const id = ((await created.json()) as { campaign: { id: string } }).campaign.id;
    const noIfMatch = await handler(
      authorizedRequest(`/api/v1/marketing/campaigns/${id}`, token, {
        method: "PATCH",
        headers: {
          "Idempotency-Key": "33333333-3333-4333-8333-333333333333",
          "content-type": "application/json",
        },
        body: JSON.stringify({ subject: "x" }),
      }),
      authorizedEnv(),
    );
    expect(noIfMatch.status).toBe(428);
    const replay = await handler(
      authorizedRequest("/api/v1/marketing/campaigns", token, {
        method: "POST",
        headers: {
          "Idempotency-Key": "44444444-4444-4444-8444-444444444444",
          "content-type": "application/json",
        },
        body: JSON.stringify(campaignInput),
      }),
      authorizedEnv(),
    );
    expect(replay.status).toBe(201);
    const conflict = await handler(
      authorizedRequest("/api/v1/marketing/campaigns", token, {
        method: "POST",
        headers: {
          "Idempotency-Key": "44444444-4444-4444-8444-444444444444",
          "content-type": "application/json",
        },
        body: JSON.stringify({ ...campaignInput, subject: "otro" }),
      }),
      authorizedEnv(),
    );
    expect(conflict.status).toBe(409);
    expect(((await conflict.json()) as { error: { code: string } }).error.code).toBe(
      "IDEMPOTENCY_CONFLICT",
    );
  });
});

describe("category routes (Turso)", () => {
  async function setup() {
    const executor = sqliteExecutor();
    await applyMigrations(
      executor,
      loadMigrationSql().map((sql, index) => ({
        version: String(index + 1).padStart(4, "0"),
        sql,
      })),
    );
    const token = await signToken();
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      turso: { executor },
    });
    return { handler, token };
  }

  function request(url: string, token: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set("cf-access-jwt-assertion", token);
    return new Request(`https://publiex.test${url}`, { ...init, headers });
  }

  it("requiere autenticacion Access", async () => {
    const response = await createWorkerRequestHandler()(
      new Request("https://publiex.test/api/v1/categories"),
    );
    expect(response.status).toBe(401);
  });

  it("crea, lista y desactiva categorias con revision e idempotencia", async () => {
    const { handler, token } = await setup();
    const create = await handler(
      request("/api/v1/categories", token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "33333333-3333-4333-8333-333333333333",
        },
        body: JSON.stringify({ name: " Habladores y Acrílicos " }),
      }),
      authorizedEnv(),
    );
    expect(create.status).toBe(201);
    expect(create.headers.get("etag")).toBe('"1"');
    const created = (await create.json()) as {
      category: { id: string; slug: string; revision: number };
    };
    expect(created.category.slug).toBe("habladores-y-acrilicos");

    const list = await handler(request("/api/v1/categories", token), authorizedEnv());
    expect(list.status).toBe(200);
    expect(await list.json()).toMatchObject({
      categories: [{ id: created.category.id, is_active: true }],
    });

    const update = await handler(
      request(`/api/v1/categories/${created.category.id}`, token, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "If-Match": '"1"',
          "Idempotency-Key": "44444444-4444-4444-8444-444444444444",
        },
        body: JSON.stringify({ is_active: false }),
      }),
      authorizedEnv(),
    );
    expect(update.status).toBe(200);
    expect(update.headers.get("etag")).toBe('"2"');
    expect(await update.json()).toMatchObject({
      category: { id: created.category.id, is_active: false, revision: 2 },
    });
  });
});

describe("customer routes (Turso)", () => {
  async function setup() {
    const executor = sqliteExecutor();
    await applyMigrations(
      executor,
      loadMigrationSql().map((sql, index) => ({
        version: String(index + 1).padStart(4, "0"),
        sql,
      })),
    );
    const token = await signToken();
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      turso: { executor },
    });
    return { executor, handler, token };
  }

  function request(url: string, token: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set("cf-access-jwt-assertion", token);
    return new Request(`https://publiex.test${url}`, { ...init, headers });
  }

  it("valida busqueda, ETag, idempotencia y conflicto de revision", async () => {
    const { handler, token } = await setup();
    const key = "11111111-1111-4111-8111-111111111111";
    const create = await handler(
      request("/api/v1/customers", token, {
        method: "POST",
        headers: { "content-type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify({ type: "persona", name: "Ana Torres", address: "Privada" }),
      }),
      authorizedEnv(),
    );
    expect(create.status).toBe(201);
    expect(create.headers.get("etag")).toBe('"1"');
    const created = (await create.json()) as { customer: { id: string } };

    const replay = await handler(
      request("/api/v1/customers", token, {
        method: "POST",
        headers: { "content-type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify({ type: "persona", name: "Ana Torres", address: "Privada" }),
      }),
      authorizedEnv(),
    );
    expect(replay.status).toBe(201);
    const replayBody = (await replay.json()) as { customer: { id: string } };
    expect(replayBody.customer.id).toBe(created.customer.id);

    const list = await handler(
      request("/api/v1/customers?q=ana&limit=10&offset=0", token),
      authorizedEnv(),
    );
    expect(list.status).toBe(200);
    const listBody = (await list.json()) as {
      total: number;
      limit: number;
      offset: number;
      customers: unknown[];
    };
    expect(listBody).toMatchObject({ total: 1, limit: 10, offset: 0 });
    expect(JSON.stringify(listBody)).not.toContain("Privada");

    const update = await handler(
      request(`/api/v1/customers/${created.customer.id}`, token, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "If-Match": '"1"',
          "Idempotency-Key": "22222222-2222-4222-8222-222222222222",
        },
        body: JSON.stringify({ phone: "0414 123 45 67" }),
      }),
      authorizedEnv(),
    );
    expect(update.status).toBe(200);
    expect(update.headers.get("etag")).toBe('"2"');

    const stale = await handler(
      request(`/api/v1/customers/${created.customer.id}`, token, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "If-Match": '"1"',
          "Idempotency-Key": "33333333-3333-4333-8333-333333333333",
        },
        body: JSON.stringify({ phone: "0415 123 45 67" }),
      }),
      authorizedEnv(),
    );
    expect(stale.status).toBe(409);
    const staleBody = (await stale.json()) as { error: { code: string } };
    expect(staleBody.error.code).toBe("REVISION_CONFLICT");
  });

  it("persiste contacto WhatsApp, recarga la ficha y valida entradas legacy", async () => {
    const { executor, handler, token } = await setup();
    const create = await handler(
      request("/api/v1/customers", token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "15151515-1515-4151-8151-151515151515",
        },
        body: JSON.stringify({
          type: "persona",
          name: "Ana Torres",
          phone: "0414 123 45 67",
          whatsapp_available: true,
          address: "Av. 4",
        }),
      }),
      authorizedEnv(),
    );
    expect(create.status).toBe(201);
    expect(create.headers.get("etag")).toBe('"1"');
    const createBody = (await create.json()) as {
      customer: {
        id: string;
        phone: string | null;
        whatsapp_available: boolean;
        whatsapp_phone: string | null;
        address: string | null;
      };
    };
    expect(createBody.customer).toMatchObject({
      phone: "+584141234567",
      whatsapp_available: true,
      whatsapp_phone: null,
      address: "Av. 4",
    });

    const reloadedHandler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      turso: { executor },
    });
    const reloaded = await reloadedHandler(
      request(`/api/v1/customers/${createBody.customer.id}`, token),
      authorizedEnv(),
    );
    expect(reloaded.status).toBe(200);
    expect(reloaded.headers.get("etag")).toBe('"1"');
    const reloadedBody = (await reloaded.json()) as { customer: typeof createBody.customer };
    expect(reloadedBody.customer).toMatchObject({
      phone: "+584141234567",
      whatsapp_available: true,
      whatsapp_phone: null,
      address: "Av. 4",
    });

    const cleared = await reloadedHandler(
      request(`/api/v1/customers/${createBody.customer.id}`, token, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "If-Match": '"1"',
          "Idempotency-Key": "16161616-1616-4161-8161-161616161616",
        },
        body: JSON.stringify({ phone: null }),
      }),
      authorizedEnv(),
    );
    expect(cleared.status).toBe(200);
    expect(cleared.headers.get("etag")).toBe('"2"');
    const clearedBody = (await cleared.json()) as { customer: typeof createBody.customer };
    expect(clearedBody.customer).toMatchObject({
      phone: null,
      whatsapp_available: false,
      whatsapp_phone: null,
    });

    const invalidPhone = await handler(
      request("/api/v1/customers", token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "17171717-1717-4171-8171-171717171717",
        },
        body: JSON.stringify({ type: "persona", name: "Bea Torres", phone: "123" }),
      }),
      authorizedEnv(),
    );
    expect(invalidPhone.status).toBe(400);
    const invalidPhoneBody = (await invalidPhone.json()) as { error: { code: string } };
    expect(invalidPhoneBody.error.code).toBe("VALIDATION_ERROR");

    const invalidLegacyField = await handler(
      request("/api/v1/customers", token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "18181818-1818-4181-8181-181818181818",
        },
        body: JSON.stringify({
          type: "persona",
          name: "Carlos Torres",
          whatsapp_phone: "04141234567",
        }),
      }),
      authorizedEnv(),
    );
    expect(invalidLegacyField.status).toBe(400);
    const invalidLegacyFieldBody = (await invalidLegacyField.json()) as {
      error: { code: string };
    };
    expect(invalidLegacyFieldBody.error.code).toBe("VALIDATION_ERROR");
  });

  it("rechaza precondiciones, URL malformada y archiva con retry 204", async () => {
    const { handler, token } = await setup();
    const malformed = await handler(request("/api/v1/customers/%E0%A4%A", token), authorizedEnv());
    expect(malformed.status).toBe(400);

    const missing = await handler(
      request("/api/v1/customers", token, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type: "persona", name: "Ana" }),
      }),
      authorizedEnv(),
    );
    expect(missing.status).toBe(400);
    const missingBody = (await missing.json()) as { error: { code: string } };
    expect(missingBody.error.code).toBe("VALIDATION_ERROR");

    const create = await handler(
      request("/api/v1/customers", token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "44444444-4444-4444-8444-444444444444",
        },
        body: JSON.stringify({ type: "empresa", legal_name: "Acme" }),
      }),
      authorizedEnv(),
    );
    const createBody = (await create.json()) as { customer: { id: string } };
    const id = createBody.customer.id;
    const noPrecondition = await handler(
      request(`/api/v1/customers/${id}`, token, {
        method: "DELETE",
        headers: { "Idempotency-Key": "55555555-5555-4555-8555-555555555555" },
      }),
      authorizedEnv(),
    );
    expect(noPrecondition.status).toBe(428);

    const archiveKey = "66666666-6666-4666-8666-666666666666";
    const archived = await handler(
      request(`/api/v1/customers/${id}`, token, {
        method: "DELETE",
        headers: { "If-Match": '"1"', "Idempotency-Key": archiveKey },
      }),
      authorizedEnv(),
    );
    expect(archived.status).toBe(204);
    const retry = await handler(
      request(`/api/v1/customers/${id}`, token, {
        method: "DELETE",
        headers: { "If-Match": '"1"', "Idempotency-Key": archiveKey },
      }),
      authorizedEnv(),
    );
    expect(retry.status).toBe(204);
  });

  it("crea, lista y edita notas con revision optimista", async () => {
    const { handler, token } = await setup();
    const create = await handler(
      request("/api/v1/customers", token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "77777777-7777-4777-8777-777777777777",
        },
        body: JSON.stringify({ type: "persona", name: "Ana" }),
      }),
      authorizedEnv(),
    );
    const createBody = (await create.json()) as { customer: { id: string } };
    const id = createBody.customer.id;
    const note = await handler(
      request(`/api/v1/customers/${id}/notes`, token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "88888888-8888-4888-8888-888888888888",
        },
        body: JSON.stringify({ text: "Llamar", is_important: true }),
      }),
      authorizedEnv(),
    );
    expect(note.status).toBe(201);
    const noteBody = (await note.json()) as { note: { id: string } };
    const noteId = noteBody.note.id;
    const edited = await handler(
      request(`/api/v1/customers/${id}/notes/${noteId}`, token, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "If-Match": '"1"',
          "Idempotency-Key": "99999999-9999-4999-8999-999999999999",
        },
        body: JSON.stringify({ text: "Llamar hoy" }),
      }),
      authorizedEnv(),
    );
    expect(edited.status).toBe(200);
    expect(edited.headers.get("etag")).toBe('"2"');
  });

  it("rechaza editar una nota desde otro cliente y devuelve 404 para notas ausentes", async () => {
    const { handler, token } = await setup();
    const first = await handler(
      request("/api/v1/customers", token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        },
        body: JSON.stringify({ type: "persona", name: "Ana" }),
      }),
      authorizedEnv(),
    );
    const firstBody = (await first.json()) as { customer: { id: string } };
    const second = await handler(
      request("/api/v1/customers", token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        },
        body: JSON.stringify({ type: "persona", name: "Bea" }),
      }),
      authorizedEnv(),
    );
    const secondBody = (await second.json()) as { customer: { id: string } };
    const noteResponse = await handler(
      request(`/api/v1/customers/${secondBody.customer.id}/notes`, token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        },
        body: JSON.stringify({ text: "Privada" }),
      }),
      authorizedEnv(),
    );
    const noteBody = (await noteResponse.json()) as { note: { id: string } };

    const crossCustomer = await handler(
      request(`/api/v1/customers/${firstBody.customer.id}/notes/${noteBody.note.id}`, token, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "If-Match": '"1"',
          "Idempotency-Key": "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
        },
        body: JSON.stringify({ text: "No debe cambiar" }),
      }),
      authorizedEnv(),
    );
    expect(crossCustomer.status).toBe(404);

    const missing = await handler(
      request(`/api/v1/customers/${firstBody.customer.id}/notes/missing-note`, token, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "If-Match": '"1"',
          "Idempotency-Key": "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
        },
        body: JSON.stringify({ text: "No existe" }),
      }),
      authorizedEnv(),
    );
    expect(missing.status).toBe(404);
  });

  it("valida metodos base, ids de nota y revisiones If-Match inseguras", async () => {
    const { handler, token } = await setup();
    const create = await handler(
      request("/api/v1/customers", token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "ffffffff-ffff-4fff-8fff-ffffffffffff",
        },
        body: JSON.stringify({ type: "persona", name: "Ana" }),
      }),
      authorizedEnv(),
    );
    const createBody = (await create.json()) as { customer: { id: string } };
    const baseMethod = await handler(
      request("/api/v1/customers", token, { method: "PUT" }),
      authorizedEnv(),
    );
    expect(baseMethod.status).toBe(405);

    const malformedNote = await handler(
      request(`/api/v1/customers/${createBody.customer.id}/notes/%E0%A4%A`, token),
      authorizedEnv(),
    );
    expect(malformedNote.status).toBe(400);

    const note = await handler(
      request(`/api/v1/customers/${createBody.customer.id}/notes`, token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "12121212-1212-4121-8121-121212121212",
        },
        body: JSON.stringify({ text: "Llamar" }),
      }),
      authorizedEnv(),
    );
    const noteBody = (await note.json()) as { note: { id: string } };
    const unsafeRevision = await handler(
      request(`/api/v1/customers/${createBody.customer.id}/notes/${noteBody.note.id}`, token, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "If-Match": '"9007199254740992"',
          "Idempotency-Key": "13131313-1313-4131-8131-131313131313",
        },
        body: JSON.stringify({ text: "No debe cambiar" }),
      }),
      authorizedEnv(),
    );
    expect(unsafeRevision.status).toBe(428);
  });

  it("mapea el fallo del preflight de cliente de notas a 503", async () => {
    const token = await signToken();
    const failingExecutor: TursoExecutor = {
      async execute() {
        throw new Error("db down");
      },
    };
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      turso: { executor: failingExecutor },
    });

    const response = await handler(request("/api/v1/customers/c-1/notes", token), authorizedEnv());
    const body = (await response.json()) as { error: { code: string; request_id: string } };
    expect(response.status).toBe(503);
    expect(body.error.code).toBe("SERVICE_UNAVAILABLE");
    expect(body.error.request_id).toBeTruthy();
  });
});

describe("product routes (Turso)", () => {
  async function setup() {
    const executor = sqliteExecutor();
    await applyMigrations(
      executor,
      loadMigrationSql().map((sql, index) => ({
        version: String(index + 1).padStart(4, "0"),
        sql,
      })),
    );
    await executor.execute(
      `INSERT INTO categories (id, name, slug, is_active, revision, created_at, updated_at)
       VALUES (?, ?, ?, 1, 1, ?, ?)`,
      [
        "category-1",
        "Carteleras",
        "carteleras",
        "2026-08-20T00:00:00.000Z",
        "2026-08-20T00:00:00.000Z",
      ],
    );
    const token = await signToken();
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      turso: { executor },
    });
    return { executor, handler, token };
  }

  function request(url: string, token: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set("cf-access-jwt-assertion", token);
    return new Request(`https://publiex.test${url}`, { ...init, headers });
  }

  it("protege lista, valida query y completa el flujo con ETag, idempotencia e If-Match", async () => {
    const unauthorized = await createWorkerRequestHandler()(
      new Request("https://publiex.test/api/v1/products"),
    );
    expect(unauthorized.status).toBe(401);
    const unauthorizedDetail = await createWorkerRequestHandler()(
      new Request("https://publiex.test/api/v1/products/missing"),
    );
    expect(unauthorizedDetail.status).toBe(401);
    const unauthorizedMutation = await createWorkerRequestHandler()(
      new Request("https://publiex.test/api/v1/products/missing", {
        method: "PATCH",
        headers: { "If-Match": '"1"', "Idempotency-Key": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
        body: "{}",
      }),
    );
    expect(unauthorizedMutation.status).toBe(401);

    const { executor, handler, token } = await setup();
    const invalidQuery = await handler(
      request("/api/v1/products?unknown=value", token),
      authorizedEnv(),
    );
    expect(invalidQuery.status).toBe(400);
    const invalidAvailability = await handler(
      request("/api/v1/products?web_availability=stock", token),
      authorizedEnv(),
    );
    expect(invalidAvailability.status).toBe(400);

    const create = await handler(
      request("/api/v1/products", token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        },
        body: JSON.stringify({
          name: "Cartelera",
          category_id: "category-1",
          base_price_minor_usd: 0,
          is_web_visible: true,
          variants: [{ sort_order: 1, name: "Pega", price_minor_usd: 0 }],
          keywords: ["Reparación", "CUBOS"],
        }),
      }),
      authorizedEnv(),
    );
    expect(create.status).toBe(201);
    expect(create.headers.get("etag")).toBe('"1"');
    const created = (await create.json()) as { product: { id: string } };

    const replay = await handler(
      request("/api/v1/products", token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        },
        body: JSON.stringify({
          name: "Cartelera",
          category_id: "category-1",
          base_price_minor_usd: 0,
          is_web_visible: true,
          variants: [{ sort_order: 1, name: "Pega", price_minor_usd: 0 }],
          keywords: ["Reparación", "CUBOS"],
        }),
      }),
      authorizedEnv(),
    );
    expect(replay.status).toBe(201);
    const replayBody = (await replay.json()) as { product: { id: string } };
    expect(replayBody.product.id).toBe(created.product.id);

    const replayConflict = await handler(
      request("/api/v1/products", token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        },
        body: JSON.stringify({
          name: "Cartelera Diferente",
          category_id: "category-1",
          base_price_minor_usd: 0,
        }),
      }),
      authorizedEnv(),
    );
    expect(replayConflict.status).toBe(409);

    const duplicateKeywords = await handler(
      request("/api/v1/products", token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "99999999-9999-4999-8999-999999999999",
        },
        body: JSON.stringify({
          name: "Palabras repetidas",
          category_id: "category-1",
          base_price_minor_usd: 0,
          keywords: ["Árbol", "arbol"],
        }),
      }),
      authorizedEnv(),
    );
    expect(duplicateKeywords.status).toBe(400);
    expect(await duplicateKeywords.json()).toMatchObject({
      error: { code: "VALIDATION_ERROR" },
    });

    const list = await handler(
      request("/api/v1/products?q=cart&is_web_visible=true&limit=10&offset=0", token),
      authorizedEnv(),
    );
    expect(list.status).toBe(200);
    expect(await list.json()).toMatchObject({
      total: 1,
      products: [{ id: created.product.id, base_price_minor_usd: 0, variant_count: 1 }],
    });

    const madeToOrderList = await handler(
      request("/api/v1/products?web_availability=made_to_order&is_web_visible=true", token),
      authorizedEnv(),
    );
    expect(madeToOrderList.status).toBe(200);
    expect(await madeToOrderList.json()).toMatchObject({
      total: 1,
      products: [{ id: created.product.id, web_available_quantity: null }],
    });

    const detail = await handler(
      request(`/api/v1/products/${created.product.id}`, token),
      authorizedEnv(),
    );
    expect(detail.status).toBe(200);
    expect(detail.headers.get("etag")).toBe('"1"');
    expect(await detail.json()).toMatchObject({
      product: {
        keywords: [
          {
            sort_order: 1,
            value: "Reparación",
            normalized_value: "reparacion",
          },
          { sort_order: 2, value: "CUBOS", normalized_value: "cubos" },
        ],
      },
    });

    const missingIfMatch = await handler(
      request(`/api/v1/products/${created.product.id}`, token, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        },
        body: JSON.stringify({ is_active: false, keywords: ["Actualizado"] }),
      }),
      authorizedEnv(),
    );
    expect(missingIfMatch.status).toBe(428);

    const update = await handler(
      request(`/api/v1/products/${created.product.id}`, token, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "If-Match": '"1"',
          "Idempotency-Key": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        },
        body: JSON.stringify({ is_active: false, keywords: ["Actualizado"] }),
      }),
      authorizedEnv(),
    );
    expect(update.status).toBe(200);
    expect(update.headers.get("etag")).toBe('"2"');
    const updateBody = (await update.json()) as { product: unknown; request_id: string };

    const updateReplay = await handler(
      request(`/api/v1/products/${created.product.id}`, token, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "If-Match": '"1"',
          "Idempotency-Key": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        },
        body: JSON.stringify({ is_active: false, keywords: ["Actualizado"] }),
      }),
      authorizedEnv(),
    );
    expect(updateReplay.status).toBe(200);
    expect(updateReplay.headers.get("etag")).toBe(update.headers.get("etag"));
    const updateReplayBody = (await updateReplay.json()) as {
      product: unknown;
      request_id: string;
    };
    expect({ ...updateReplayBody, request_id: "per-request" }).toEqual({
      ...updateBody,
      request_id: "per-request",
    });
    expect(updateReplayBody.request_id).toBeTruthy();

    const persistedRevision = await executor.execute("SELECT revision FROM products WHERE id = ?", [
      created.product.id,
    ]);
    const persistedKeywords = await executor.execute(
      "SELECT COUNT(*) AS total FROM product_keywords WHERE product_id = ?",
      [created.product.id],
    );
    expect(Number(persistedRevision.rows[0]?.revision)).toBe(2);
    expect(Number(persistedKeywords.rows[0]?.total)).toBe(1);

    const patchKeyConflict = await handler(
      request(`/api/v1/products/${created.product.id}`, token, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "If-Match": '"1"',
          "Idempotency-Key": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        },
        body: JSON.stringify({ is_active: false, keywords: ["Distinta"] }),
      }),
      authorizedEnv(),
    );
    expect(patchKeyConflict.status).toBe(409);
    expect(await patchKeyConflict.json()).toMatchObject({
      error: { code: "IDEMPOTENCY_CONFLICT" },
    });

    const stale = await handler(
      request(`/api/v1/products/${created.product.id}`, token, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "If-Match": '"1"',
          "Idempotency-Key": "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        },
        body: JSON.stringify({ is_web_visible: false }),
      }),
      authorizedEnv(),
    );
    expect(stale.status).toBe(409);
    expect(await stale.json()).toMatchObject({ error: { code: "REVISION_CONFLICT" } });

    const missingPatch = await handler(
      request("/api/v1/products/missing", token, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "If-Match": '"1"',
          "Idempotency-Key": "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
        },
        body: JSON.stringify({ is_active: false }),
      }),
      authorizedEnv(),
    );
    expect(missingPatch.status).toBe(404);

    const invalidUuid = await handler(
      request("/api/v1/products", token, {
        method: "POST",
        headers: { "content-type": "application/json", "Idempotency-Key": "not-a-uuid" },
        body: JSON.stringify({ name: "Otro", category_id: "category-1", base_price_minor_usd: 0 }),
      }),
      authorizedEnv(),
    );
    expect(invalidUuid.status).toBe(400);

    const invalidJson = await handler(
      request("/api/v1/products", token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
        },
        body: "not-json",
      }),
      authorizedEnv(),
    );
    expect(invalidJson.status).toBe(400);

    const duplicateSlug = await handler(
      request("/api/v1/products", token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "ffffffff-ffff-4fff-8fff-ffffffffffff",
        },
        body: JSON.stringify({
          name: "Otro Nombre",
          slug: "cartelera",
          category_id: "category-1",
          base_price_minor_usd: 0,
        }),
      }),
      authorizedEnv(),
    );
    expect(duplicateSlug.status).toBe(400);
  });

  it("mapea producto inexistente y metodos no permitidos", async () => {
    const { handler, token } = await setup();
    const missing = await handler(request("/api/v1/products/missing", token), authorizedEnv());
    expect(missing.status).toBe(404);
    const method = await handler(
      request("/api/v1/products", token, { method: "PUT" }),
      authorizedEnv(),
    );
    expect(method.status).toBe(405);
  });

  it("mapea Turso no disponible a 503", async () => {
    const token = await signToken();
    const failingExecutor: TursoExecutor = {
      async execute() {
        throw new Error("db down");
      },
    };
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      turso: { executor: failingExecutor },
    });
    const response = await handler(request("/api/v1/products", token), authorizedEnv());
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: { code: "SERVICE_UNAVAILABLE" } });
  });
});

describe("quote routes (Turso)", () => {
  async function setup() {
    const executor = sqliteExecutor();
    await applyMigrations(
      executor,
      loadMigrationSql().map((sql, index) => ({
        version: String(index + 1).padStart(4, "0"),
        sql,
      })),
    );
    const token = await signToken();
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      turso: {
        executor,
        clock: { nowIso: () => "2026-08-22T00:00:00.000Z", uuid: () => crypto.randomUUID() },
      },
    });
    return { handler, token };
  }

  function authorizedRequest(url: string, token: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set("cf-access-jwt-assertion", token);
    return new Request(`https://publiex.test${url}`, { ...init, headers });
  }

  const input = {
    currency: "USD",
    business_date: "2026-08-22",
    customer_id: null,
    customer_name_snapshot: "Cliente",
    contact_phone_snapshot: "+584121234567",
    contact_email_snapshot: null,
    general_discount_minor: 0,
    tax_enabled: false,
    tax_rate_basis_points: 0,
    items: [
      {
        sort_order: 0,
        category_name_snapshot: "Categoria",
        product_name_snapshot: "Personalizado",
        quantity: 1,
        listed_unit_price_minor: 100,
        applied_unit_price_minor: 100,
        is_custom: true,
      },
    ],
  };

  it("protege rutas, crea/lista/detalla con ETag y ejecuta update/close/reopen", async () => {
    const unauthorized = await createWorkerRequestHandler()(
      new Request("https://publiex.test/api/v1/quotes"),
    );
    expect(unauthorized.status).toBe(401);

    const { handler, token } = await setup();
    const key = "11111111-1111-4111-8111-111111111111";
    const created = await handler(
      authorizedRequest("/api/v1/quotes", token, {
        method: "POST",
        headers: { "content-type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify(input),
      }),
      authorizedEnv(),
    );
    expect(created.status).toBe(201);
    expect(created.headers.get("etag")).toBe('"1"');
    const createdBody = (await created.json()) as { quote: { id: string } };
    const id = createdBody.quote.id;

    const list = await handler(authorizedRequest("/api/v1/quotes", token), authorizedEnv());
    expect(list.status).toBe(200);
    const listBody = (await list.json()) as { quotes: Array<Record<string, unknown>> };
    expect(listBody.quotes[0]).not.toHaveProperty("customer_name_snapshot");

    const detail = await handler(
      authorizedRequest(`/api/v1/quotes/${encodeURIComponent(id)}`, token),
      authorizedEnv(),
    );
    expect(detail.status).toBe(200);
    expect(detail.headers.get("etag")).toBe('"1"');

    const updated = await handler(
      authorizedRequest(`/api/v1/quotes/${id}`, token, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "22222222-2222-4222-8222-222222222222",
          "If-Match": '"1"',
        },
        body: JSON.stringify({ ...input, notes: "Nota" }),
      }),
      authorizedEnv(),
    );
    expect(updated.status).toBe(200);
    expect(updated.headers.get("etag")).toBe('"2"');

    const closed = await handler(
      authorizedRequest(`/api/v1/quotes/${id}/close`, token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "33333333-3333-4333-8333-333333333333",
          "If-Match": '"2"',
        },
        body: JSON.stringify({ reason: "No concretada" }),
      }),
      authorizedEnv(),
    );
    expect(closed.status).toBe(200);
    expect(closed.headers.get("etag")).toBe('"3"');

    const reopened = await handler(
      authorizedRequest(`/api/v1/quotes/${id}/reopen`, token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "44444444-4444-4444-8444-444444444444",
          "If-Match": '"3"',
        },
        body: "{}",
      }),
      authorizedEnv(),
    );
    expect(reopened.status).toBe(200);
    expect(reopened.headers.get("etag")).toBe('"4"');
  });

  it("rechaza headers/cuerpos/metodos invalidos y mapea conflictos", async () => {
    const { handler, token } = await setup();
    const calculationFailure = await handler(
      authorizedRequest("/api/v1/quotes", token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "66666666-6666-4666-8666-666666666666",
        },
        body: JSON.stringify({
          ...input,
          items: [
            {
              ...input.items[0],
              listed_unit_price_minor: Number.MAX_SAFE_INTEGER,
              applied_unit_price_minor: Number.MAX_SAFE_INTEGER,
              quantity: 2,
            },
          ],
        }),
      }),
      authorizedEnv(),
    );
    expect(calculationFailure.status).toBe(400);
    const missingKey = await handler(
      authorizedRequest("/api/v1/quotes", token, { method: "POST", body: JSON.stringify(input) }),
      authorizedEnv(),
    );
    expect(missingKey.status).toBe(400);
    const badBody = await handler(
      authorizedRequest("/api/v1/quotes", token, {
        method: "POST",
        headers: { "Idempotency-Key": "not-uuid" },
        body: "{}",
      }),
      authorizedEnv(),
    );
    expect(badBody.status).toBe(400);
    const method = await handler(
      authorizedRequest("/api/v1/quotes", token, { method: "DELETE" }),
      authorizedEnv(),
    );
    expect(method.status).toBe(405);
    const missingIfMatch = await handler(
      authorizedRequest("/api/v1/quotes/missing", token, {
        method: "PATCH",
        headers: { "Idempotency-Key": "55555555-5555-4555-8555-555555555555" },
        body: JSON.stringify(input),
      }),
      authorizedEnv(),
    );
    expect(missingIfMatch.status).toBe(428);
    const missing = await handler(
      authorizedRequest("/api/v1/quotes/missing", token),
      authorizedEnv(),
    );
    expect(missing.status).toBe(404);
  });

  it("devuelve 503 sin Turso", async () => {
    const token = await signToken();
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
    });
    const response = await handler(authorizedRequest("/api/v1/quotes", token), authorizedEnv());
    expect(response.status).toBe(503);
  });
});

describe("order routes (Turso)", () => {
  async function setup() {
    const executor = sqliteExecutor();
    await applyMigrations(
      executor,
      loadMigrationSql().map((sql, index) => ({
        version: String(index + 1).padStart(4, "0"),
        sql,
      })),
    );
    const token = await signToken();
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      turso: {
        executor,
        clock: { nowIso: () => "2026-08-22T00:00:00.000Z", uuid: () => crypto.randomUUID() },
      },
    });
    return { handler, token };
  }

  function authorizedRequest(url: string, token: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set("cf-access-jwt-assertion", token);
    return new Request(`https://publiex.test${url}`, { ...init, headers });
  }

  const input = {
    currency: "USD",
    business_date: "2026-08-22",
    expires_at: null,
    customer_id: null,
    customer_name_snapshot: "Cliente",
    contact_phone_snapshot: "+584121234567",
    contact_email_snapshot: null,
    document_snapshot: null,
    address_snapshot: null,
    payment_terms_snapshot: null,
    delivery_terms_snapshot: null,
    conditions_snapshot: null,
    notes: null,
    general_discount_minor: 0,
    tax_enabled: false,
    tax_rate_basis_points: 0,
    cut_requested: true,
    items: [
      {
        sort_order: 0,
        category_name_snapshot: "Categoria",
        product_name_snapshot: "Personalizado",
        quantity: 1,
        listed_unit_price_minor: 100,
        applied_unit_price_minor: 100,
        is_custom: true,
      },
    ],
  };

  it("protege, crea/lista/detalla y actualiza pedidos con ETag", async () => {
    const unauthorized = await createWorkerRequestHandler()(
      new Request("https://publiex.test/api/v1/orders"),
    );
    expect(unauthorized.status).toBe(401);

    const { handler, token } = await setup();
    const created = await handler(
      authorizedRequest("/api/v1/orders", token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "11111111-1111-4111-8111-111111111111",
        },
        body: JSON.stringify(input),
      }),
      authorizedEnv(),
    );
    expect(created.status).toBe(201);
    expect(created.headers.get("etag")).toBe('"1"');
    const createdBody = (await created.json()) as { order: { id: string } };
    const id = createdBody.order.id;
    const replay = await handler(
      authorizedRequest("/api/v1/orders", token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "11111111-1111-4111-8111-111111111111",
        },
        body: JSON.stringify(input),
      }),
      authorizedEnv(),
    );
    expect(replay.status).toBe(201);
    expect(((await replay.json()) as { order: { id: string } }).order.id).toBe(id);
    const conflict = await handler(
      authorizedRequest("/api/v1/orders", token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "11111111-1111-4111-8111-111111111111",
        },
        body: JSON.stringify({ ...input, notes: "otro" }),
      }),
      authorizedEnv(),
    );
    expect(conflict.status).toBe(409);
    expect(((await conflict.json()) as { error: { code: string } }).error.code).toBe(
      "IDEMPOTENCY_CONFLICT",
    );

    const list = await handler(authorizedRequest("/api/v1/orders", token), authorizedEnv());
    expect(list.status).toBe(200);
    const listBody = (await list.json()) as { orders: Array<Record<string, unknown>> };
    expect(listBody.orders[0]).not.toHaveProperty("customer_name_snapshot");

    const detail = await handler(
      authorizedRequest(`/api/v1/orders/${encodeURIComponent(id)}`, token),
      authorizedEnv(),
    );
    expect(detail.status).toBe(200);
    expect(detail.headers.get("etag")).toBe('"1"');

    const updated = await handler(
      authorizedRequest(`/api/v1/orders/${id}`, token, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "22222222-2222-4222-8222-222222222222",
          "If-Match": '"1"',
        },
        body: JSON.stringify({ ...input, notes: "Nota" }),
      }),
      authorizedEnv(),
    );
    expect(updated.status).toBe(200);
    expect(updated.headers.get("etag")).toBe('"2"');
  });

  it("ejecuta acciones, conversion y errores uniformes", async () => {
    const { handler, token } = await setup();
    const created = await handler(
      authorizedRequest("/api/v1/orders", token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "33333333-3333-4333-8333-333333333333",
        },
        body: JSON.stringify(input),
      }),
      authorizedEnv(),
    );
    const id = ((await created.json()) as { order: { id: string } }).order.id;
    const status = await handler(
      authorizedRequest(`/api/v1/orders/${id}/status`, token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "44444444-4444-4444-8444-444444444444",
          "If-Match": '"1"',
        },
        body: JSON.stringify({ status: "done" }),
      }),
      authorizedEnv(),
    );
    expect(status.status).toBe(200);
    expect(status.headers.get("etag")).toBe('"2"');

    const cutConflict = await handler(
      authorizedRequest(`/api/v1/orders/${id}/cut-requested`, token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "55555555-5555-4555-8555-555555555555",
          "If-Match": '"2"',
        },
        body: JSON.stringify({ requested: true }),
      }),
      authorizedEnv(),
    );
    expect(cutConflict.status).toBe(409);
    expect(((await cutConflict.json()) as { error: { code: string } }).error.code).toBe(
      "INVALID_TRANSITION",
    );

    const quote = await handler(
      authorizedRequest("/api/v1/quotes", token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "66666666-6666-4666-8666-666666666666",
        },
        body: JSON.stringify({ ...input, cut_requested: undefined }),
      }),
      authorizedEnv(),
    );
    expect(quote.status).toBe(201);
    const quoteId = ((await quote.json()) as { quote: { id: string } }).quote.id;
    const arrayBody = await handler(
      authorizedRequest(`/api/v1/orders/from-quote/${encodeURIComponent(quoteId)}`, token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "99999999-9999-4999-8999-999999999999",
        },
        body: "[]",
      }),
      authorizedEnv(),
    );
    expect(arrayBody.status).toBe(400);
    expect(((await arrayBody.json()) as { error: { code: string } }).error.code).toBe(
      "VALIDATION_ERROR",
    );
    const converted = await handler(
      authorizedRequest(`/api/v1/orders/from-quote/${encodeURIComponent(quoteId)}`, token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "77777777-7777-4777-8777-777777777777",
        },
        body: "{}",
      }),
      authorizedEnv(),
    );
    expect(converted.status).toBe(201);
    expect(converted.headers.get("etag")).toBe('"1"');

    const missingIfMatch = await handler(
      authorizedRequest(`/api/v1/orders/${id}`, token, {
        method: "PATCH",
        headers: { "Idempotency-Key": "88888888-8888-4888-8888-888888888888" },
        body: JSON.stringify(input),
      }),
      authorizedEnv(),
    );
    expect(missingIfMatch.status).toBe(428);
  });
});
