import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";

import {
  CATALOG_BANNERS_ENDPOINT,
  CATALOG_ANALYTICS_EVENTS_ENDPOINT,
  CATALOG_CATEGORIES_ENDPOINT,
  CATALOG_EXCHANGE_RATE_ENDPOINT,
  CATALOG_PRODUCTS_ENDPOINT,
  MARKETING_AUDIENCE_ENDPOINT,
  MARKETING_CAMPAIGNS_ENDPOINT,
  marketingCampaignResultsEndpoint,
  marketingEmailDispatchEndpoint,
  marketingEmailPauseEndpoint,
  MARKETING_EMAIL_CONSENTS_ENDPOINT,
  MARKETING_TEMPLATES_ENDPOINT,
  REPORTS_ENDPOINT,
  QUOTE_RETENTION_SETTINGS_ENDPOINT,
  isApiErrorBody,
  isQuoteRetentionSettingsResponse,
  WEBSITE_BANNERS_ENDPOINT,
  WEBSITE_BANNERS_ORDER_ENDPOINT,
  WEBSITE_ANALYTICS_ENDPOINT,
  GOOGLE_CONTACTS_STATUS_ENDPOINT,
  GOOGLE_CONTACTS_OAUTH_START_ENDPOINT,
  GOOGLE_CONTACTS_DISCONNECT_ENDPOINT,
  GOOGLE_CONTACTS_SYNC_ENDPOINT,
  GOOGLE_CONTACTS_PROPOSALS_ENDPOINT,
  GOOGLE_CONTACTS_CONFIRM_ENDPOINT,
  isGoogleContactsStatusResponse,
  isGoogleContactsOAuthStartResponse,
} from "@publiex/api-contract";
import { createWorkerRequestHandler } from "./index";
import type { Jwk } from "./access-auth";
import { applyMigrations } from "./migrate";
import { ProductMediaRepository } from "./product-media-repository";
import type { TursoExecutor } from "./turso";
import type { MediaObjectReader, MediaObjectStore } from "./media-upload";
import { bootstrapOwnerAdmin } from "./internal-auth";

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

async function signToken(overrides: Record<string, unknown> = {}): Promise<string> {
  const header = { alg: "RS256", typ: "JWT", kid: "test-key" };
  const payload = {
    sub: "user-1",
    email: "owner@publiex.test",
    iss: ISSUER,
    aud: AUD,
    type: "app",
    exp: NOW_SECONDS + 300,
    ...overrides,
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

function auth0Env() {
  return {
    AUTH0_ENABLED: "true",
    AUTH0_DOMAIN: "publiex-test.us.auth0.com",
    AUTH0_CLIENT_ID: "auth0-client-id",
    AUTH0_CLIENT_SECRET: "auth0-client-secret",
    AUTH0_REDIRECT_URI: "https://publiex.test/auth/callback",
    AUTH0_POST_LOGOUT_REDIRECT_URI: "https://publiex.test/",
    AUTH0_SESSION_SECRET: "auth0-session-secret-0123456789abcdef",
    AUTH0_DATABASE_CONNECTION: "Username-Password-Authentication",
  };
}

function requestWithToken(path: string, token?: string, init: RequestInit = {}): Request {
  const headers = new Headers(init.headers);
  if (token) headers.set("cf-access-jwt-assertion", token);

  return new Request(`https://publiex.test${path}`, { ...init, headers });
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
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(response.headers.get("content-security-policy")).toBe(
      "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    );
    expect(await response.json()).toMatchObject({
      service: "publiex-admin",
      status: "ok",
      version: "test",
    });
  });

  it("bloquea mutaciones API desde un origen externo antes de Access", async () => {
    const response = await createWorkerRequestHandler()(
      new Request("https://publiex.test/api/v1/control", {
        method: "POST",
        headers: { Origin: "https://evil.example" },
      }),
      { APP_ORIGIN: "https://publiex.test" },
    );
    const body = (await response.json()) as { error: { code: string } };

    expect(response.status).toBe(403);
    expect(body.error.code).toBe("FORBIDDEN");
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
      user: {
        id: "user-1",
        display_name: "owner@publiex.test",
        roles: ["owner_admin"],
        permissions: ["admin.access"],
      },
    });
  });

  it("inicia el login Auth0 con PKCE y una transaccion protegida", async () => {
    const response = await authorizedHandler()(
      new Request("https://publiex.test/auth/login"),
      auth0Env(),
    );

    expect(response.status).toBe(302);
    const location = new URL(response.headers.get("location") ?? "");
    expect(location.origin).toBe("https://publiex-test.us.auth0.com");
    expect(location.pathname).toBe("/authorize");
    expect(location.searchParams.get("client_id")).toBe("auth0-client-id");
    expect(location.searchParams.get("response_type")).toBe("code");
    expect(location.searchParams.get("code_challenge_method")).toBe("S256");
    expect(location.searchParams.get("state")).toBeTruthy();
    expect(location.searchParams.get("nonce")).toBeTruthy();
    expect(location.searchParams.get("code_challenge")).toBeTruthy();
    expect(response.headers.get("set-cookie")).toContain("publiex_auth_tx=");
  });

  it("falla cerrado si el callback Auth0 no tiene la configuracion necesaria", async () => {
    const response = await authorizedHandler()(
      new Request("https://publiex.test/auth/callback?code=auth0-code&state=state"),
      { AUTH0_ENABLED: "true" },
    );
    const body = (await response.json()) as { error: { code: string } };

    expect(response.status).toBe(503);
    expect(body.error.code).toBe("SERVICE_UNAVAILABLE");
  });

  it("mantiene el rollback Access cuando Auth0 esta apagado", async () => {
    const handler = authorizedHandler();
    const login = await handler(new Request("https://publiex.test/auth/login"), {
      AUTH0_ENABLED: "false",
    });
    const callback = await handler(
      new Request("https://publiex.test/auth/callback?code=ignored&state=ignored"),
      { AUTH0_ENABLED: "false" },
    );
    const logout = await handler(new Request("https://publiex.test/auth/logout"), {
      AUTH0_ENABLED: "false",
    });

    expect(login.status).toBe(404);
    expect(callback.status).toBe(404);
    expect(logout.status).toBe(302);
    expect(logout.headers.get("location")).toBe("/cdn-cgi/access/logout");
  });

  it("cierra la sesion local y limpia la cookie sin depender de Access", async () => {
    const response = await authorizedHandler()(
      new Request("https://publiex.test/auth/logout", {
        headers: { Cookie: "publiex_session=raw-session-token" },
      }),
      auth0Env(),
    );

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toContain(
      "https://publiex-test.us.auth0.com/v2/logout",
    );
    expect(response.headers.get("location")).toContain("returnTo=https%3A%2F%2Fpubliex.test%2F");
    expect(response.headers.get("set-cookie")).toContain("publiex_session=;");
  });

  it("solicita el enlace de cambio de contraseña solo para la sesión Auth0", async () => {
    const executor = sqliteExecutor();
    await applyMigrations(
      executor,
      loadMigrationSql().map((sql, index) => ({
        version: String(index + 1).padStart(4, "0"),
        sql,
      })),
    );
    const rawSession = "b".repeat(43);
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rawSession));
    const sessionHash = Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
    await executor.execute(
      `INSERT INTO auth_sessions
       (session_hash, provider, provider_subject, email_snapshot, display_name,
        created_at, expires_at, last_seen_at)
       VALUES (?, 'auth0', ?, ?, ?, ?, ?, ?)`,
      [
        sessionHash,
        "auth0|owner-1",
        "owner@publiex.test",
        "Propietario Publiex",
        "2023-11-14T22:13:20.000Z",
        "2023-11-21T22:13:20.000Z",
        "2023-11-14T22:13:20.000Z",
      ],
    );
    let requestBody: Record<string, unknown> | undefined;
    const handler = createWorkerRequestHandler({
      version: "test",
      auth0: {
        nowSeconds: () => NOW_SECONDS,
        fetcher: async (input, init) => {
          expect(String(input)).toBe(
            "https://publiex-test.us.auth0.com/dbconnections/change_password",
          );
          requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
          return new Response(null, { status: 200 });
        },
      },
      turso: { executor },
    });
    const response = await handler(
      new Request("https://publiex.test/auth/change-password", {
        method: "POST",
        headers: {
          Cookie: `publiex_session=${rawSession}`,
          Origin: "https://publiex.test",
        },
      }),
      { ...auth0Env(), APP_ORIGIN: "https://publiex.test" },
    );

    expect(response.status).toBe(202);
    expect(await response.json()).toMatchObject({
      message: "Si la cuenta está habilitada, recibirás un enlace para cambiar la contraseña.",
    });
    expect(requestBody).toEqual({
      client_id: "auth0-client-id",
      email: "owner@publiex.test",
      connection: "Username-Password-Authentication",
    });
  });

  it("usa la cookie de sesion Auth0 para las rutas privadas sin inventar roles", async () => {
    const executor = sqliteExecutor();
    await applyMigrations(
      executor,
      loadMigrationSql().map((sql, index) => ({
        version: String(index + 1).padStart(4, "0"),
        sql,
      })),
    );
    const rawSession = "a".repeat(43);
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rawSession));
    const sessionHash = Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
    await executor.execute(
      `INSERT INTO auth_sessions
       (session_hash, provider, provider_subject, email_snapshot, display_name,
        created_at, expires_at, last_seen_at)
       VALUES (?, 'auth0', ?, ?, ?, ?, ?, ?)`,
      [
        sessionHash,
        "auth0|owner-1",
        "owner@publiex.test",
        "Propietario Publiex",
        "2023-11-14T22:13:20.000Z",
        "2023-11-21T22:13:20.000Z",
        "2023-11-14T22:13:20.000Z",
      ],
    );
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      auth0: { nowSeconds: () => NOW_SECONDS },
      turso: { executor },
    });
    const response = await handler(
      new Request("https://publiex.test/api/v1/session", {
        headers: { Cookie: `publiex_session=${rawSession}` },
      }),
      auth0Env(),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      user: {
        id: "auth0|owner-1",
        display_name: "Propietario Publiex",
        roles: [],
        permissions: [],
      },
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

  it("protege el dashboard y valida su periodo antes de consultar datos", async () => {
    const denied = await authorizedHandler()(
      requestWithToken("/api/v1/dashboard"),
      authorizedEnv(),
    );
    expect(denied.status).toBe(401);

    const token = await signToken();
    const invalid = await authorizedHandler()(
      requestWithToken("/api/v1/dashboard?month=2026-13", token),
      authorizedEnv(),
    );
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toMatchObject({
      error: {
        code: "VALIDATION_ERROR",
        issues: [{ field: "month", rule: "format" }],
      },
    });

    const unavailable = await authorizedHandler()(
      requestWithToken("/api/v1/dashboard", token),
      authorizedEnv(),
    );
    expect(unavailable.status).toBe(503);
  });

  it("aplica el directorio interno de forma deny-by-default cuando se habilita", async () => {
    const executor = sqliteExecutor();
    await applyMigrations(
      executor,
      loadMigrationSql().map((sql, index) => ({
        version: String(index + 1).padStart(4, "0"),
        sql,
      })),
    );
    const bootstrap = await bootstrapOwnerAdmin(executor, {
      accessSub: "user-1",
      displayName: "Propietario",
      emailSnapshot: "owner@publiex.test",
    });
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      turso: { executor },
    });
    const enabledEnv = { ...authorizedEnv(), INTERNAL_AUTH_ENABLED: "true" };

    const allowed = await handler(
      requestWithToken("/api/v1/session", await signToken()),
      enabledEnv,
    );
    expect(allowed.status).toBe(200);
    const allowedBody = (await allowed.json()) as {
      user: { id: string; display_name: string; roles: string[]; permissions: string[] };
    };
    expect(allowedBody).toMatchObject({
      user: {
        id: bootstrap.id,
        display_name: "Propietario",
        roles: ["owner_admin"],
      },
    });
    expect(allowedBody.user.permissions).toEqual(
      expect.arrayContaining(["admin.access", "customers.contacts.manage"]),
    );

    const unknownIdentity = await handler(
      requestWithToken("/api/v1/session", await signToken({ sub: "unknown-user" })),
      enabledEnv,
    );
    expect(unknownIdentity.status).toBe(403);
  });

  it("protege el estado de Google Contacts con el permiso owner-only", async () => {
    const executor = sqliteExecutor();
    await applyMigrations(
      executor,
      loadMigrationSql().map((sql, index) => ({
        version: String(index + 1).padStart(4, "0"),
        sql,
      })),
    );
    await bootstrapOwnerAdmin(executor, {
      accessSub: "user-1",
      displayName: "Propietario",
      emailSnapshot: "owner@publiex.test",
    });
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      turso: { executor },
    });
    const token = await signToken();
    const response = await handler(requestWithToken(GOOGLE_CONTACTS_STATUS_ENDPOINT, token), {
      ...authorizedEnv(),
      INTERNAL_AUTH_ENABLED: "true",
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(isGoogleContactsStatusResponse(body)).toBe(true);
    expect(body).not.toHaveProperty("refresh_token");
    expect((body as { connection: { status: string } }).connection.status).toBe("disconnected");
  });

  it("falla cerrado las rutas de Google Contacts con Auth0 sin permiso customers.contacts.manage", async () => {
    const executor = sqliteExecutor();
    await applyMigrations(
      executor,
      loadMigrationSql().map((sql, index) => ({
        version: String(index + 1).padStart(4, "0"),
        sql,
      })),
    );
    const rawSession = "g".repeat(43);
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rawSession));
    const sessionHash = Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
    await executor.execute(
      `INSERT INTO auth_sessions
       (session_hash, provider, provider_subject, email_snapshot, display_name,
        created_at, expires_at, last_seen_at)
       VALUES (?, 'auth0', ?, ?, ?, ?, ?, ?)`,
      [
        sessionHash,
        "auth0|owner-1",
        "owner@publiex.test",
        "Propietario Publiex",
        "2023-11-14T22:13:20.000Z",
        "2023-11-21T22:13:20.000Z",
        "2023-11-14T22:13:20.000Z",
      ],
    );
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      auth0: { nowSeconds: () => NOW_SECONDS },
      turso: { executor },
    });
    const cookie = `publiex_session=${rawSession}`;
    const routes: Array<{ path: string; method: string }> = [
      { path: GOOGLE_CONTACTS_STATUS_ENDPOINT, method: "GET" },
      { path: GOOGLE_CONTACTS_OAUTH_START_ENDPOINT, method: "POST" },
      { path: GOOGLE_CONTACTS_DISCONNECT_ENDPOINT, method: "POST" },
      { path: GOOGLE_CONTACTS_SYNC_ENDPOINT, method: "POST" },
      { path: GOOGLE_CONTACTS_PROPOSALS_ENDPOINT, method: "GET" },
      { path: GOOGLE_CONTACTS_CONFIRM_ENDPOINT, method: "POST" },
    ];

    for (const route of routes) {
      const response = await handler(
        new Request(`https://publiex.test${route.path}`, {
          method: route.method,
          headers: {
            Cookie: cookie,
            accept: "application/json",
            ...(route.method === "POST"
              ? { "content-type": "application/json", "Idempotency-Key": crypto.randomUUID() }
              : {}),
          },
          body:
            route.method === "POST" && route.path === GOOGLE_CONTACTS_CONFIRM_ENDPOINT
              ? JSON.stringify({ proposals: [] })
              : route.method === "POST" && route.path === GOOGLE_CONTACTS_DISCONNECT_ENDPOINT
                ? JSON.stringify({ confirm: true })
                : undefined,
        }),
        auth0Env(),
      );
      expect(response.status).toBe(403);
      const body = (await response.json()) as { error: { code: string } };
      expect(body.error.code).toBe("FORBIDDEN");
    }
  });

  it("crea un state OAuth de un solo uso sin exponer secretos al frontend", async () => {
    const executor = sqliteExecutor();
    await applyMigrations(
      executor,
      loadMigrationSql().map((sql, index) => ({
        version: String(index + 1).padStart(4, "0"),
        sql,
      })),
    );
    await bootstrapOwnerAdmin(executor, {
      accessSub: "user-1",
      displayName: "Propietario",
    });
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      turso: { executor },
    });
    const response = await handler(
      requestWithToken(GOOGLE_CONTACTS_OAUTH_START_ENDPOINT, await signToken(), { method: "POST" }),
      {
        ...authorizedEnv(),
        INTERNAL_AUTH_ENABLED: "true",
        GOOGLE_CONTACTS_OAUTH_CLIENT_ID: "client-id",
        GOOGLE_CONTACTS_OAUTH_CLIENT_SECRET: "client-secret",
        GOOGLE_CONTACTS_OAUTH_REDIRECT_URI: "https://publiex.test/auth/google-contacts/callback",
      },
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    if (!isGoogleContactsOAuthStartResponse(body)) throw new Error("Contrato OAuth inválido");
    expect(body.authorization_url).toContain("contacts.readonly");
    expect(body.authorization_url).toContain("code_challenge_method=S256");
    expect(body.authorization_url).toContain("code_challenge=");
    expect(body.authorization_url).not.toContain("client-secret");
    expect(response.headers.get("set-cookie")).toMatch(
      /publiex_google_contacts_oauth=[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/,
    );
  });

  it("protege informes, valida sus parametros y responde con el contrato", async () => {
    const denied = await authorizedHandler()(requestWithToken(REPORTS_ENDPOINT), authorizedEnv());
    expect(denied.status).toBe(401);

    const token = await signToken();
    const invalid = await authorizedHandler()(
      requestWithToken(`${REPORTS_ENDPOINT}?report=unknown&from=2026-08-01&to=2026-08-31`, token),
      authorizedEnv(),
    );
    expect(invalid.status).toBe(400);

    const unavailable = await authorizedHandler()(
      requestWithToken(`${REPORTS_ENDPOINT}?report=sales&from=2026-08-01&to=2026-08-31`, token),
      authorizedEnv(),
    );
    expect(unavailable.status).toBe(503);

    const executor = sqliteExecutor();
    await applyMigrations(
      executor,
      loadMigrationSql().map((sql, index) => ({
        version: String(index + 1).padStart(4, "0"),
        sql,
      })),
    );
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      turso: { executor },
    });
    const success = await handler(
      requestWithToken(`${REPORTS_ENDPOINT}?report=sales&from=2026-08-01&to=2026-08-31`, token),
      authorizedEnv(),
    );
    expect(success.status).toBe(200);
    expect(await success.json()).toMatchObject({
      report: "sales",
      period: { from: "2026-08-01", to: "2026-08-31" },
    });
  });
});

describe("F8-A2 — degradación segura ante dependencias indisponibles", () => {
  const leakedFailure =
    "SQLITE_AUTH: SELECT customer_email FROM customers; bearer=secret-token; owner@publiex.test";

  async function expectSafeServiceUnavailable(response: Response) {
    expect(response.status).toBe(503);
    const body: unknown = await response.json();
    expect(isApiErrorBody(body)).toBe(true);
    if (!isApiErrorBody(body)) throw new Error("La respuesta no cumple ApiErrorBody");
    expect(body.error.code).toBe("SERVICE_UNAVAILABLE");
    expect(body.error.request_id).toBeTruthy();
    expect(JSON.stringify(body)).not.toContain(leakedFailure);
    expect(JSON.stringify(body)).not.toContain("secret-token");
    expect(JSON.stringify(body)).not.toContain("owner@publiex.test");
    return body;
  }

  it("sanitiza un fallo de Turso en una lectura y conserva request_id", async () => {
    const token = await signToken();
    const failingExecutor: TursoExecutor = {
      async execute() {
        throw new Error(leakedFailure);
      },
    };
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      turso: { executor: failingExecutor },
    });

    await expectSafeServiceUnavailable(
      await handler(requestWithToken("/api/v1/dashboard", token), authorizedEnv()),
    );
  });

  it("no confirma una mutación cuando falla la transacción y no expone el error interno", async () => {
    const token = await signToken();
    const failingExecutor: TursoExecutor = {
      async execute() {
        throw new Error(leakedFailure);
      },
      async transaction<T>(callback: (executor: TursoExecutor) => Promise<T>) {
        return callback(failingExecutor);
      },
    };
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      turso: { executor: failingExecutor },
    });

    const response = await handler(
      requestWithToken("/api/v1/control/settings", token, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key: "tasa", value: "100.50" }),
      }),
      authorizedEnv(),
    );
    const body = await expectSafeServiceUnavailable(response);
    expect(body).not.toHaveProperty("setting");
    expect(JSON.stringify(body)).not.toContain("guardada");
  });
});

describe("catálogo público", () => {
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
       VALUES ('catalog-category', 'Carteleras', 'carteleras', 1, 1, '2026-08-28T00:00:00.000Z', '2026-08-28T00:00:00.000Z'),
              ('catalog-hidden-category', 'Oculta', 'oculta', 0, 1, '2026-08-28T00:00:00.000Z', '2026-08-28T00:00:00.000Z')`,
    );
    await executor.execute(
      `INSERT INTO products (
         id, category_id, name, slug, description, base_price_minor_usd,
         lead_time_min_days, lead_time_max_days, lead_time_basis, lead_time_note,
         is_active, is_web_visible, web_available_quantity, revision, created_at, updated_at
       ) VALUES
         ('catalog-product', 'catalog-category', 'Hablador', 'hablador', 'Descripcion pública', 1500, 2, 4, 'calendar_days', 'Entrega', 1, 1, 4, 1, '2026-08-28T00:00:00.000Z', '2026-08-28T00:00:00.000Z'),
         ('catalog-hidden', 'catalog-category', 'Interno', 'interno', NULL, 500, NULL, NULL, 'unspecified', NULL, 1, 0, NULL, 1, '2026-08-28T00:00:00.000Z', '2026-08-28T00:00:00.000Z')`,
    );
    await executor.execute(
      `INSERT INTO product_variants (id, product_id, sort_order, name, price_minor_usd, measurements_text, acrylic_thickness_mm, acrylic_color, is_active)
       VALUES ('catalog-variant', 'catalog-product', 0, 'Estandar', 1500, '20 x 30 cm', 3, 'Transparente', 1),
              ('catalog-variant-old', 'catalog-product', 1, 'Antigua', 1200, NULL, NULL, NULL, 0)`,
    );
    await executor.execute(
      `INSERT INTO quantity_discounts (id, product_id, sort_order, minimum_quantity, amount_off_minor_usd, is_active)
       VALUES ('catalog-discount', 'catalog-product', 0, 10, 50, 1),
              ('catalog-discount-old', 'catalog-product', 1, 20, 100, 0)`,
    );
    await executor.execute(
      `INSERT INTO banners (
         id, title, subtitle, product_id, media_id, link_url, position,
         is_active, revision, created_at, updated_at, created_by, updated_by, deleted_at
       ) VALUES
         ('catalog-banner', 'Soluciones para tu negocio', 'Hecho a tu medida', 'catalog-product', NULL, '/catalog/producto/hablador', 0, 1, 1, '2026-08-28T00:00:00.000Z', '2026-08-28T00:00:00.000Z', 'owner', 'owner', NULL),
         ('catalog-hidden-banner', 'No publicar', NULL, 'catalog-hidden', NULL, NULL, 1, 1, 1, '2026-08-28T00:00:00.000Z', '2026-08-28T00:00:00.000Z', 'owner', 'owner', NULL)`,
    );
    await executor.execute(
      `INSERT INTO exchange_rates (id, ves_minor_per_usd, source, effective_at, revision, created_at, created_by, is_current)
       VALUES ('catalog-rate', 10050, 'BCV', '2026-08-28T00:00:00.000Z', 1, '2026-08-28T00:00:00.000Z', 'owner', 1)`,
    );
    return {
      executor,
      handler: createWorkerRequestHandler({ turso: { executor } }),
    };
  }

  it("permite consultar solo catálogo publicado sin token de Access", async () => {
    const { handler } = await setup();

    const categories = await handler(
      new Request(`https://publiex.test${CATALOG_CATEGORIES_ENDPOINT}`),
    );
    expect(categories.status).toBe(200);
    expect(await categories.json()).toMatchObject({
      categories: [{ id: "catalog-category", name: "Carteleras", slug: "carteleras" }],
    });

    const banners = await handler(new Request(`https://publiex.test${CATALOG_BANNERS_ENDPOINT}`));
    expect(banners.status).toBe(200);
    expect(await banners.json()).toMatchObject({
      banners: [
        {
          id: "catalog-banner",
          title: "Soluciones para tu negocio",
          product_slug: "hablador",
          image_url: null,
        },
      ],
    });

    const products = await handler(
      new Request(`${`https://publiex.test${CATALOG_PRODUCTS_ENDPOINT}`}?q=hablador&limit=24`),
    );
    expect(products.status).toBe(200);
    expect(await products.json()).toMatchObject({
      total: 1,
      products: [{ id: "catalog-product", category_slug: "carteleras", variant_count: 1 }],
    });

    const detail = await handler(
      new Request(
        `https://publiex.test${CATALOG_PRODUCTS_ENDPOINT}/${encodeURIComponent("hablador")}`,
      ),
    );
    expect(detail.status).toBe(200);
    const detailBody = (await detail.json()) as {
      product: Record<string, unknown> & {
        variants: Array<Record<string, unknown>>;
        quantity_discounts: Array<Record<string, unknown>>;
      };
    };
    expect(detailBody.product).toMatchObject({
      name: "Hablador",
      variants: [{ id: "catalog-variant" }],
      quantity_discounts: [{ id: "catalog-discount" }],
      images: [],
    });
    expect(detailBody.product).not.toHaveProperty("revision");

    const rate = await handler(
      new Request(`https://publiex.test${CATALOG_EXCHANGE_RATE_ENDPOINT}`),
    );
    expect(rate.status).toBe(200);
    expect(await rate.json()).toMatchObject({
      rate: { ves_minor_per_usd: 10050, effective_at: "2026-08-28T00:00:00.000Z" },
    });
  });

  it("rechaza consultas públicas inválidas y no afirma datos sin Turso", async () => {
    const { handler } = await setup();
    const invalid = await handler(
      new Request(`${`https://publiex.test${CATALOG_PRODUCTS_ENDPOINT}`}?is_active=true`),
    );
    expect(invalid.status).toBe(400);

    const missing = await handler(
      new Request(`https://publiex.test${CATALOG_PRODUCTS_ENDPOINT}/no-existe`),
    );
    expect(missing.status).toBe(404);

    const unavailable = await createWorkerRequestHandler()(
      new Request(`https://publiex.test${CATALOG_PRODUCTS_ENDPOINT}`),
    );
    expect(unavailable.status).toBe(503);
  });
});

function sqliteExecutor(): TursoExecutor {
  const db = new DatabaseSync(":memory:");
  const execute = async (sql: string, args: readonly unknown[] = []) => {
    const trimmed = sql.trimStart().toUpperCase();
    if (trimmed.startsWith("SELECT") || trimmed.startsWith("WITH")) {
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

/** Injects a deterministic database failure while preserving transaction boundaries. */
function executorWithFailure(
  base: TursoExecutor,
  shouldFail: (sql: string, args: readonly unknown[]) => boolean,
): TursoExecutor {
  const wrap = (delegate: TursoExecutor): TursoExecutor => ({
    async execute(sql, args = []) {
      if (shouldFail(sql, args)) throw new Error("fallo de persistencia inyectado");
      return delegate.execute(sql, args);
    },
  });

  return {
    async execute(sql, args = []) {
      if (shouldFail(sql, args)) throw new Error("fallo de persistencia inyectado");
      return base.execute(sql, args);
    },
    async transaction<T>(callback: (executor: TursoExecutor) => Promise<T>) {
      if (!base.transaction) throw new Error("el executor base no admite transacciones");
      return base.transaction((transaction) => callback(wrap(transaction)));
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

  it("traduce un error no tipado de una transacción a 503", async () => {
    const token = await signToken();
    const failingExecutor: TursoExecutor = {
      async execute() {
        throw new Error("error transitorio");
      },
      async transaction<T>(callback: (executor: TursoExecutor) => Promise<T>) {
        return callback(failingExecutor);
      },
    };
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      turso: { executor: failingExecutor },
    });

    const response = await handler(
      authorizedRequest("/api/v1/control/settings", token, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key: "tasa", value: "100.50" }),
      }),
      authorizedEnv(),
    );
    const body = (await response.json()) as { error: { code: string } };

    expect(response.status).toBe(503);
    expect(body.error.code).toBe("SERVICE_UNAVAILABLE");
  });
});

describe("quote retention settings (Turso)", () => {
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
        clock: {
          nowIso: () => "2026-09-14T12:00:00.000Z",
          uuid: () => "retention-route-id",
        },
      },
    });
    return { executor, handler, token };
  }

  function authorizedRequest(url: string, token: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set("cf-access-jwt-assertion", token);
    return new Request(`https://publiex.test${url}`, { ...init, headers });
  }

  it("requiere Access, responde el contrato y aplica revisión optimista", async () => {
    const { handler, token } = await setup();
    const denied = await handler(
      new Request(`https://publiex.test${QUOTE_RETENTION_SETTINGS_ENDPOINT}`),
      authorizedEnv(),
    );
    expect(denied.status).toBe(401);

    const get = await handler(
      authorizedRequest(QUOTE_RETENTION_SETTINGS_ENDPOINT, token),
      authorizedEnv(),
    );
    expect(get.status).toBe(200);
    const initial = await get.json();
    expect(isQuoteRetentionSettingsResponse(initial)).toBe(true);
    expect(initial).toMatchObject({
      retention_months: 3,
      grace_days: 30,
      retention_paused: false,
      pending_purge_count: 0,
      revision: 1,
      eligible_count: 0,
    });

    const put = await handler(
      authorizedRequest(QUOTE_RETENTION_SETTINGS_ENDPOINT, token, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ retention_months: 6, grace_days: 15, revision: 1 }),
      }),
      authorizedEnv(),
    );
    expect(put.status).toBe(200);
    expect(await put.json()).toMatchObject({ retention_months: 6, grace_days: 15, revision: 2 });

    const conflict = await handler(
      authorizedRequest(QUOTE_RETENTION_SETTINGS_ENDPOINT, token, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ retention_months: 3, grace_days: 15, revision: 1 }),
      }),
      authorizedEnv(),
    );
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toMatchObject({ error: { code: "REVISION_CONFLICT" } });
  });

  it("rechaza entradas desconocidas y protege la escritura contra un administrador no propietario", async () => {
    const { executor, handler, token } = await setup();
    const invalid = await handler(
      authorizedRequest(QUOTE_RETENTION_SETTINGS_ENDPOINT, token, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          retention_months: 6,
          grace_days: 15,
          revision: 1,
          actor: "spoofed",
        }),
      }),
      authorizedEnv(),
    );
    expect(invalid.status).toBe(400);

    await executor.execute(
      `INSERT INTO roles (code, display_name, is_system, created_at, updated_at)
       VALUES ('staff_admin', 'Administrador operativo', 0, ?, ?)`,
      ["2026-09-14T12:00:00.000Z", "2026-09-14T12:00:00.000Z"],
    );
    await executor.execute(
      `INSERT INTO role_permissions (role_code, permission_code, assigned_at, assigned_by_subject)
       VALUES ('staff_admin', 'admin.access', ?, 'test')`,
      ["2026-09-14T12:00:00.000Z"],
    );
    await executor.execute(
      `INSERT INTO admin_users
       (id, access_sub, status, display_name, email_snapshot, revision,
        created_at, updated_at, created_by_subject, updated_by_subject)
       VALUES ('staff-1', 'user-1', 'active', 'Operador', NULL, 1, ?, ?, 'test', 'test')`,
      ["2026-09-14T12:00:00.000Z", "2026-09-14T12:00:00.000Z"],
    );
    await executor.execute(
      `INSERT INTO user_roles (user_id, role_code, assigned_at, assigned_by_subject)
       VALUES ('staff-1', 'staff_admin', ?, 'test')`,
      ["2026-09-14T12:00:00.000Z"],
    );

    const readable = await handler(authorizedRequest(QUOTE_RETENTION_SETTINGS_ENDPOINT, token), {
      ...authorizedEnv(),
      INTERNAL_AUTH_ENABLED: "true",
    });
    expect(readable.status).toBe(200);
    expect(await readable.json()).toMatchObject({ retention_months: 3 });

    const forbidden = await handler(
      authorizedRequest(QUOTE_RETENTION_SETTINGS_ENDPOINT, token, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ retention_months: 6, grace_days: 15, revision: 1 }),
      }),
      { ...authorizedEnv(), INTERNAL_AUTH_ENABLED: "true" },
    );
    expect(forbidden.status).toBe(403);
    expect(await forbidden.json()).toMatchObject({ error: { code: "FORBIDDEN" } });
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

  it("crea una campaña segmentada y devuelve el filtro persistido con snapshots", async () => {
    const { handler, token } = await setup();
    const response = await handler(
      authorizedRequest("/api/v1/marketing/campaigns", token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "77777777-7777-4777-8777-777777777777",
        },
        body: JSON.stringify({
          name: "Segmento inactivo",
          subject: "Tenemos novedades",
          message: "Vuelve a visitarnos",
          selection: "segment",
          audience_filter: {
            segment: "inactive_custom",
            inactive_days: 90,
            min_spend_minor: 0,
            min_orders: 0,
          },
        }),
      }),
      authorizedEnv(),
    );

    expect(response.status).toBe(201);
    const body = (await response.json()) as {
      campaign: {
        selection: string;
        audience_filter: unknown;
        recipient_count: number;
        recipients: unknown[];
      };
    };
    expect(body.campaign).toMatchObject({
      selection: "segment",
      audience_filter: {
        segment: "inactive_custom",
        inactive_days: 90,
      },
      recipient_count: 1,
    });
    expect(body.campaign.recipients).toHaveLength(1);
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

describe("marketing template API", () => {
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
        clock: { nowIso: () => "2026-08-28T12:00:00.000Z", uuid: () => crypto.randomUUID() },
      },
    });
    return { executor, handler, token };
  }

  function authorizedRequest(url: string, token: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set("cf-access-jwt-assertion", token);
    return new Request(`https://publiex.test${url}`, { ...init, headers });
  }

  const templateInput = {
    name: "Reactivación",
    subject_template: "Hola {{nombre}}",
    body_template: "Primera línea\nSegunda línea",
  };

  it("exige Access y Turso, y permite alta, listado y detalle", async () => {
    const denied = await createWorkerRequestHandler()(
      new Request(`https://publiex.test${MARKETING_TEMPLATES_ENDPOINT}`),
    );
    expect(denied.status).toBe(401);

    const token = await signToken();
    const noDatabase = await createWorkerRequestHandler({
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
    })(authorizedRequest(MARKETING_TEMPLATES_ENDPOINT, token), authorizedEnv());
    expect(noDatabase.status).toBe(503);

    const { handler, token: authorizedToken } = await setup();
    const created = await handler(
      authorizedRequest(MARKETING_TEMPLATES_ENDPOINT, authorizedToken, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "19191919-1919-4191-8191-191919191919",
        },
        body: JSON.stringify(templateInput),
      }),
      authorizedEnv(),
    );
    expect(created.status).toBe(201);
    expect(created.headers.get("etag")).toBe('"1"');
    const createdBody = (await created.json()) as { template: { id: string } };
    const id = createdBody.template.id;

    const list = await handler(
      authorizedRequest(MARKETING_TEMPLATES_ENDPOINT, authorizedToken),
      authorizedEnv(),
    );
    expect(list.status).toBe(200);
    expect(await list.json()).toMatchObject({
      templates: [{ id, name: "Reactivación", is_active: true, archived_at: null }],
    });

    const detail = await handler(
      authorizedRequest(
        `${MARKETING_TEMPLATES_ENDPOINT}/${encodeURIComponent(id)}`,
        authorizedToken,
      ),
      authorizedEnv(),
    );
    expect(detail.status).toBe(200);
    expect(detail.headers.get("etag")).toBe('"1"');
    expect(await detail.json()).toMatchObject({
      template: { body_template: "Primera línea\nSegunda línea" },
    });
  });

  it("actualiza y archiva con If-Match, idempotencia y conflicto optimista", async () => {
    const { executor, handler, token } = await setup();
    const create = await handler(
      authorizedRequest(MARKETING_TEMPLATES_ENDPOINT, token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "20202020-2020-4202-8202-202020202020",
        },
        body: JSON.stringify(templateInput),
      }),
      authorizedEnv(),
    );
    const id = ((await create.json()) as { template: { id: string } }).template.id;

    const missingIfMatch = await handler(
      authorizedRequest(`${MARKETING_TEMPLATES_ENDPOINT}/${id}`, token, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "21212121-2121-4212-8212-212121212121",
        },
        body: JSON.stringify({ is_active: false }),
      }),
      authorizedEnv(),
    );
    expect(missingIfMatch.status).toBe(428);

    const update = await handler(
      authorizedRequest(`${MARKETING_TEMPLATES_ENDPOINT}/${id}`, token, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "If-Match": '"1"',
          "Idempotency-Key": "22222222-2222-4222-8222-222222222222",
        },
        body: JSON.stringify({ is_active: false }),
      }),
      authorizedEnv(),
    );
    expect(update.status).toBe(200);
    expect(update.headers.get("etag")).toBe('"2"');
    expect(await update.json()).toMatchObject({ template: { is_active: false, revision: 2 } });

    const stale = await handler(
      authorizedRequest(`${MARKETING_TEMPLATES_ENDPOINT}/${id}`, token, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "If-Match": '"1"',
          "Idempotency-Key": "23232323-2323-4232-8232-232323232323",
        },
        body: JSON.stringify({ name: "Obsoleta" }),
      }),
      authorizedEnv(),
    );
    expect(stale.status).toBe(409);
    expect(await stale.json()).toMatchObject({ error: { code: "REVISION_CONFLICT" } });

    const archived = await handler(
      authorizedRequest(`${MARKETING_TEMPLATES_ENDPOINT}/${id}`, token, {
        method: "DELETE",
        headers: {
          "If-Match": '"2"',
          "Idempotency-Key": "24242424-2424-4242-8242-242424242424",
        },
      }),
      authorizedEnv(),
    );
    expect(archived.status).toBe(200);
    expect(archived.headers.get("etag")).toBe('"3"');
    expect(await archived.json()).toMatchObject({
      template: { is_active: false, revision: 3, archived_at: "2026-08-28T12:00:00.000Z" },
    });
    const listed = await handler(
      authorizedRequest(MARKETING_TEMPLATES_ENDPOINT, token),
      authorizedEnv(),
    );
    expect(((await listed.json()) as { templates: unknown[] }).templates).toEqual([]);
    const detail = await handler(
      authorizedRequest(`${MARKETING_TEMPLATES_ENDPOINT}/${id}`, token),
      authorizedEnv(),
    );
    expect(detail.status).toBe(404);
    const persisted = await executor.execute(
      "SELECT archived_at FROM email_templates WHERE id = ?",
      [id],
    );
    expect(persisted.rows[0]?.archived_at).toBe("2026-08-28T12:00:00.000Z");
  });

  it("rechaza método, clave, cuerpo y ruta inválidos", async () => {
    const { handler, token } = await setup();
    const method = await handler(
      authorizedRequest(MARKETING_TEMPLATES_ENDPOINT, token, { method: "PUT" }),
      authorizedEnv(),
    );
    expect(method.status).toBe(405);
    const invalidKey = await handler(
      authorizedRequest(MARKETING_TEMPLATES_ENDPOINT, token, {
        method: "POST",
        headers: { "content-type": "application/json", "Idempotency-Key": "not-uuid" },
        body: JSON.stringify(templateInput),
      }),
      authorizedEnv(),
    );
    expect(invalidKey.status).toBe(400);
    const invalidBody = await handler(
      authorizedRequest(MARKETING_TEMPLATES_ENDPOINT, token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "25252525-2525-4252-8252-252525252525",
        },
        body: JSON.stringify({ ...templateInput, extra: true }),
      }),
      authorizedEnv(),
    );
    expect(invalidBody.status).toBe(400);
    const missing = await handler(
      authorizedRequest(`${MARKETING_TEMPLATES_ENDPOINT}/missing/detail`, token),
      authorizedEnv(),
    );
    expect(missing.status).toBe(404);
  });
});

describe("marketing email consent and preparation API", () => {
  async function setup() {
    const executor = sqliteExecutor();
    await applyMigrations(
      executor,
      loadMigrationSql().map((sql, index) => ({
        version: String(index + 1).padStart(4, "0"),
        sql,
      })),
    );
    for (const [id, name, email] of [
      ["customer-email-a", "Cliente A", "a@example.com"],
      ["customer-email-b", "Cliente B", "b@example.com"],
    ] as const) {
      await executor.execute(
        `INSERT INTO customers (
           id, type, name, email, revision, deleted_at, created_at, updated_at
         ) VALUES (?, 'persona', ?, ?, 1, NULL, ?, ?)`,
        [id, name, email, "2026-08-20T00:00:00.000Z", "2026-08-20T00:00:00.000Z"],
      );
    }
    const token = await signToken();
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      turso: {
        executor,
        clock: { nowIso: () => "2026-08-28T12:00:00.000Z", uuid: () => crypto.randomUUID() },
      },
    });
    return { executor, handler, token };
  }

  function authorizedRequest(url: string, token: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set("cf-access-jwt-assertion", token);
    return new Request(`https://publiex.test${url}`, { ...init, headers });
  }

  async function createManualCampaign(
    handler: ReturnType<typeof createWorkerRequestHandler>,
    token: string,
  ): Promise<string> {
    const response = await handler(
      authorizedRequest(MARKETING_CAMPAIGNS_ENDPOINT, token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        },
        body: JSON.stringify({
          name: "Campaña de prueba",
          subject: "Asunto de prueba",
          message: "Mensaje de prueba",
          selection: "manual",
          customer_ids: ["customer-email-a", "customer-email-b"],
        }),
      }),
      authorizedEnv(),
    );
    expect(response.status).toBe(201);
    return ((await response.json()) as { campaign: { id: string } }).campaign.id;
  }

  it("protege el consentimiento, lista solo campos públicos y aplica idempotencia", async () => {
    const denied = await createWorkerRequestHandler()(
      new Request(`https://publiex.test${MARKETING_EMAIL_CONSENTS_ENDPOINT}`),
    );
    expect(denied.status).toBe(401);

    const { handler, token } = await setup();
    const invalidQuery = await handler(
      authorizedRequest(MARKETING_EMAIL_CONSENTS_ENDPOINT, token),
      authorizedEnv(),
    );
    expect(invalidQuery.status).toBe(400);

    const empty = await handler(
      authorizedRequest(
        `${MARKETING_EMAIL_CONSENTS_ENDPOINT}?customer_ids=customer-email-a,customer-email-b`,
        token,
      ),
      authorizedEnv(),
    );
    expect(empty.status).toBe(200);
    expect(await empty.json()).toMatchObject({ consents: [] });

    const put = await handler(
      authorizedRequest(`${MARKETING_EMAIL_CONSENTS_ENDPOINT}/customer-email-a`, token, {
        method: "PUT",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        },
        body: JSON.stringify({ status: "subscribed", source: "admin" }),
      }),
      authorizedEnv(),
    );
    expect(put.status).toBe(200);
    const putBody = (await put.json()) as { consent: Record<string, unknown> };
    expect(putBody.consent).toMatchObject({
      customer_id: "customer-email-a",
      status: "subscribed",
    });
    expect(putBody.consent).not.toHaveProperty("updated_by");

    const listed = await handler(
      authorizedRequest(
        `${MARKETING_EMAIL_CONSENTS_ENDPOINT}?customer_ids=customer-email-a,customer-email-b`,
        token,
      ),
      authorizedEnv(),
    );
    expect(listed.status).toBe(200);
    expect(await listed.json()).toMatchObject({
      consents: [{ customer_id: "customer-email-a", status: "subscribed" }],
    });

    const conflict = await handler(
      authorizedRequest(`${MARKETING_EMAIL_CONSENTS_ENDPOINT}/customer-email-a`, token, {
        method: "PUT",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        },
        body: JSON.stringify({ status: "unsubscribed", source: "admin" }),
      }),
      authorizedEnv(),
    );
    expect(conflict.status).toBe(409);

    const missing = await handler(
      authorizedRequest(`${MARKETING_EMAIL_CONSENTS_ENDPOINT}/missing`, token, {
        method: "PUT",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        },
        body: JSON.stringify({ status: "subscribed" }),
      }),
      authorizedEnv(),
    );
    expect(missing.status).toBe(404);
  });

  it("prepara el outbox local solo para consentimientos suscritos y reejecuta de forma segura", async () => {
    const { executor, handler, token } = await setup();
    const campaignId = await createManualCampaign(handler, token);
    const consent = await handler(
      authorizedRequest(`${MARKETING_EMAIL_CONSENTS_ENDPOINT}/customer-email-a`, token, {
        method: "PUT",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
        },
        body: JSON.stringify({ status: "subscribed" }),
      }),
      authorizedEnv(),
    );
    expect(consent.status).toBe(200);

    const endpoint = `${MARKETING_CAMPAIGNS_ENDPOINT}/${encodeURIComponent(campaignId)}/prepare-email`;
    const prepared = await handler(
      authorizedRequest(endpoint, token, {
        method: "POST",
        headers: { "Idempotency-Key": "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee" },
      }),
      authorizedEnv(),
    );
    expect(prepared.status).toBe(200);
    expect(await prepared.json()).toMatchObject({
      campaign_id: campaignId,
      queued_count: 1,
      skipped_count: 1,
      skipped_customer_ids: ["customer-email-b"],
    });
    const count = await executor.execute(
      "SELECT COUNT(*) AS count FROM email_outbox WHERE campaign_id = ?",
      [campaignId],
    );
    expect(Number(count.rows[0]?.count)).toBe(1);

    const replay = await handler(
      authorizedRequest(endpoint, token, {
        method: "POST",
        headers: { "Idempotency-Key": "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee" },
      }),
      authorizedEnv(),
    );
    expect(replay.status).toBe(200);
    expect(await replay.json()).toMatchObject({ queued_count: 1, skipped_count: 1 });

    const method = await handler(authorizedRequest(endpoint, token), authorizedEnv());
    expect(method.status).toBe(405);

    const resultsEndpoint = marketingCampaignResultsEndpoint(campaignId);
    const results = await handler(authorizedRequest(resultsEndpoint, token), authorizedEnv());
    expect(results.status).toBe(200);
    expect(await results.json()).toMatchObject({
      results: {
        campaign_id: campaignId,
        recipient_count: 2,
        queued_count: 1,
        sending_count: 0,
        sent_count: 0,
        error_count: 0,
        not_queued_count: 1,
        accepted_event_count: 0,
      },
    });

    const resultsMethod = await handler(
      authorizedRequest(resultsEndpoint, token, { method: "POST" }),
      authorizedEnv(),
    );
    expect(resultsMethod.status).toBe(405);

    const missingResults = await handler(
      authorizedRequest(marketingCampaignResultsEndpoint("missing"), token),
      authorizedEnv(),
    );
    expect(missingResults.status).toBe(404);
  });

  it("arma y pausa un despacho solo con confirmación exacta e idempotencia", async () => {
    const { handler, token } = await setup();
    const campaignId = await createManualCampaign(handler, token);
    await handler(
      authorizedRequest(`${MARKETING_EMAIL_CONSENTS_ENDPOINT}/customer-email-a`, token, {
        method: "PUT",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "12121212-1212-4121-8121-121212121212",
        },
        body: JSON.stringify({ status: "subscribed" }),
      }),
      authorizedEnv(),
    );
    await handler(
      authorizedRequest(`${MARKETING_CAMPAIGNS_ENDPOINT}/${campaignId}/prepare-email`, token, {
        method: "POST",
        headers: { "Idempotency-Key": "13131313-1313-4131-8131-131313131313" },
      }),
      authorizedEnv(),
    );

    const dispatchEndpoint = marketingEmailDispatchEndpoint(campaignId);
    const dispatch = await handler(
      authorizedRequest(dispatchEndpoint, token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "14141414-1414-4141-8141-141414141414",
        },
        body: JSON.stringify({ confirmed_recipient_count: 1 }),
      }),
      authorizedEnv(),
    );
    expect(dispatch.status).toBe(200);
    expect(await dispatch.json()).toMatchObject({
      dispatch: { campaign_id: campaignId, state: "armed", eligible_count: 1, attempt_limit: 100 },
    });

    const replay = await handler(
      authorizedRequest(dispatchEndpoint, token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "14141414-1414-4141-8141-141414141414",
        },
        body: JSON.stringify({ confirmed_recipient_count: 1 }),
      }),
      authorizedEnv(),
    );
    expect(replay.status).toBe(200);

    const wrongCount = await handler(
      authorizedRequest(dispatchEndpoint, token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "15151515-1515-4151-8151-151515151515",
        },
        body: JSON.stringify({ confirmed_recipient_count: 0 }),
      }),
      authorizedEnv(),
    );
    expect(wrongCount.status).toBe(400);

    const pause = await handler(
      authorizedRequest(marketingEmailPauseEndpoint(campaignId), token, {
        method: "POST",
        headers: { "Idempotency-Key": "16161616-1616-4161-8161-161616161616" },
      }),
      authorizedEnv(),
    );
    expect(pause.status).toBe(200);
    expect(await pause.json()).toMatchObject({
      dispatch: { campaign_id: campaignId, state: "paused" },
    });
  });
});

describe("marketing audience API", () => {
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
        "customer-audience",
        "Cliente Audiencia",
        "audience@example.com",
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
        clock: { nowIso: () => "2026-08-27T12:00:00.000Z", uuid: () => "audience-request" },
      },
    });
    return { handler, token };
  }

  function authorizedRequest(url: string, token: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set("cf-access-jwt-assertion", token);
    return new Request(`https://publiex.test${url}`, { ...init, headers });
  }

  it("exige Access, valida filtros y responde 405 para métodos no permitidos", async () => {
    const unauthenticated = await createWorkerRequestHandler()(
      requestWithToken(MARKETING_AUDIENCE_ENDPOINT),
      authorizedEnv(),
    );
    expect(unauthenticated.status).toBe(401);

    const token = await signToken();
    const invalid = await authorizedHandler()(
      requestWithToken(`${MARKETING_AUDIENCE_ENDPOINT}?segment=inactive_custom`, token),
      authorizedEnv(),
    );
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toMatchObject({
      error: { code: "VALIDATION_ERROR" },
    });

    const method = await authorizedHandler()(
      authorizedRequest(MARKETING_AUDIENCE_ENDPOINT, token, { method: "POST" }),
      authorizedEnv(),
    );
    expect(method.status).toBe(405);
  });

  it("devuelve la audiencia paginada con la fecha del servidor", async () => {
    const { handler, token } = await setup();
    const response = await handler(
      authorizedRequest(`${MARKETING_AUDIENCE_ENDPOINT}?limit=10`, token),
      authorizedEnv(),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      total: 1,
      query: {
        segment: "all",
        inactive_days: null,
        min_spend_minor: 0,
        min_orders: 0,
        limit: 10,
        offset: 0,
      },
      as_of: "2026-08-27",
      audience: [
        {
          id: "customer-audience",
          email: "audience@example.com",
          last_purchase_date: null,
          total_spend_minor: 0,
          order_count: 0,
        },
      ],
    });
  });

  it("devuelve 503 si Turso no esta configurado", async () => {
    const token = await signToken();
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
    });
    const response = await handler(
      authorizedRequest(MARKETING_AUDIENCE_ENDPOINT, token),
      authorizedEnv(),
    );
    expect(response.status).toBe(503);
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
    expect(archived.headers.get("cache-control")).toBe("no-store");
    expect(archived.headers.get("cdn-cache-control")).toBe("no-store");
    const retry = await handler(
      request(`/api/v1/customers/${id}`, token, {
        method: "DELETE",
        headers: { "If-Match": '"1"', "Idempotency-Key": archiveKey },
      }),
      authorizedEnv(),
    );
    expect(retry.status).toBe(204);
    expect(retry.headers.get("cache-control")).toBe("no-store");
    expect(retry.headers.get("cdn-cache-control")).toBe("no-store");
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

  it("expone insights privados de la ficha con agregados y nota importante", async () => {
    const { executor, handler, token } = await setup();
    const create = await handler(
      request("/api/v1/customers", token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "19191919-1919-4191-8191-191919191919",
        },
        body: JSON.stringify({ type: "persona", name: "Cliente insights" }),
      }),
      authorizedEnv(),
    );
    const createBody = (await create.json()) as { customer: { id: string } };
    const customerId = createBody.customer.id;
    await executor.execute(
      `INSERT INTO orders (
         id, document_number, status, cut_requested, customer_id, customer_name_snapshot,
         currency, business_date, items_subtotal_minor, general_discount_minor, tax_enabled,
         tax_rate_basis_points, tax_minor, total_minor, paid_minor, balance_minor, revision,
         created_by, updated_by, created_at, updated_at
       ) VALUES ('insights-api-order', 'INS-00001', 'pending', 0, ?, 'Cliente insights',
                 'USD', '2026-08-20', 200, 0, 0, 0, 0, 200, 0, 200, 1,
                 'owner', 'owner', '2026-08-20T00:00:00.000Z', '2026-08-20T00:00:00.000Z')`,
      [customerId],
    );
    await executor.execute(
      `INSERT INTO order_items (
         id, order_id, sort_order, category_name_snapshot, product_name_snapshot, quantity,
         listed_unit_price_minor, applied_unit_price_minor, quantity_discount_per_unit_minor,
         manual_line_discount_minor, gross_minor, quantity_discount_total_minor,
         manual_line_discount_total_minor, allocated_general_discount_minor, taxable_minor,
         tax_minor, line_total_minor, is_custom, created_at
       ) VALUES ('insights-api-item', 'insights-api-order', 0, 'Categoria', 'Producto frecuente',
                 2, 100, 100, 0, 0, 200, 0, 0, 0, 200, 0, 200, 0,
                 '2026-08-20T00:00:00.000Z')`,
    );
    await executor.execute(
      `INSERT INTO customer_notes (
         id, customer_id, text, is_important, revision, created_by, created_at, updated_at, deleted_at
       ) VALUES ('insights-api-note', ?, 'Confirmar color', 1, 1, 'owner',
                 '2026-08-20T00:00:00.000Z', '2026-08-20T00:00:00.000Z', NULL)`,
      [customerId],
    );

    const response = await handler(
      request(`/api/v1/customers/${customerId}/insights`, token),
      authorizedEnv(),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      insights: {
        units_purchased: 2,
        frequent_products: [
          { product_name: "Producto frecuente", units_purchased: 2, order_count: 1 },
        ],
        important_note: { id: "insights-api-note", text: "Confirmar color" },
      },
    });

    const method = await handler(
      request(`/api/v1/customers/${customerId}/insights`, token, { method: "POST" }),
      authorizedEnv(),
    );
    expect(method.status).toBe(405);

    const missing = await handler(
      request("/api/v1/customers/missing-customer/insights", token),
      authorizedEnv(),
    );
    expect(missing.status).toBe(404);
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

describe("F6-A2 — persistencia local de la acción rápida de clientes", () => {
  it("recorre alta, reintento idempotente, recarga y atención del dashboard", async () => {
    const executor = sqliteExecutor();
    await applyMigrations(
      executor,
      loadMigrationSql().map((sql, index) => ({
        version: String(index + 1).padStart(4, "0"),
        sql,
      })),
    );

    let uuidSequence = 0;
    const clock = {
      nowIso: () => "2026-08-26T12:00:00.000Z",
      uuid: () => `f6-a2-${String(++uuidSequence).padStart(4, "0")}`,
    };
    const token = await signToken();
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      turso: { executor, clock },
    });

    function request(url: string, init: RequestInit = {}) {
      const headers = new Headers(init.headers);
      headers.set("cf-access-jwt-assertion", token);
      return new Request(`https://publiex.test${url}`, { ...init, headers });
    }

    const input = {
      type: "persona" as const,
      name: "Ana F6-A2",
      phone: "+584141234567",
      whatsapp_available: true,
      email: "ana.f6-a2@example.test",
    };
    const idempotencyKey = "f6a2f6a2-f6a2-4f6a-8f6a-f6a2f6a2f6a2";
    const create = await handler(
      request("/api/v1/customers", {
        method: "POST",
        headers: { "content-type": "application/json", "Idempotency-Key": idempotencyKey },
        body: JSON.stringify(input),
      }),
      authorizedEnv(),
    );
    expect(create.status).toBe(201);
    const createdBody = (await create.json()) as { customer: { id: string; name: string } };
    expect(createdBody.customer).toMatchObject({ name: input.name });

    const replay = await handler(
      request("/api/v1/customers", {
        method: "POST",
        headers: { "content-type": "application/json", "Idempotency-Key": idempotencyKey },
        body: JSON.stringify(input),
      }),
      authorizedEnv(),
    );
    expect(replay.status).toBe(201);
    const replayBody = (await replay.json()) as { customer: { id: string } };
    expect(replayBody.customer.id).toBe(createdBody.customer.id);

    const reloadedHandler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      turso: { executor, clock },
    });
    const list = await reloadedHandler(
      request("/api/v1/customers?q=Ana%20F6-A2&limit=50&offset=0"),
      authorizedEnv(),
    );
    expect(list.status).toBe(200);
    const listBody = (await list.json()) as {
      total: number;
      customers: Array<{ id: string; name: string }>;
    };
    expect(listBody.total).toBe(1);
    expect(listBody.customers).toEqual([
      expect.objectContaining({
        id: createdBody.customer.id,
        name: input.name,
      }),
    ]);

    const detail = await reloadedHandler(
      request(`/api/v1/customers/${createdBody.customer.id}`),
      authorizedEnv(),
    );
    expect(detail.status).toBe(200);
    expect(await detail.json()).toMatchObject({
      customer: { id: createdBody.customer.id, email: input.email },
    });

    const persisted = await executor.execute(
      "SELECT COUNT(*) AS count FROM customers WHERE id = ? AND deleted_at IS NULL",
      [createdBody.customer.id],
    );
    expect(Number(persisted.rows[0]?.count)).toBe(1);

    const dashboard = await reloadedHandler(
      request("/api/v1/dashboard?month=2026-08"),
      authorizedEnv(),
    );
    expect(dashboard.status).toBe(200);
    const dashboardBody = (await dashboard.json()) as {
      attention: Array<{ key: string; count: number }>;
      opportunities: Array<{ key: string; count: number }>;
    };
    expect(dashboardBody.attention).toContainEqual({
      key: "inactive-customers",
      count: 1,
      action: "Ver",
      target: "Clientes",
    });
    expect(dashboardBody.opportunities).toContainEqual({
      key: "inactive-customers",
      count: 1,
      target: "Clientes",
    });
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

    await executor.execute(
      `INSERT INTO media_objects (
         id, r2_key, bucket_scope, mime_type, size_bytes, width, height,
         checksum_sha256, original_filename, status, created_by, created_at,
         updated_at, deleted_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ready', ?, ?, ?, NULL)`,
      [
        "media-list-cover",
        "products/list-cover.webp",
        "staging-private",
        "image/webp",
        2048,
        1200,
        900,
        "a".repeat(64),
        "list-cover.webp",
        "user-1",
        "2026-08-20T00:00:00.000Z",
        "2026-08-20T00:00:00.000Z",
      ],
    );
    await executor.execute(
      `INSERT INTO product_media (product_id, media_id, sort_order, is_cover, alt_text)
       VALUES (?, ?, 0, 1, ?)`,
      [created.product.id, "media-list-cover", "Portada de prueba"],
    );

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
    const listBody = await list.json();
    expect(listBody).toMatchObject({
      total: 1,
      products: [
        {
          id: created.product.id,
          base_price_minor_usd: 0,
          variant_count: 1,
          cover_media: {
            media_id: "media-list-cover",
            alt_text: "Portada de prueba",
            width: 1200,
            height: 900,
          },
        },
      ],
    });
    expect(JSON.stringify(listBody)).not.toContain("r2_key");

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

  it("gestiona metadatos de imagen, idempotencia y eliminacion logica", async () => {
    const { executor, handler, token } = await setup();
    await executor.execute(
      `INSERT INTO products (id, category_id, name, slug, base_price_minor_usd, revision, created_at, updated_at)
       VALUES (?, ?, ?, ?, 100, 1, ?, ?)`,
      [
        "product-media-1",
        "category-1",
        "Producto con imagenes",
        "producto-con-imagenes",
        "2026-08-20T00:00:00.000Z",
        "2026-08-20T00:00:00.000Z",
      ],
    );
    let mediaCounter = 0;
    const mediaRepository = new ProductMediaRepository(executor, {
      nowIso: () => "2026-08-20T00:00:00.000Z",
      uuid: () => `media-${++mediaCounter}`,
    });
    const mediaInput = (key: string) => ({
      product_id: "product-media-1",
      r2_key: `products/product-media-1/${key}.webp`,
      bucket_scope: "staging",
      mime_type: "image/webp",
      size_bytes: 1024,
      width: 800,
      height: 600,
      checksum_sha256: (key === "second" ? "b" : "a").repeat(64),
      original_filename: `${key}.webp`,
      alt_text: null,
    });
    const first = await mediaRepository.attach(mediaInput("first"), "owner", "seed-media-1");
    const second = await mediaRepository.attach(mediaInput("second"), "owner", "seed-media-2");

    const unauthorized = await createWorkerRequestHandler()(
      new Request("https://publiex.test/api/v1/products/product-media-1/media"),
    );
    expect(unauthorized.status).toBe(401);

    const missing = await handler(
      request("/api/v1/products/missing/media", token),
      authorizedEnv(),
    );
    expect(missing.status).toBe(404);

    const list = await handler(
      request("/api/v1/products/product-media-1/media", token),
      authorizedEnv(),
    );
    expect(list.status).toBe(200);
    const listBody = (await list.json()) as {
      media: Array<{
        media_id: string;
        sort_order: number;
        is_cover: boolean;
        alt_text: string | null;
      }>;
      request_id: string;
    };
    expect(listBody.media.map((item) => item.media_id)).toEqual([first.media_id, second.media_id]);
    expect(listBody.media[0]?.is_cover).toBe(true);
    expect(listBody.request_id).toBeTruthy();

    const reorderInit = {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        "Idempotency-Key": "12121212-1212-4121-8121-121212121212",
      },
      body: JSON.stringify({ media_ids: [second.media_id, first.media_id] }),
    } satisfies RequestInit;
    const reordered = await handler(
      request("/api/v1/products/product-media-1/media/order", token, reorderInit),
      authorizedEnv(),
    );
    expect(reordered.status).toBe(200);
    const reorderedBody = (await reordered.json()) as {
      media: Array<{ media_id: string; sort_order: number }>;
    };
    expect(reorderedBody.media.map((item) => item.media_id)).toEqual([
      second.media_id,
      first.media_id,
    ]);

    const replay = await handler(
      request("/api/v1/products/product-media-1/media/order", token, reorderInit),
      authorizedEnv(),
    );
    expect(replay.status).toBe(200);
    expect((await replay.json()) as { media: unknown[] }).toMatchObject({
      media: expect.arrayContaining([expect.objectContaining({ media_id: second.media_id })]),
    });

    const cover = await handler(
      request(`/api/v1/products/product-media-1/media/${second.media_id}/cover`, token, {
        method: "PUT",
        headers: { "Idempotency-Key": "13131313-1313-4131-8131-131313131313" },
      }),
      authorizedEnv(),
    );
    expect(cover.status).toBe(200);
    const coverBody = (await cover.json()) as {
      media: Array<{ media_id: string; is_cover: boolean }>;
    };
    expect(coverBody.media.find((item) => item.media_id === second.media_id)?.is_cover).toBe(true);

    const alt = await handler(
      request(`/api/v1/products/product-media-1/media/${first.media_id}`, token, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "14141414-1414-4141-8141-141414141414",
        },
        body: JSON.stringify({ alt_text: "Vista frontal" }),
      }),
      authorizedEnv(),
    );
    expect(alt.status).toBe(200);
    const altBody = (await alt.json()) as {
      media: Array<{ media_id: string; alt_text: string | null }>;
    };
    expect(altBody.media.find((item) => item.media_id === first.media_id)?.alt_text).toBe(
      "Vista frontal",
    );

    const deleted = await handler(
      request(`/api/v1/products/product-media-1/media/${second.media_id}`, token, {
        method: "DELETE",
        headers: { "Idempotency-Key": "15151515-1515-4151-8151-151515151515" },
      }),
      authorizedEnv(),
    );
    expect(deleted.status).toBe(200);
    const deletedBody = (await deleted.json()) as {
      media: Array<{ media_id: string; is_cover: boolean }>;
    };
    expect(deletedBody.media).toHaveLength(1);
    expect(deletedBody.media[0]).toMatchObject({ media_id: first.media_id, is_cover: true });

    // Legacy idempotency rows stored only the response media array. A replay
    // after the lifecycle cut must preserve that public response shape.
    await executor.execute(
      "UPDATE idempotency_keys SET result_json = ? WHERE scope = ? AND key = ?",
      [
        JSON.stringify(deletedBody.media),
        `products:product-media-1:media:${second.media_id}:delete`,
        "15151515-1515-4151-8151-151515151515",
      ],
    );
    const legacyReplay = await handler(
      request(`/api/v1/products/product-media-1/media/${second.media_id}`, token, {
        method: "DELETE",
        headers: { "Idempotency-Key": "15151515-1515-4151-8151-151515151515" },
      }),
      authorizedEnv(),
    );
    expect(legacyReplay.status).toBe(200);
    expect(await legacyReplay.json()).toMatchObject({
      media: [{ media_id: first.media_id, is_cover: true }],
    });

    const invalidMethod = await handler(
      request("/api/v1/products/product-media-1/media", token, {
        method: "POST",
        headers: { "Idempotency-Key": "16161616-1616-4161-8161-161616161616" },
      }),
      authorizedEnv(),
    );
    expect(invalidMethod.status).toBe(405);
  });

  it("entrega el binario privado solo cuando pertenece al producto solicitado", async () => {
    const { executor, token } = await setup();
    await executor.execute(
      `INSERT INTO products (id, category_id, name, slug, base_price_minor_usd, revision, created_at, updated_at)
       VALUES (?, ?, ?, ?, 100, 1, ?, ?)`,
      [
        "product-content-1",
        "category-1",
        "Producto con contenido",
        "producto-con-contenido",
        "2026-08-20T00:00:00.000Z",
        "2026-08-20T00:00:00.000Z",
      ],
    );
    const attached = await new ProductMediaRepository(executor, {
      nowIso: () => "2026-08-20T00:00:00.000Z",
      uuid: () => "media-content-1",
    }).attach(
      {
        product_id: "product-content-1",
        r2_key: "products/product-content-1/media-content-1/foto.png",
        bucket_scope: "private",
        mime_type: "image/png",
        size_bytes: 4,
        width: 1,
        height: 1,
        checksum_sha256: "a".repeat(64),
        original_filename: "foto.png",
        alt_text: "Vista frontal",
      },
      "owner",
      "seed-content",
    );
    const reads: string[] = [];
    const mediaReader: MediaObjectReader = {
      async get(key) {
        reads.push(key);
        return key.endsWith("foto.png")
          ? { body: new Uint8Array([1, 2, 3, 4]), etag: "etag-content-1" }
          : null;
      },
    };
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      mediaReader,
      turso: { executor },
    });
    const path = `/api/v1/products/product-content-1/media/${attached.media_id}/content`;

    const unauthorized = await handler(new Request(`https://publiex.test${path}`), authorizedEnv());
    expect(unauthorized.status).toBe(401);

    const response = await handler(request(path, token), authorizedEnv());
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("cache-control")).toBe("private, max-age=300");
    expect(response.headers.get("cdn-cache-control")).toBe("no-store");
    expect(response.headers.get("cache-control")).not.toMatch(/\bpublic\b|\bs-maxage\s*=/i);
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("etag")).toBe('"etag-content-1"');
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 4]));
    expect(reads).toEqual(["products/product-content-1/media-content-1/foto.png"]);

    const wrongRelation = await handler(
      request(`/api/v1/products/product-content-1/media/other-media/content`, token),
      authorizedEnv(),
    );
    expect(wrongRelation.status).toBe(404);
    expect(reads).toHaveLength(1);
  });

  it("media imagenes por un store inyectado, valida el contenido y reejecuta de forma segura", async () => {
    const { executor, token } = await setup();
    await executor.execute(
      `INSERT INTO products (id, category_id, name, slug, base_price_minor_usd, revision, created_at, updated_at)
       VALUES (?, ?, ?, ?, 100, 1, ?, ?)`,
      [
        "product-upload-1",
        "category-1",
        "Producto con carga",
        "producto-con-carga",
        "2026-08-20T00:00:00.000Z",
        "2026-08-20T00:00:00.000Z",
      ],
    );

    const puts: Array<{
      key: string;
      value: ArrayBuffer | ArrayBufferView | ReadableStream;
      options?: Parameters<MediaObjectStore["put"]>[2];
    }> = [];
    const deletes: string[] = [];
    const mediaStore: MediaObjectStore = {
      async put(key, value, options) {
        puts.push({ key, value, options });
      },
      async delete(key) {
        deletes.push(key);
      },
    };
    let mediaCounter = 0;
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      mediaStore,
      turso: {
        executor,
        clock: {
          nowIso: () => "2026-08-28T12:00:00.000Z",
          uuid: () => `media-upload-${++mediaCounter}`,
        },
      },
    });

    const png = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44,
      0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    ]);
    const uploadRequest = () => {
      const form = new FormData();
      form.set("file", new File([png], "foto.png", { type: "image/png" }));
      form.set("alt_text", "Vista frontal");
      return request("/api/v1/products/product-upload-1/media", token, {
        method: "POST",
        headers: { "Idempotency-Key": "17171717-1717-4171-8171-171717171717" },
        body: form,
      });
    };

    const response = await handler(uploadRequest(), authorizedEnv());
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      media: Array<{
        media_id: string;
        sort_order: number;
        is_cover: boolean;
        alt_text: string | null;
        media: { r2_key: string; mime_type: string; width: number; height: number };
      }>;
      request_id: string;
    };
    expect(body.media).toHaveLength(1);
    expect(body.media[0]).toMatchObject({
      media_id: "media-upload-1",
      sort_order: 0,
      is_cover: true,
      alt_text: "Vista frontal",
      media: {
        r2_key: "products/product-upload-1/media-upload-1/foto.png",
        mime_type: "image/png",
        width: 1,
        height: 1,
      },
    });
    expect(body.request_id).toBeTruthy();
    expect(puts).toHaveLength(1);
    expect(puts[0]?.options).toMatchObject({
      httpMetadata: { contentType: "image/png" },
      customMetadata: {
        entity_type: "products",
        entity_id: "product-upload-1",
      },
    });

    const persisted = await executor.execute(
      `SELECT mo.status, mo.size_bytes, mo.width, mo.height, mo.checksum_sha256,
              pm.sort_order, pm.is_cover, pm.alt_text
         FROM media_objects mo
         JOIN product_media pm ON pm.media_id = mo.id
        WHERE mo.id = ?`,
      ["media-upload-1"],
    );
    expect(persisted.rows[0]).toMatchObject({
      status: "ready",
      size_bytes: png.byteLength,
      width: 1,
      height: 1,
      sort_order: 0,
      is_cover: 1,
      alt_text: "Vista frontal",
    });
    expect(String(persisted.rows[0]?.checksum_sha256)).toMatch(/^[0-9a-f]{64}$/u);

    const replay = await handler(uploadRequest(), authorizedEnv());
    expect(replay.status).toBe(200);
    expect(await replay.json()).toMatchObject({
      media: [expect.objectContaining({ media_id: "media-upload-1" })],
    });
    expect(puts).toHaveLength(1);
    expect(deletes).toEqual([]);

    const invalidForm = new FormData();
    invalidForm.set(
      "file",
      new File([new Uint8Array([1, 2, 3])], "falso.png", { type: "image/png" }),
    );
    const invalid = await handler(
      request("/api/v1/products/product-upload-1/media", token, {
        method: "POST",
        headers: { "Idempotency-Key": "18181818-1818-4181-8181-181818181818" },
        body: invalidForm,
      }),
      authorizedEnv(),
    );
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toMatchObject({ error: { code: "VALIDATION_ERROR" } });
    expect(puts).toHaveLength(1);

    const missingLength = await handler(
      request("/api/v1/products/product-upload-1/media", token, {
        method: "POST",
        headers: {
          "Idempotency-Key": "19191919-1919-4191-8191-191919191919",
          "content-type": "multipart/form-data; boundary=publiex",
        },
      }),
      authorizedEnv(),
    );
    expect(missingLength.status).toBe(411);
    expect(await missingLength.json()).toMatchObject({ error: { code: "VALIDATION_ERROR" } });

    const tooLarge = await handler(
      request("/api/v1/products/product-upload-1/media", token, {
        method: "POST",
        headers: {
          "Idempotency-Key": "20202020-2020-4202-8202-202020202020",
          "content-type": "multipart/form-data; boundary=publiex",
          "content-length": String(6 * 1024 * 1024),
        },
        body: "x",
      }),
      authorizedEnv(),
    );
    expect(tooLarge.status).toBe(413);
    expect(await tooLarge.json()).toMatchObject({ error: { code: "VALIDATION_ERROR" } });

    const unavailableHandler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      turso: { executor },
    });
    const unavailable = await unavailableHandler(uploadRequest(), authorizedEnv());
    expect(unavailable.status).toBe(503);
  });

  it("compensa una carga de producto ante fallo de Turso y permite reintentar la misma clave", async () => {
    const { executor: baseExecutor, token } = await setup();
    await baseExecutor.execute(
      `INSERT INTO products (id, category_id, name, slug, base_price_minor_usd, revision, created_at, updated_at)
       VALUES (?, ?, ?, ?, 100, 1, ?, ?)`,
      [
        "product-upload-failure",
        "category-1",
        "Producto con fallo controlado",
        "producto-con-fallo-controlado",
        "2026-08-20T00:00:00.000Z",
        "2026-08-20T00:00:00.000Z",
      ],
    );
    let failMetadata = true;
    const executor = executorWithFailure(
      baseExecutor,
      (sql) => failMetadata && sql.toUpperCase().includes("INSERT INTO MEDIA_OBJECTS"),
    );
    const puts: string[] = [];
    const deletes: string[] = [];
    const mediaStore: MediaObjectStore = {
      async put(key) {
        puts.push(key);
      },
      async delete(key) {
        deletes.push(key);
      },
    };
    let mediaCounter = 0;
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      mediaStore,
      turso: {
        executor,
        clock: {
          nowIso: () => "2026-08-30T12:00:00.000Z",
          uuid: () => `media-failure-${++mediaCounter}`,
        },
      },
    });
    const png = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44,
      0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    ]);
    const uploadRequest = () => {
      const form = new FormData();
      form.set("file", new File([png], "fallo.png", { type: "image/png" }));
      return request("/api/v1/products/product-upload-failure/media", token, {
        method: "POST",
        headers: { "Idempotency-Key": "abababab-abab-4aba-8aba-abababababab" },
        body: form,
      });
    };

    const failed = await handler(uploadRequest(), authorizedEnv());
    expect(failed.status).toBe(503);
    expect(await failed.json()).toMatchObject({
      error: { code: "SERVICE_UNAVAILABLE" },
    });
    expect(puts).toEqual(["products/product-upload-failure/media-failure-1/fallo.png"]);
    expect(deletes).toEqual(["products/product-upload-failure/media-failure-1/fallo.png"]);

    const orphanCheck = await baseExecutor.execute(
      `SELECT
         (SELECT COUNT(*) FROM media_objects WHERE id = ?) AS media_count,
         (SELECT COUNT(*) FROM product_media WHERE media_id = ?) AS relation_count,
         (SELECT COUNT(*) FROM idempotency_keys WHERE key = ?) AS idempotency_count`,
      ["media-failure-1", "media-failure-1", "abababab-abab-4aba-8aba-abababababab"],
    );
    expect(orphanCheck.rows[0]).toMatchObject({
      media_count: 0,
      relation_count: 0,
      idempotency_count: 0,
    });

    failMetadata = false;
    const retried = await handler(uploadRequest(), authorizedEnv());
    expect(retried.status).toBe(200);
    expect(puts).toHaveLength(2);
    expect(deletes).toHaveLength(1);
    expect(await retried.json()).toMatchObject({
      media: [expect.objectContaining({ media_id: "media-failure-2" })],
    });
    const completedKey = await baseExecutor.execute(
      "SELECT status FROM idempotency_keys WHERE key = ?",
      ["abababab-abab-4aba-8aba-abababababab"],
    );
    expect(completedKey.rows[0]).toMatchObject({ status: "completed" });
  });

  it("coordina la eliminación del objeto de producto después del commit y reintenta R2", async () => {
    const { executor, token } = await setup();
    await executor.execute(
      `INSERT INTO products (id, category_id, name, slug, base_price_minor_usd, revision, created_at, updated_at)
       VALUES (?, ?, ?, ?, 100, 1, ?, ?)`,
      [
        "product-delete-media",
        "category-1",
        "Producto para eliminar media",
        "producto-eliminar-media",
        "2026-08-30T00:00:00.000Z",
        "2026-08-30T00:00:00.000Z",
      ],
    );
    const media = await new ProductMediaRepository(executor, {
      nowIso: () => "2026-08-30T12:00:00.000Z",
      uuid: () => "product-delete-media-1",
    }).attach(
      {
        product_id: "product-delete-media",
        r2_key: "products/product-delete-media/product-delete-media-1/foto.png",
        bucket_scope: "private",
        mime_type: "image/png",
        size_bytes: 4,
        width: 1,
        height: 1,
        checksum_sha256: "a".repeat(64),
        original_filename: "foto.png",
        alt_text: null,
      },
      "owner",
      "seed-delete-media",
    );

    let failDelete = true;
    const deletes: string[] = [];
    const mediaStore: MediaObjectStore = {
      async put() {},
      async delete(key) {
        deletes.push(key);
        if (failDelete) throw new Error("r2 unavailable");
      },
    };
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      mediaStore,
      turso: {
        executor,
        clock: {
          nowIso: () => "2026-08-30T12:00:00.000Z",
          uuid: () => crypto.randomUUID(),
        },
      },
    });
    const deletionRequest = () =>
      request(`/api/v1/products/product-delete-media/media/${media.media_id}`, token, {
        method: "DELETE",
        headers: { "Idempotency-Key": "dddddddd-dddd-4ddd-8ddd-dddddddddddd" },
      });

    const failed = await handler(deletionRequest(), authorizedEnv());
    expect(failed.status).toBe(503);
    expect(deletes).toEqual(["products/product-delete-media/product-delete-media-1/foto.png"]);
    const failedStatus = await executor.execute("SELECT status FROM media_objects WHERE id = ?", [
      media.media_id,
    ]);
    expect(failedStatus.rows[0]).toMatchObject({ status: "delete_failed" });

    failDelete = false;
    const retried = await handler(deletionRequest(), authorizedEnv());
    expect(retried.status).toBe(200);
    expect(deletes).toHaveLength(2);
    expect(await retried.json()).toMatchObject({ media: [] });
    const completedStatus = await executor.execute(
      "SELECT status FROM media_objects WHERE id = ?",
      [media.media_id],
    );
    expect(completedStatus.rows[0]).toMatchObject({ status: "pending_delete" });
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
    expect(listBody.quotes[0]).toMatchObject({ customer_name_snapshot: "Cliente" });

    const invalidFilter = await handler(
      authorizedRequest("/api/v1/quotes?customer_id=customer-1&limit=10", token),
      authorizedEnv(),
    );
    expect(invalidFilter.status).toBe(400);
    const scopedList = await handler(
      authorizedRequest("/api/v1/quotes?customer_id=customer-1", token),
      authorizedEnv(),
    );
    expect(scopedList.status).toBe(200);
    expect(((await scopedList.json()) as { quotes: unknown[] }).quotes).toEqual([]);
    const recentList = await handler(
      authorizedRequest("/api/v1/quotes?created_from=2026-08-01T00%3A00%3A00.000Z", token),
      authorizedEnv(),
    );
    expect(recentList.status).toBe(200);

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

    const renumbered = await handler(
      authorizedRequest(`/api/v1/quotes/${id}/renumber`, token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "77777777-7777-4777-8777-777777777777",
          "If-Match": '"4"',
        },
        body: JSON.stringify({ new_number: 42, reason: "Corrección del consecutivo" }),
      }),
      authorizedEnv(),
    );
    expect(renumbered.status).toBe(200);
    expect(renumbered.headers.get("etag")).toBe('"5"');
    expect(await renumbered.json()).toMatchObject({ quote: { id, document_number: "00042" } });

    const renumberReplay = await handler(
      authorizedRequest(`/api/v1/quotes/${id}/renumber`, token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "77777777-7777-4777-8777-777777777777",
          "If-Match": '"4"',
        },
        body: JSON.stringify({ new_number: 42, reason: "Corrección del consecutivo" }),
      }),
      authorizedEnv(),
    );
    expect(renumberReplay.status).toBe(200);
    expect(await renumberReplay.json()).toMatchObject({
      quote: { id, document_number: "00042", revision: 5 },
    });

    const invalidRenumber = await handler(
      authorizedRequest(`/api/v1/quotes/${id}/renumber`, token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "88888888-8888-4888-8888-888888888888",
          "If-Match": '"5"',
        },
        body: JSON.stringify({ new_number: 0, reason: "" }),
      }),
      authorizedEnv(),
    );
    expect(invalidRenumber.status).toBe(400);

    const staleRenumber = await handler(
      authorizedRequest(`/api/v1/quotes/${id}/renumber`, token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "99999999-9999-4999-8999-999999999999",
          "If-Match": '"4"',
        },
        body: JSON.stringify({ new_number: 43, reason: "Número externo" }),
      }),
      authorizedEnv(),
    );
    expect(staleRenumber.status).toBe(409);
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
    expect(listBody.orders[0]).toMatchObject({ customer_name_snapshot: "Cliente" });

    const invalidFilter = await handler(
      authorizedRequest("/api/v1/orders?customer_id=customer-1&offset=10", token),
      authorizedEnv(),
    );
    expect(invalidFilter.status).toBe(400);
    const scopedList = await handler(
      authorizedRequest("/api/v1/orders?customer_id=customer-1", token),
      authorizedEnv(),
    );
    expect(scopedList.status).toBe(200);
    expect(((await scopedList.json()) as { orders: unknown[] }).orders).toEqual([]);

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

  it("elimina un pedido sin dependencias con If-Match e idempotencia", async () => {
    const { handler, token } = await setup();
    const created = await handler(
      authorizedRequest("/api/v1/orders", token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        },
        body: JSON.stringify(input),
      }),
      authorizedEnv(),
    );
    const id = ((await created.json()) as { order: { id: string } }).order.id;
    const requestInit = {
      method: "DELETE",
      headers: {
        "Idempotency-Key": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        "If-Match": '"1"',
      },
    } satisfies RequestInit;
    const deleted = await handler(
      authorizedRequest(`/api/v1/orders/${id}`, token, requestInit),
      authorizedEnv(),
    );
    expect(deleted.status).toBe(204);
    expect(deleted.headers.get("cache-control")).toBe("no-store");

    const replay = await handler(
      authorizedRequest(`/api/v1/orders/${id}`, token, requestInit),
      authorizedEnv(),
    );
    expect(replay.status).toBe(204);

    const missing = await handler(
      authorizedRequest(`/api/v1/orders/${id}`, token),
      authorizedEnv(),
    );
    expect(missing.status).toBe(404);
  });
});

describe("website banners API", () => {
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
      `INSERT INTO categories (id, legacy_id, name, slug, is_active, revision, created_at, updated_at)
       VALUES ('banner-category', NULL, 'Categoría', 'categoria', 1, 1, ?, ?)`,
      ["2026-08-28T12:00:00.000Z", "2026-08-28T12:00:00.000Z"],
    );
    await executor.execute(
      `INSERT INTO products (
         id, legacy_id, category_id, name, slug, description, base_price_minor_usd,
         lead_time_min_days, lead_time_max_days, lead_time_basis, lead_time_note,
         is_active, is_web_visible, web_available_quantity, revision, created_at, updated_at
       ) VALUES ('banner-product', NULL, 'banner-category', 'Producto banner', 'producto-banner', NULL,
         100, NULL, NULL, 'unspecified', NULL, 1, 1, NULL, 1, ?, ?)`,
      ["2026-08-28T12:00:00.000Z", "2026-08-28T12:00:00.000Z"],
    );
    const token = await signToken();
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      turso: {
        executor,
        clock: { nowIso: () => "2026-08-28T12:00:00.000Z", uuid: () => crypto.randomUUID() },
      },
    });
    return { executor, handler, token };
  }

  function authorizedRequest(url: string, token: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set("cf-access-jwt-assertion", token);
    return new Request(`https://publiex.test${url}`, { ...init, headers });
  }

  it("protege y administra metadata con revision, orden e idempotencia", async () => {
    const denied = await createWorkerRequestHandler()(
      new Request(`https://publiex.test${WEBSITE_BANNERS_ENDPOINT}`),
    );
    expect(denied.status).toBe(401);

    const { handler, token } = await setup();
    const empty = await handler(
      authorizedRequest(WEBSITE_BANNERS_ENDPOINT, token),
      authorizedEnv(),
    );
    expect(empty.status).toBe(200);
    expect(await empty.json()).toMatchObject({ banners: [] });

    const firstInput = {
      title: "Promoción de verano",
      subtitle: "Hasta 20% de descuento",
      product_id: "banner-product",
      link_url: "/productos/producto-banner",
      position: 0,
      is_active: true,
    };
    const create = await handler(
      authorizedRequest(WEBSITE_BANNERS_ENDPOINT, token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "11111111-1111-4111-8111-111111111111",
        },
        body: JSON.stringify(firstInput),
      }),
      authorizedEnv(),
    );
    expect(create.status).toBe(201);
    expect(create.headers.get("etag")).toBe('"1"');
    const created = (await create.json()) as { banner: { id: string; product_name: string } };
    expect(created.banner.product_name).toBe("Producto banner");

    const replay = await handler(
      authorizedRequest(WEBSITE_BANNERS_ENDPOINT, token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "11111111-1111-4111-8111-111111111111",
        },
        body: JSON.stringify(firstInput),
      }),
      authorizedEnv(),
    );
    expect(replay.status).toBe(201);
    expect(((await replay.json()) as { banner: { id: string } }).banner.id).toBe(created.banner.id);

    const invalid = await handler(
      authorizedRequest(WEBSITE_BANNERS_ENDPOINT, token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "22222222-2222-4222-8222-222222222222",
        },
        body: JSON.stringify({ ...firstInput, link_url: "javascript:alert(1)" }),
      }),
      authorizedEnv(),
    );
    expect(invalid.status).toBe(400);

    const second = await handler(
      authorizedRequest(WEBSITE_BANNERS_ENDPOINT, token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "33333333-3333-4333-8333-333333333333",
        },
        body: JSON.stringify({ title: "Otro banner", is_active: false, position: 1 }),
      }),
      authorizedEnv(),
    );
    expect(second.status).toBe(201);
    const secondId = ((await second.json()) as { banner: { id: string } }).banner.id;

    const updated = await handler(
      authorizedRequest(`${WEBSITE_BANNERS_ENDPOINT}/${created.banner.id}`, token, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "44444444-4444-4444-8444-444444444444",
          "If-Match": '"1"',
        },
        body: JSON.stringify({ is_active: false, title: "Promoción editada" }),
      }),
      authorizedEnv(),
    );
    expect(updated.status).toBe(200);
    expect(updated.headers.get("etag")).toBe('"2"');
    expect(((await updated.json()) as { banner: { title: string } }).banner.title).toBe(
      "Promoción editada",
    );

    const reordered = await handler(
      authorizedRequest(WEBSITE_BANNERS_ORDER_ENDPOINT, token, {
        method: "PUT",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "55555555-5555-4555-8555-555555555555",
        },
        body: JSON.stringify({ banner_ids: [secondId, created.banner.id] }),
      }),
      authorizedEnv(),
    );
    expect(reordered.status).toBe(200);
    expect(((await reordered.json()) as { banners: Array<{ id: string }> }).banners[0]?.id).toBe(
      secondId,
    );

    const deleted = await handler(
      authorizedRequest(`${WEBSITE_BANNERS_ENDPOINT}/${secondId}`, token, {
        method: "DELETE",
        headers: {
          "Idempotency-Key": "66666666-6666-4666-8666-666666666666",
          "If-Match": '"1"',
        },
      }),
      authorizedEnv(),
    );
    expect(deleted.status).toBe(204);
    expect(deleted.headers.get("cache-control")).toBe("no-store");
    expect(deleted.headers.get("cdn-cache-control")).toBe("no-store");
    const remaining = await handler(
      authorizedRequest(WEBSITE_BANNERS_ENDPOINT, token),
      authorizedEnv(),
    );
    expect(((await remaining.json()) as { banners: unknown[] }).banners).toHaveLength(1);
  });

  it("carga una imagen de banner en R2, la enlaza una sola vez y la entrega de forma privada", async () => {
    const { executor, token } = await setup();
    const puts: string[] = [];
    const deletes: string[] = [];
    const mediaStore: MediaObjectStore = {
      async put(key) {
        puts.push(key);
      },
      async delete(key) {
        deletes.push(key);
      },
    };
    const reads: string[] = [];
    const mediaReader: MediaObjectReader = {
      async get(key) {
        reads.push(key);
        return { body: new Uint8Array([1, 2, 3]), etag: "banner-etag-1" };
      },
    };
    let mediaCounter = 0;
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      mediaStore,
      mediaReader,
      turso: {
        executor,
        clock: {
          nowIso: () => "2026-08-28T12:00:00.000Z",
          uuid: () => `banner-media-${++mediaCounter}`,
        },
      },
    });
    const created = await handler(
      authorizedRequest(WEBSITE_BANNERS_ENDPOINT, token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "77777777-7777-4777-8777-777777777777",
        },
        body: JSON.stringify({ title: "Banner con imagen", position: 0 }),
      }),
      authorizedEnv(),
    );
    expect(created.status).toBe(201);
    const bannerId = ((await created.json()) as { banner: { id: string } }).banner.id;

    const png = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44,
      0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    ]);
    const upload = () => {
      const form = new FormData();
      form.set("file", new File([png], "hero.png", { type: "image/png" }));
      return authorizedRequest(`${WEBSITE_BANNERS_ENDPOINT}/${bannerId}/media`, token, {
        method: "POST",
        headers: { "Idempotency-Key": "88888888-8888-4888-8888-888888888888" },
        body: form,
      });
    };

    const uploaded = await handler(upload(), authorizedEnv());
    expect(uploaded.status).toBe(200);
    const uploadedBody = (await uploaded.json()) as {
      banner: { id: string; media_id: string; revision: number };
    };
    expect(uploadedBody.banner).toMatchObject({
      id: bannerId,
      revision: 2,
    });
    const mediaId = uploadedBody.banner.media_id;
    expect(mediaId).toBeTruthy();
    expect(mediaId).not.toBe(bannerId);
    expect(puts).toEqual([`banners/${bannerId}/${mediaId}/hero.png`]);
    expect(deletes).toEqual([]);

    const replay = await handler(upload(), authorizedEnv());
    expect(replay.status).toBe(200);
    expect(((await replay.json()) as { banner: { media_id: string } }).banner.media_id).toBe(
      mediaId,
    );
    expect(puts).toHaveLength(1);

    const secondForm = new FormData();
    secondForm.set("file", new File([png], "other.png", { type: "image/png" }));
    const alreadyAttached = await handler(
      authorizedRequest(`${WEBSITE_BANNERS_ENDPOINT}/${bannerId}/media`, token, {
        method: "POST",
        headers: { "Idempotency-Key": "99999999-9999-4999-8999-999999999999" },
        body: secondForm,
      }),
      authorizedEnv(),
    );
    expect(alreadyAttached.status).toBe(409);
    expect(await alreadyAttached.json()).toMatchObject({
      error: { code: "REVISION_CONFLICT" },
    });
    expect(puts).toHaveLength(2);
    expect(deletes).toHaveLength(1);
    expect(deletes[0]).toBe(puts[1]);

    const contentPath = `${WEBSITE_BANNERS_ENDPOINT}/${bannerId}/media/${mediaId}/content`;
    const unauthorized = await handler(
      new Request(`https://publiex.test${contentPath}`),
      authorizedEnv(),
    );
    expect(unauthorized.status).toBe(401);
    const content = await handler(authorizedRequest(contentPath, token), authorizedEnv());
    expect(content.status).toBe(200);
    expect(content.headers.get("content-type")).toBe("image/png");
    expect(content.headers.get("content-length")).toBe("24");
    expect(content.headers.get("cache-control")).toBe("private, max-age=300");
    expect(content.headers.get("cdn-cache-control")).toBe("no-store");
    expect(content.headers.get("cache-control")).not.toMatch(/\bpublic\b|\bs-maxage\s*=/i);
    expect(content.headers.get("x-content-type-options")).toBe("nosniff");
    expect(content.headers.get("etag")).toBe('"banner-etag-1"');
    expect(new Uint8Array(await content.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
    expect(reads).toEqual([`banners/${bannerId}/${mediaId}/hero.png`]);
  });

  it("compensa una carga de banner ante fallo de Turso y permite reintentar la misma clave", async () => {
    const { executor: baseExecutor, handler: baseHandler, token } = await setup();
    const created = await baseHandler(
      authorizedRequest(WEBSITE_BANNERS_ENDPOINT, token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        },
        body: JSON.stringify({ title: "Banner con fallo controlado", position: 0 }),
      }),
      authorizedEnv(),
    );
    expect(created.status).toBe(201);
    const bannerId = ((await created.json()) as { banner: { id: string } }).banner.id;

    let failMetadata = true;
    const executor = executorWithFailure(
      baseExecutor,
      (sql) => failMetadata && sql.toUpperCase().includes("INSERT INTO MEDIA_OBJECTS"),
    );
    const puts: string[] = [];
    const deletes: string[] = [];
    const mediaStore: MediaObjectStore = {
      async put(key) {
        puts.push(key);
      },
      async delete(key) {
        deletes.push(key);
      },
    };
    let mediaCounter = 0;
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      mediaStore,
      turso: {
        executor,
        clock: {
          nowIso: () => "2026-08-30T12:00:00.000Z",
          uuid: () => `banner-failure-${++mediaCounter}`,
        },
      },
    });
    const png = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44,
      0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    ]);
    const uploadRequest = () => {
      const form = new FormData();
      form.set("file", new File([png], "fallo.png", { type: "image/png" }));
      return authorizedRequest(`${WEBSITE_BANNERS_ENDPOINT}/${bannerId}/media`, token, {
        method: "POST",
        headers: { "Idempotency-Key": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" },
        body: form,
      });
    };

    const failed = await handler(uploadRequest(), authorizedEnv());
    expect(failed.status).toBe(503);
    expect(await failed.json()).toMatchObject({
      error: { code: "SERVICE_UNAVAILABLE" },
    });
    expect(puts).toEqual([`banners/${bannerId}/banner-failure-1/fallo.png`]);
    expect(deletes).toEqual([`banners/${bannerId}/banner-failure-1/fallo.png`]);

    const orphanCheck = await baseExecutor.execute(
      `SELECT
         (SELECT COUNT(*) FROM media_objects WHERE id = ?) AS media_count,
         (SELECT media_id FROM banners WHERE id = ?) AS banner_media_id,
         (SELECT COUNT(*) FROM idempotency_keys WHERE key = ?) AS idempotency_count`,
      ["banner-failure-1", bannerId, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"],
    );
    expect(orphanCheck.rows[0]).toMatchObject({
      media_count: 0,
      banner_media_id: null,
      idempotency_count: 0,
    });

    failMetadata = false;
    const retried = await handler(uploadRequest(), authorizedEnv());
    expect(retried.status).toBe(200);
    expect(puts).toHaveLength(2);
    expect(deletes).toHaveLength(1);
    expect(await retried.json()).toMatchObject({
      banner: { id: bannerId, media_id: "banner-failure-2" },
    });
    const completedKey = await baseExecutor.execute(
      "SELECT status FROM idempotency_keys WHERE key = ?",
      ["bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"],
    );
    expect(completedKey.rows[0]).toMatchObject({ status: "completed" });
  });

  it("reemplaza y retira media de banner de forma atómica con limpieza R2 posterior", async () => {
    const { executor, handler: baseHandler, token } = await setup();
    const created = await baseHandler(
      authorizedRequest(WEBSITE_BANNERS_ENDPOINT, token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "12121212-1212-4121-8121-121212121212",
        },
        body: JSON.stringify({ title: "Banner reemplazable", position: 0 }),
      }),
      authorizedEnv(),
    );
    expect(created.status).toBe(201);
    const bannerId = ((await created.json()) as { banner: { id: string } }).banner.id;

    const puts: string[] = [];
    const deletes: string[] = [];
    const mediaStore: MediaObjectStore = {
      async put(key) {
        puts.push(key);
      },
      async delete(key) {
        deletes.push(key);
      },
    };
    let mediaCounter = 0;
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      mediaStore,
      turso: {
        executor,
        clock: {
          nowIso: () => "2026-08-31T12:00:00.000Z",
          uuid: () => `banner-replace-${++mediaCounter}`,
        },
      },
    });
    const png = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44,
      0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    ]);
    const upload = (key: string, filename: string) => {
      const form = new FormData();
      form.set("file", new File([png], filename, { type: "image/png" }));
      return authorizedRequest(`${WEBSITE_BANNERS_ENDPOINT}/${bannerId}/media`, token, {
        method: "POST",
        headers: { "Idempotency-Key": key },
        body: form,
      });
    };
    const first = await handler(
      upload("13131313-1313-4131-8131-131313131313", "primera.png"),
      authorizedEnv(),
    );
    expect(first.status).toBe(200);
    const firstBanner = (await first.json()) as {
      banner: { media_id: string; revision: number };
    };
    expect(firstBanner.banner).toMatchObject({ media_id: "banner-replace-1", revision: 2 });

    // Before F4-A2e, this idempotency row could contain the banner directly.
    // Replaying it must not assume the newer { banner, deletion } envelope.
    await executor.execute(
      "UPDATE idempotency_keys SET result_json = ? WHERE scope = ? AND key = ?",
      [
        JSON.stringify(firstBanner.banner),
        `website:banners:${bannerId}:media:create`,
        "13131313-1313-4131-8131-131313131313",
      ],
    );
    const legacyReplay = await handler(
      upload("13131313-1313-4131-8131-131313131313", "primera.png"),
      authorizedEnv(),
    );
    expect(legacyReplay.status).toBe(200);
    expect(await legacyReplay.json()).toMatchObject({
      banner: { id: bannerId, media_id: "banner-replace-1", revision: 2 },
    });
    expect(puts).toHaveLength(1);

    const replacementForm = new FormData();
    replacementForm.set("file", new File([png], "segunda.png", { type: "image/png" }));
    const replaced = await handler(
      authorizedRequest(`${WEBSITE_BANNERS_ENDPOINT}/${bannerId}/media`, token, {
        method: "PUT",
        headers: {
          "Idempotency-Key": "14141414-1414-4141-8141-141414141414",
          "If-Match": '"2"',
        },
        body: replacementForm,
      }),
      authorizedEnv(),
    );
    expect(replaced.status).toBe(200);
    const replacedBanner = (await replaced.json()) as {
      banner: { media_id: string; revision: number };
    };
    expect(replacedBanner.banner).toMatchObject({ media_id: "banner-replace-3", revision: 3 });
    expect(puts).toEqual([
      `banners/${bannerId}/banner-replace-1/primera.png`,
      `banners/${bannerId}/banner-replace-3/segunda.png`,
    ]);
    expect(deletes).toEqual([`banners/${bannerId}/banner-replace-1/primera.png`]);

    const removed = await handler(
      authorizedRequest(`${WEBSITE_BANNERS_ENDPOINT}/${bannerId}/media/banner-replace-3`, token, {
        method: "DELETE",
        headers: {
          "Idempotency-Key": "15151515-1515-4151-8151-151515151515",
          "If-Match": '"3"',
        },
      }),
      authorizedEnv(),
    );
    expect(removed.status).toBe(200);
    expect(await removed.json()).toMatchObject({
      banner: { id: bannerId, media_id: null, revision: 4 },
    });
    expect(deletes).toEqual([
      `banners/${bannerId}/banner-replace-1/primera.png`,
      `banners/${bannerId}/banner-replace-3/segunda.png`,
    ]);

    const states = await executor.execute(
      "SELECT id, status FROM media_objects WHERE id IN (?, ?) ORDER BY id",
      ["banner-replace-1", "banner-replace-3"],
    );
    expect(states.rows).toEqual([
      { id: "banner-replace-1", status: "pending_delete" },
      { id: "banner-replace-3", status: "pending_delete" },
    ]);
  });
});

describe("document files (R2)", () => {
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
      `INSERT INTO quotes (
         id, document_number, status, customer_name_snapshot, contact_phone_snapshot,
         currency, business_date, items_subtotal_minor, general_discount_minor,
         tax_enabled, tax_rate_basis_points, tax_minor, total_minor, revision,
         created_by, updated_by, created_at, updated_at
       ) VALUES (?, ?, 'open', ?, ?, 'USD', ?, 100, 0, 0, 0, 0, 100, 1, ?, ?, ?, ?)`,
      [
        "quote-doc-1",
        "00090",
        "Cliente documento",
        "+584121234567",
        "2026-08-31",
        "owner",
        "owner",
        "2026-08-31T00:00:00.000Z",
        "2026-08-31T00:00:00.000Z",
      ],
    );
    const objects = new Map<string, Uint8Array<ArrayBuffer>>();
    const puts: string[] = [];
    const deletes: string[] = [];
    const mediaStore: MediaObjectStore = {
      async put(key, value) {
        puts.push(key);
        const bytes =
          value instanceof Uint8Array
            ? new Uint8Array(value)
            : new Uint8Array(await new Response(value as BodyInit).arrayBuffer());
        objects.set(key, bytes as Uint8Array<ArrayBuffer>);
      },
      async delete(key) {
        deletes.push(key);
        objects.delete(key);
      },
    };
    const mediaReader: MediaObjectReader = {
      async get(key) {
        const body = objects.get(key);
        return body ? { body: body as unknown as BodyInit, etag: "document-etag" } : null;
      },
    };
    let sequence = 0;
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      mediaStore,
      mediaReader,
      turso: {
        executor,
        clock: {
          nowIso: () => "2026-08-31T12:00:00.000Z",
          uuid: () => `document-${++sequence}`,
        },
      },
    });
    const token = await signToken();
    const authorizedRequest = (url: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      headers.set("cf-access-jwt-assertion", token);
      return new Request(`https://publiex.test${url}`, { ...init, headers });
    };
    return { executor, handler, authorizedRequest, objects, puts, deletes };
  }

  it("lista, entrega y retira un PDF histórico sin exponer la clave R2", async () => {
    const { executor, handler, authorizedRequest, objects, deletes } = await setup();
    const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]);
    const storageKey = "documents/quote/quote-doc-1/document-legacy.pdf";
    await executor.execute(
      `INSERT INTO document_files (
         id, document_type, document_id, r2_key, bucket_scope, mime_type,
         size_bytes, checksum_sha256, original_filename, status, created_by,
         created_at, updated_at, deleted_at
       ) VALUES (?, 'quote', ?, ?, 'test-private', 'application/pdf', ?, ?, ?, 'ready', ?, ?, ?, NULL)`,
      [
        "document-legacy",
        "quote-doc-1",
        storageKey,
        bytes.byteLength,
        "a".repeat(64),
        "presupuesto-historico.pdf",
        "owner",
        "2026-08-31T11:00:00.000Z",
        "2026-08-31T11:00:00.000Z",
      ],
    );
    objects.set(storageKey, bytes as Uint8Array<ArrayBuffer>);
    const path = "/api/v1/documents/quote/quote-doc-1/files";

    const listed = await handler(authorizedRequest(path), authorizedEnv());
    expect(listed.status).toBe(200);
    expect(await listed.json()).toMatchObject({
      files: [expect.objectContaining({ id: "document-legacy" })],
    });

    const content = await handler(
      authorizedRequest(`${path}/document-legacy/content`),
      authorizedEnv(),
    );
    expect(content.status).toBe(200);
    expect(content.headers.get("content-type")).toBe("application/pdf");
    expect(content.headers.get("content-disposition")).toContain("presupuesto-historico.pdf");
    expect(content.headers.get("cache-control")).toBe("private, max-age=300");
    expect(content.headers.get("cdn-cache-control")).toBe("no-store");
    expect(content.headers.get("cache-control")).not.toMatch(/\bpublic\b|\bs-maxage\s*=/i);
    expect(new Uint8Array(await content.arrayBuffer())).toEqual(bytes);

    const removed = await handler(
      authorizedRequest(`${path}/document-legacy`, {
        method: "DELETE",
        headers: { "Idempotency-Key": "17171717-1717-4171-8171-171717171717" },
      }),
      authorizedEnv(),
    );
    expect(removed.status).toBe(200);
    expect(await removed.json()).toMatchObject({ files: [] });
    expect(deletes).toEqual([storageKey]);
  });

  it("rechaza nuevas cargas PDF sin consultar multipart ni R2", async () => {
    const { handler, authorizedRequest, puts } = await setup();
    const denied = await handler(
      new Request("https://publiex.test/api/v1/documents/quote/quote-doc-1/files"),
      authorizedEnv(),
    );
    expect(denied.status).toBe(401);
    const invalid = await handler(
      authorizedRequest("/api/v1/documents/quote/quote-doc-1/files", {
        method: "POST",
        body: "este cuerpo no debe leerse",
      }),
      authorizedEnv(),
    );
    expect(invalid.status).toBe(410);
    expect(await invalid.json()).toMatchObject({
      error: { code: "DOCUMENT_PERSISTENCE_DISABLED" },
    });
    expect(puts).toEqual([]);

    const noDatabaseHandler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
    });
    const withoutDatabase = await noDatabaseHandler(
      authorizedRequest("/api/v1/documents/receipt/receipt-1/files", { method: "POST" }),
      authorizedEnv(),
    );
    expect(withoutDatabase.status).toBe(410);
  });

  it("devuelve un error sanitizado si R2 falla al leer un PDF histórico", async () => {
    const { executor, authorizedRequest } = await setup();
    const storageKey = "documents/quote/quote-doc-1/document-r2-failure.pdf";
    await executor.execute(
      `INSERT INTO document_files (
         id, document_type, document_id, r2_key, bucket_scope, mime_type,
         size_bytes, checksum_sha256, original_filename, status, created_by,
         created_at, updated_at, deleted_at
       ) VALUES (?, 'quote', ?, ?, 'test-private', 'application/pdf', ?, ?, ?, 'ready', ?, ?, ?, NULL)`,
      [
        "document-r2-failure",
        "quote-doc-1",
        storageKey,
        6,
        "b".repeat(64),
        "presupuesto-r2-failure.pdf",
        "owner",
        "2026-08-31T11:00:00.000Z",
        "2026-08-31T11:00:00.000Z",
      ],
    );
    const leakedFailure = "R2_ACCESS_DENIED: bucket-token=private-secret customer@example.com";
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      turso: { executor },
      mediaReader: {
        async get() {
          throw new Error(leakedFailure);
        },
      },
    });

    const response = await handler(
      authorizedRequest("/api/v1/documents/quote/quote-doc-1/files/document-r2-failure/content"),
      authorizedEnv(),
    );
    expect(response.status).toBe(503);
    const body: unknown = await response.json();
    expect(isApiErrorBody(body)).toBe(true);
    if (!isApiErrorBody(body)) throw new Error("La respuesta no cumple ApiErrorBody");
    expect(body.error.code).toBe("SERVICE_UNAVAILABLE");
    expect(body.error.request_id).toBeTruthy();
    expect(JSON.stringify(body)).not.toContain(leakedFailure);
    expect(JSON.stringify(body)).not.toContain("private-secret");
    expect(JSON.stringify(body)).not.toContain("customer@example.com");
  });
});

describe("F8-A5 — integridad transversal de mutaciones privadas", () => {
  function matrixRequest(pathname: string, token: string, init: RequestInit = {}): Request {
    const headers = new Headers(init.headers);
    headers.set("cf-access-jwt-assertion", token);
    return new Request(`https://publiex.test${pathname}`, { ...init, headers });
  }

  async function matrixSetup() {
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

  it("rechaza mutaciones de todas las familias cuando el origen no está permitido", async () => {
    const token = await signToken();
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
    });
    const mutationFamilies = [
      "/api/v1/control/settings",
      "/api/v1/control/company",
      "/api/v1/control/documents",
      "/api/v1/control/reminders",
      "/api/v1/control/payment-methods",
      "/api/v1/control/exports",
      "/api/v1/web/rate",
      "/api/v1/web/publication",
      "/api/v1/web/banners",
      "/api/v1/customers",
      "/api/v1/categories",
      "/api/v1/products",
      "/api/v1/quotes",
      "/api/v1/orders",
      "/api/v1/payments",
      "/api/v1/marketing/campaigns",
      "/api/v1/marketing/templates",
    ];

    for (const pathname of mutationFamilies) {
      const response = await handler(
        matrixRequest(pathname, token, {
          method: "POST",
          headers: {
            Origin: "https://evil.example",
            "content-type": "application/json",
          },
          body: "{}",
        }),
        { ...authorizedEnv(), APP_ORIGIN: "https://publiex.test" },
      );
      expect(response.status, pathname).toBe(403);
      const body = (await response.json()) as { error: { code: string; request_id: string } };
      expect(body.error.code, pathname).toBe("FORBIDDEN");
      expect(body.error.request_id, pathname).toBeTruthy();
    }
  });

  it("rechaza campos desconocidos antes de reservar idempotencia en cada familia", async () => {
    const { executor, handler, token } = await matrixSetup();
    const quoteLike = {
      currency: "USD",
      business_date: "2026-09-02",
      customer_id: null,
      customer_name_snapshot: "Cliente matriz",
      contact_phone_snapshot: "+584121234567",
      contact_email_snapshot: null,
      general_discount_minor: 0,
      tax_enabled: false,
      tax_rate_basis_points: 0,
      items: [
        {
          sort_order: 0,
          category_name_snapshot: "Categoria",
          product_name_snapshot: "Producto",
          quantity: 1,
          listed_unit_price_minor: 100,
          applied_unit_price_minor: 100,
          is_custom: true,
        },
      ],
    };
    const invalidMutations = [
      {
        name: "configuración",
        pathname: "/api/v1/control/settings",
        method: "PUT",
        body: { key: "f8_a5", value: "1", unknown_field: true },
      },
      {
        name: "cliente",
        pathname: "/api/v1/customers",
        method: "POST",
        body: { type: "persona", name: "Cliente matriz", unknown_field: true },
      },
      {
        name: "categoría",
        pathname: "/api/v1/categories",
        method: "POST",
        body: { name: "Categoría matriz", unknown_field: true },
      },
      {
        name: "producto",
        pathname: "/api/v1/products",
        method: "POST",
        body: {
          name: "Producto matriz",
          category_id: "missing-category",
          base_price_minor_usd: 100,
          unknown_field: true,
        },
      },
      {
        name: "cotización",
        pathname: "/api/v1/quotes",
        method: "POST",
        body: { ...quoteLike, unknown_field: true },
      },
      {
        name: "pedido",
        pathname: "/api/v1/orders",
        method: "POST",
        body: { ...quoteLike, unknown_field: true },
      },
      {
        name: "campaña",
        pathname: "/api/v1/marketing/campaigns",
        method: "POST",
        body: {
          name: "Campaña matriz",
          subject: "Asunto",
          message: "Mensaje",
          selection: "all",
          unknown_field: true,
        },
      },
      {
        name: "plantilla",
        pathname: "/api/v1/marketing/templates",
        method: "POST",
        body: {
          name: "Plantilla matriz",
          subject_template: "Asunto",
          body_template: "Mensaje",
          unknown_field: true,
        },
      },
      {
        name: "banner",
        pathname: "/api/v1/web/banners",
        method: "POST",
        body: { title: "Banner matriz", unknown_field: true },
      },
    ] as const;

    for (const [index, mutation] of invalidMutations.entries()) {
      const response = await handler(
        matrixRequest(mutation.pathname, token, {
          method: mutation.method,
          headers: {
            "content-type": "application/json",
            "Idempotency-Key": `f8a5000${index}-0000-4000-8000-000000000000`,
          },
          body: JSON.stringify(mutation.body),
        }),
        authorizedEnv(),
      );
      expect(response.status, mutation.name).toBe(400);
      expect(await response.json(), mutation.name).toMatchObject({
        error: { code: "VALIDATION_ERROR" },
      });
    }

    const malformed = await handler(
      matrixRequest("/api/v1/control/settings", token, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: "not-json",
      }),
      authorizedEnv(),
    );
    expect(malformed.status).toBe(400);
    expect(await malformed.json()).toMatchObject({ error: { code: "VALIDATION_ERROR" } });

    const idempotencyRows = await executor.execute(
      "SELECT COUNT(*) AS total FROM idempotency_keys",
    );
    const auditRows = await executor.execute("SELECT COUNT(*) AS total FROM audit_log");
    expect(Number(idempotencyRows.rows[0]?.total)).toBe(0);
    expect(Number(auditRows.rows[0]?.total)).toBe(0);
  });

  it("mantiene una mutación de cliente idempotente, auditable y protegida contra revisiones obsoletas", async () => {
    const { executor, handler, token } = await matrixSetup();
    const createBody = { type: "persona", name: "Cliente F8-A5", email: "f8a5@example.test" };
    const createKey = "f8a50001-0000-4000-8000-000000000001";
    const create = await handler(
      matrixRequest("/api/v1/customers", token, {
        method: "POST",
        headers: { "content-type": "application/json", "Idempotency-Key": createKey },
        body: JSON.stringify(createBody),
      }),
      authorizedEnv(),
    );
    expect(create.status).toBe(201);
    const created = (await create.json()) as { customer: { id: string } };
    const customerId = created.customer.id;

    const auditAfterCreate = await executor.execute(
      "SELECT action, request_id FROM audit_log WHERE entity_type = 'customers' AND entity_id = ?",
      [customerId],
    );
    expect(auditAfterCreate.rows).toEqual([
      expect.objectContaining({ action: "create", request_id: expect.any(String) }),
    ]);

    const replay = await handler(
      matrixRequest("/api/v1/customers", token, {
        method: "POST",
        headers: { "content-type": "application/json", "Idempotency-Key": createKey },
        body: JSON.stringify(createBody),
      }),
      authorizedEnv(),
    );
    expect(replay.status).toBe(201);
    expect(((await replay.json()) as { customer: { id: string } }).customer.id).toBe(customerId);

    const update = await handler(
      matrixRequest(`/api/v1/customers/${customerId}`, token, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "f8a50001-0000-4000-8000-000000000002",
          "If-Match": '"1"',
        },
        body: JSON.stringify({ phone: "04141234567" }),
      }),
      authorizedEnv(),
    );
    expect(update.status).toBe(200);
    expect(update.headers.get("etag")).toBe('"2"');

    const stale = await handler(
      matrixRequest(`/api/v1/customers/${customerId}`, token, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "f8a50001-0000-4000-8000-000000000003",
          "If-Match": '"1"',
        },
        body: JSON.stringify({ phone: "04151234567" }),
      }),
      authorizedEnv(),
    );
    expect(stale.status).toBe(409);
    expect(await stale.json()).toMatchObject({ error: { code: "REVISION_CONFLICT" } });

    const persisted = await executor.execute("SELECT phone, revision FROM customers WHERE id = ?", [
      customerId,
    ]);
    expect(persisted.rows[0]).toMatchObject({ phone: "+584141234567", revision: 2 });
    const auditAfterConflict = await executor.execute(
      "SELECT action FROM audit_log WHERE entity_type = 'customers' AND entity_id = ? ORDER BY occurred_at, id",
      [customerId],
    );
    expect(auditAfterConflict.rows.map((row) => row.action)).toEqual(["create", "update"]);
  });

  it("revierte la mutación y su auditoría si falla la persistencia", async () => {
    const base = sqliteExecutor();
    await applyMigrations(
      base,
      loadMigrationSql().map((sql, index) => ({
        version: String(index + 1).padStart(4, "0"),
        sql,
      })),
    );
    const token = await signToken();
    const failingExecutor = executorWithFailure(base, (sql) =>
      sql.includes("INSERT INTO audit_log"),
    );
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      turso: { executor: failingExecutor },
    });
    const response = await handler(
      matrixRequest("/api/v1/categories", token, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": "f8a50001-0000-4000-8000-000000000004",
        },
        body: JSON.stringify({ name: "Categoría revertida" }),
      }),
      authorizedEnv(),
    );
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: { code: "SERVICE_UNAVAILABLE" } });

    const categories = await base.execute(
      "SELECT COUNT(*) AS total FROM categories WHERE name = ?",
      ["Categoría revertida"],
    );
    const idempotencyRows = await base.execute(
      "SELECT COUNT(*) AS total FROM idempotency_keys WHERE key = ?",
      ["f8a50001-0000-4000-8000-000000000004"],
    );
    const auditRows = await base.execute(
      "SELECT COUNT(*) AS total FROM audit_log WHERE entity_type = 'categories' AND action = 'create'",
    );
    expect(Number(categories.rows[0]?.total)).toBe(0);
    expect(Number(idempotencyRows.rows[0]?.total)).toBe(0);
    expect(Number(auditRows.rows[0]?.total)).toBe(0);
  });
});

describe("F8-A6 — lecturas privadas, queries y minimización de datos", () => {
  function privateRequest(pathname: string, token?: string): Request {
    const headers = new Headers();
    if (token) headers.set("cf-access-jwt-assertion", token);
    return new Request(`https://publiex.test${pathname}`, { headers });
  }

  async function expectUnauthorized(response: Response, pathname: string) {
    expect(response.status, pathname).toBe(401);
    const body: unknown = await response.json();
    expect(isApiErrorBody(body), pathname).toBe(true);
    if (!isApiErrorBody(body)) throw new Error("La respuesta no cumple ApiErrorBody");
    expect(body.error.code, pathname).toBe("UNAUTHORIZED");
    expect(body.error.request_id, pathname).toBeTruthy();
    const serialized = JSON.stringify(body);
    expect(serialized, pathname).not.toMatch(/(?:token|secret|password|authorization|sql)/i);
  }

  async function expectInvalidQuery(response: Response, pathname: string) {
    expect(response.status, pathname).toBe(400);
    const body: unknown = await response.json();
    expect(isApiErrorBody(body), pathname).toBe(true);
    if (!isApiErrorBody(body)) throw new Error("La respuesta no cumple ApiErrorBody");
    expect(body.error.code, pathname).toBe("VALIDATION_ERROR");
    expect(body.error.request_id, pathname).toBeTruthy();
    const serialized = JSON.stringify(body);
    expect(serialized, pathname).not.toMatch(/(?:token|secret|password|authorization|sql|select)/i);
  }

  it("requiere Access en todas las familias privadas de lectura", async () => {
    const handler = authorizedHandler();
    const privateReadPaths = [
      "/api/v1/session",
      "/api/v1/control",
      "/api/v1/control/settings?key=timezone",
      "/api/v1/control/company",
      "/api/v1/control/documents",
      "/api/v1/control/reminders",
      "/api/v1/control/payment-methods",
      "/api/v1/control/exports",
      "/api/v1/dashboard",
      "/api/v1/reports?report=sales&from=2026-08-01&to=2026-08-31",
      "/api/v1/web",
      "/api/v1/web/rate",
      "/api/v1/web/publication",
      "/api/v1/web/banners",
      "/api/v1/web/banners/banner-1",
      "/api/v1/documents/quote/quote-1/files",
      "/api/v1/documents/quote/quote-1/files/file-1/content",
      "/api/v1/categories",
      "/api/v1/categories/category-1",
      "/api/v1/customers",
      "/api/v1/customers/customer-1",
      "/api/v1/customers/customer-1/notes",
      "/api/v1/customers/customer-1/insights",
      "/api/v1/products",
      "/api/v1/products/product-1",
      "/api/v1/products/product-1/media",
      "/api/v1/products/product-1/media/media-1/content",
      "/api/v1/quotes",
      "/api/v1/quotes/quote-1",
      "/api/v1/orders",
      "/api/v1/orders/order-1",
      "/api/v1/payments/methods",
      "/api/v1/payments",
      "/api/v1/payments/payment-1",
      "/api/v1/payments/by-order/order-1",
      "/api/v1/payments/by-order/order-1/balance",
      "/api/v1/marketing/audience",
      "/api/v1/marketing/email-consents?customer_ids=customer-1",
      "/api/v1/marketing/email-consents/customer-1",
      "/api/v1/marketing/templates",
      "/api/v1/marketing/templates/template-1",
      "/api/v1/marketing/campaigns",
      "/api/v1/marketing/campaigns/campaign-1",
      "/api/v1/marketing/campaigns/campaign-1/results",
    ];

    for (const pathname of privateReadPaths) {
      await expectUnauthorized(await handler(privateRequest(pathname), authorizedEnv()), pathname);
    }
  });

  it("rechaza parámetros desconocidos antes de consultar datos privados", async () => {
    const token = await signToken();
    const handler = authorizedHandler();
    const invalidQueryPaths = [
      "/api/v1/control/settings?unknown=1",
      "/api/v1/control/company?unknown=1",
      "/api/v1/control/documents?unknown=1",
      "/api/v1/control/reminders?unknown=1",
      "/api/v1/control/payment-methods?unknown=1",
      "/api/v1/control/exports?unknown=1",
      "/api/v1/dashboard?unknown=1",
      "/api/v1/reports?unknown=1",
      "/api/v1/web?unknown=1",
      "/api/v1/web/rate?unknown=1",
      "/api/v1/web/publication?unknown=1",
      "/api/v1/web/banners?unknown=1",
      "/api/v1/web/banners/banner-1?unknown=1",
      "/api/v1/documents/quote/quote-1/files?unknown=1",
      "/api/v1/categories?unknown=1",
      "/api/v1/categories/category-1?unknown=1",
      "/api/v1/customers?unknown=1",
      "/api/v1/customers/customer-1?unknown=1",
      "/api/v1/customers/customer-1/notes?unknown=1",
      "/api/v1/customers/customer-1/insights?unknown=1",
      "/api/v1/products?unknown=1",
      "/api/v1/products/product-1?unknown=1",
      "/api/v1/products/product-1/media?unknown=1",
      "/api/v1/products/product-1/media/media-1/content?unknown=1",
      "/api/v1/quotes?unknown=1",
      "/api/v1/quotes/quote-1?unknown=1",
      "/api/v1/orders?unknown=1",
      "/api/v1/orders/order-1?unknown=1",
      "/api/v1/payments/methods?unknown=1",
      "/api/v1/payments?unknown=1",
      "/api/v1/payments/payment-1?unknown=1",
      "/api/v1/payments/by-order/order-1?unknown=1",
      "/api/v1/payments/by-order/order-1/balance?unknown=1",
      "/api/v1/marketing/audience?unknown=1",
      "/api/v1/marketing/email-consents?unknown=1",
      "/api/v1/marketing/email-consents/customer-1?unknown=1",
      "/api/v1/marketing/templates?unknown=1",
      "/api/v1/marketing/templates/template-1?unknown=1",
      "/api/v1/marketing/campaigns?unknown=1",
      "/api/v1/marketing/campaigns/campaign-1?unknown=1",
      "/api/v1/marketing/campaigns/campaign-1/results?unknown=1",
    ];

    for (const pathname of invalidQueryPaths) {
      await expectInvalidQuery(
        await handler(privateRequest(pathname, token), authorizedEnv()),
        pathname,
      );
    }
  });

  it("mantiene allowlists de respuesta y no serializa credenciales ni detalles internos", async () => {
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
    const cases = [
      { pathname: "/api/v1/session", keys: ["request_id", "user"] },
      { pathname: "/api/v1/control", keys: ["authorized", "request_id"] },
      {
        pathname: "/api/v1/dashboard",
        keys: [
          "period",
          "metrics",
          "daily_sales",
          "pending_orders",
          "attention",
          "activity",
          "opportunities",
          "request_id",
        ],
      },
      {
        pathname: "/api/v1/reports?report=sales&from=2026-08-01&to=2026-08-31",
        keys: [
          "report",
          "period",
          "filters",
          "kpis",
          "series",
          "rows",
          "comparisons",
          "request_id",
        ],
      },
      { pathname: "/api/v1/web/rate", keys: ["current", "history", "request_id"] },
      { pathname: "/api/v1/web/banners", keys: ["banners", "request_id"] },
      { pathname: "/api/v1/documents/quote/quote-1/files", keys: ["files", "request_id"] },
      { pathname: "/api/v1/categories", keys: ["categories", "request_id"] },
      {
        pathname: "/api/v1/customers",
        keys: ["customers", "total", "limit", "offset", "request_id"],
      },
      {
        pathname: "/api/v1/products",
        keys: ["products", "total", "limit", "offset", "request_id"],
      },
      { pathname: "/api/v1/quotes", keys: ["quotes", "request_id"] },
      { pathname: "/api/v1/orders", keys: ["orders", "request_id"] },
      { pathname: "/api/v1/payments/methods", keys: ["methods", "request_id"] },
      {
        pathname: "/api/v1/payments",
        keys: ["payments", "total", "limit", "offset", "request_id"],
      },
      {
        pathname: "/api/v1/marketing/audience",
        keys: ["audience", "total", "query", "as_of", "request_id"],
      },
      {
        pathname: "/api/v1/marketing/email-consents?customer_ids=customer-1",
        keys: ["consents", "request_id"],
      },
      { pathname: "/api/v1/marketing/templates", keys: ["templates", "request_id"] },
      { pathname: "/api/v1/marketing/campaigns", keys: ["campaigns", "request_id"] },
    ] as const;

    for (const testCase of cases) {
      const response = await handler(privateRequest(testCase.pathname, token), authorizedEnv());
      expect(response.status, testCase.pathname).toBe(200);
      const body = (await response.json()) as Record<string, unknown>;
      expect(Object.keys(body).sort(), testCase.pathname).toEqual([...testCase.keys].sort());
      expect(body.request_id, testCase.pathname).toEqual(expect.any(String));
      expect(JSON.stringify(body), testCase.pathname).not.toMatch(
        /(?:access_token|refresh_token|client_secret|password|authorization|r2_key|bucket_scope|stack|sql)/i,
      );
    }
  });
});

describe("F8-A7 — política de caché para respuestas privadas", () => {
  function privateRequest(pathname: string, token?: string): Request {
    const headers = new Headers();
    if (token) headers.set("cf-access-jwt-assertion", token);
    return new Request(`https://publiex.test${pathname}`, { headers });
  }

  it("impide almacenamiento compartido en éxitos y errores JSON privados", async () => {
    const token = await signToken();
    const handler = authorizedHandler();
    const cases = [
      { pathname: "/api/v1/control", token, status: 200 },
      { pathname: "/api/v1/control", token: undefined, status: 401 },
      { pathname: "/api/v1/control?unknown=1", token, status: 400 },
      { pathname: "/api/v1/dashboard", token, status: 503 },
    ] as const;

    for (const testCase of cases) {
      const response = await handler(
        privateRequest(testCase.pathname, testCase.token),
        authorizedEnv(),
      );
      const cacheControl = response.headers.get("cache-control");
      expect(response.status, testCase.pathname).toBe(testCase.status);
      expect(response.headers.get("content-type"), testCase.pathname).toMatch(
        /^application\/json/i,
      );
      expect(cacheControl, testCase.pathname).toBe("no-store");
      expect(cacheControl, testCase.pathname).not.toMatch(/\bpublic\b|\bs-maxage\s*=/i);
      expect(response.headers.get("cdn-cache-control"), testCase.pathname).toBe("no-store");
      expect(response.headers.get("x-content-type-options"), testCase.pathname).toBe("nosniff");
      expect(response.headers.get("referrer-policy"), testCase.pathname).toBe("no-referrer");
    }
  });
});

describe("WEB-A3 — analíticas comerciales", () => {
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
      `INSERT INTO categories
       (id, name, slug, is_active, revision, created_at, updated_at)
       VALUES (?, ?, ?, 1, 1, ?, ?)`,
      [
        "analytics-category",
        "Carteleras",
        "carteleras",
        "2026-09-04T00:00:00.000Z",
        "2026-09-04T00:00:00.000Z",
      ],
    );
    await executor.execute(
      `INSERT INTO products
       (id, category_id, name, slug, description, base_price_minor_usd,
        lead_time_basis, is_active, is_web_visible, revision, created_at, updated_at)
       VALUES (?, ?, ?, ?, NULL, ?, 'unspecified', 1, 1, 1, ?, ?)`,
      [
        "analytics-product",
        "analytics-category",
        "Hablador",
        "hablador",
        1500,
        "2026-09-04T00:00:00.000Z",
        "2026-09-04T00:00:00.000Z",
      ],
    );
    const token = await signToken();
    const handler = createWorkerRequestHandler({
      version: "test",
      accessAuth: { jwks: [publicJwk], nowSeconds: () => NOW_SECONDS },
      turso: {
        executor,
        clock: {
          nowIso: () => "2026-09-04T12:00:00.000Z",
          uuid: () => "analytics-request-id",
        },
      },
    });
    return { executor, handler, token };
  }

  it("acepta eventos públicos, ignora reintentos y expone el resumen privado", async () => {
    const { executor, handler, token } = await setup();
    const payload = {
      event_id: "analytics-event-1",
      event_type: "add_to_cart",
      product_slug: "hablador",
      source: "catalog",
      variant_name: null,
      quantity: 2,
      amount_usd_minor: 999_999,
    };
    const eventRequest = () =>
      new Request(`https://publiex.test${CATALOG_ANALYTICS_EVENTS_ENDPOINT}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });

    const first = await handler(eventRequest());
    const replay = await handler(eventRequest());
    expect(first.status).toBe(202);
    expect(replay.status).toBe(202);

    const analytics = await handler(
      requestWithToken(`${WEBSITE_ANALYTICS_ENDPOINT}?days=7`, token),
      authorizedEnv(),
    );
    expect(analytics.status).toBe(200);
    expect(await analytics.json()).toMatchObject({
      traffic: { visitors: null, pageviews: null, daily: [], status: "not_configured" },
      commerce: {
        add_to_cart_events: 1,
        units_added: 2,
        top_products: [{ product_slug: "hablador", units_added: 2 }],
      },
    });
    const rows = await executor.execute(
      "SELECT amount_usd_minor, COUNT(*) AS count FROM analytics_events",
    );
    expect(rows.rows[0]?.count).toBe(1);
    expect(rows.rows[0]?.amount_usd_minor).toBe(3000);
  });

  it("no requiere Access para escribir, pero protege la consulta privada", async () => {
    const { handler } = await setup();
    const missingAuth = await handler(
      new Request(`https://publiex.test${WEBSITE_ANALYTICS_ENDPOINT}`),
      authorizedEnv(),
    );
    expect(missingAuth.status).toBe(401);
    const wrongMethod = await handler(
      new Request(`https://publiex.test${CATALOG_ANALYTICS_EVENTS_ENDPOINT}`),
    );
    expect(wrongMethod.status).toBe(405);
  });
});
