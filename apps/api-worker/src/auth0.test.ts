import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { beforeAll, describe, expect, it } from "vitest";

import type { Jwk } from "./access-auth";
import {
  AUTH0_SESSION_COOKIE,
  AUTH0_TRANSACTION_COOKIE,
  createAuth0LoginResponse,
  handleAuth0Callback,
  handleAuth0Logout,
  requestAuth0PasswordChange,
  resolveAuth0Session,
} from "./auth0";
import type { Auth0AuthContext } from "./auth0";
import type { TursoExecutor } from "./turso";

const DOMAIN = "publiex-test.us.auth0.com";
const CLIENT_ID = "auth0-client-id";
const ISSUER = `https://${DOMAIN}/`;
const NOW_SECONDS = 1_700_000_000;

let publicJwk: Jwk;
let privateKey: CryptoKey;

function b64urlEncode(value: string | Uint8Array): string {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function cookieValue(setCookie: string | null, name: string): string {
  const prefix = `${name}=`;
  const value =
    setCookie
      ?.split(/,(?=\s*[^;,=]+=[^;,]+)/)
      .map((part) => part.trim())
      .find((part) => part.startsWith(prefix))
      ?.split(";")[0] ?? "";
  if (!value.startsWith(prefix)) throw new Error(`Falta la cookie ${name}.`);
  return value.slice(prefix.length);
}

async function signIdToken(overrides: Record<string, unknown> = {}): Promise<string> {
  const header = { alg: "RS256", typ: "JWT", kid: "auth0-test-key" };
  const payload = {
    iss: ISSUER,
    sub: "auth0|owner-1",
    aud: CLIENT_ID,
    exp: NOW_SECONDS + 300,
    nonce: "nonce-from-flow",
    email: "owner@publiex.test",
    name: "Propietario Publiex",
    ...overrides,
  };
  const headerB64 = b64urlEncode(JSON.stringify(header));
  const payloadB64 = b64urlEncode(JSON.stringify(payload));
  const data = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const signature = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", privateKey, data));
  return `${headerB64}.${payloadB64}.${b64urlEncode(signature)}`;
}

function sqliteExecutor(): TursoExecutor {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE auth_sessions (
      session_hash TEXT PRIMARY KEY NOT NULL,
      provider TEXT NOT NULL,
      provider_subject TEXT NOT NULL,
      email_snapshot TEXT NOT NULL,
      display_name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      revoked_at TEXT NULL
    );
  `);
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
  const transactionExecutor: TursoExecutor = { execute };
  return {
    execute,
    async transaction<T>(callback: (executor: TursoExecutor) => Promise<T>) {
      db.exec("BEGIN");
      try {
        const value = await callback(transactionExecutor);
        db.exec("COMMIT");
        return value;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

function context(fetcher: typeof fetch): Auth0AuthContext {
  return {
    domain: DOMAIN,
    clientId: CLIENT_ID,
    clientSecret: "auth0-client-secret",
    redirectUri: "https://publiex.test/auth/callback",
    postLogoutRedirectUri: "https://publiex.test/",
    sessionSecret: "auth0-session-secret-0123456789abcdef",
    databaseConnection: "Username-Password-Authentication",
    fetcher,
    jwks: [publicJwk],
    nowSeconds: () => NOW_SECONDS,
  };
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
  publicJwk = { ...jwk, kid: "auth0-test-key" };
});

describe("Auth0 BFF", () => {
  it("intercambia el callback y crea una sesion opaca resoluble", async () => {
    const executor = sqliteExecutor();
    const login = await createAuth0LoginResponse(context(fetch));
    const transaction = cookieValue(login.headers.get("set-cookie"), AUTH0_TRANSACTION_COOKIE);
    const authorizeUrl = new URL(login.headers.get("location") ?? "");
    const state = authorizeUrl.searchParams.get("state");
    const idToken = await signIdToken({ nonce: authorizeUrl.searchParams.get("nonce") });
    const fetcher: typeof fetch = async (input) => {
      expect(String(input)).toBe(`https://${DOMAIN}/oauth/token`);
      return Response.json({ id_token: idToken });
    };
    const callback = await handleAuth0Callback(
      new Request(`https://publiex.test/auth/callback?code=auth0-code&state=${state}`, {
        headers: { Cookie: `${AUTH0_TRANSACTION_COOKIE}=${transaction}` },
      }),
      context(fetcher),
      executor,
      { nowIso: () => "2023-11-14T22:13:20.000Z", uuid: () => "unused" },
    );

    expect(callback.status).toBe(302);
    const sessionToken = cookieValue(callback.headers.get("set-cookie"), AUTH0_SESSION_COOKIE);
    const resolved = await resolveAuth0Session(
      new Request("https://publiex.test/api/v1/session", {
        headers: { Cookie: `${AUTH0_SESSION_COOKIE}=${sessionToken}` },
      }),
      context(fetcher),
      executor,
    );
    expect(resolved).toMatchObject({
      status: "authorized",
      identity: {
        subject: "auth0|owner-1",
        email: "owner@publiex.test",
        displayName: "Propietario Publiex",
      },
    });
  });

  it("rechaza un callback con state alterado y no crea sesion", async () => {
    const executor = sqliteExecutor();
    const login = await createAuth0LoginResponse(context(fetch));
    const transaction = cookieValue(login.headers.get("set-cookie"), AUTH0_TRANSACTION_COOKIE);
    const response = await handleAuth0Callback(
      new Request("https://publiex.test/auth/callback?code=auth0-code&state=altered", {
        headers: { Cookie: `${AUTH0_TRANSACTION_COOKIE}=${transaction}` },
      }),
      context(fetch),
      executor,
    );
    expect(response.headers.get("location")).toContain("auth_error=invalid_callback");
    expect(
      (
        await resolveAuth0Session(
          new Request("https://publiex.test/api/v1/session"),
          context(fetch),
          executor,
        )
      ).status,
    ).toBe("unauthorized");
  });

  it("rechaza un callback con nonce alterado y no crea sesion", async () => {
    const executor = sqliteExecutor();
    const login = await createAuth0LoginResponse(context(fetch));
    const transaction = cookieValue(login.headers.get("set-cookie"), AUTH0_TRANSACTION_COOKIE);
    const authorizeUrl = new URL(login.headers.get("location") ?? "");
    const idToken = await signIdToken({ nonce: "nonce-different" });
    const fetcher: typeof fetch = async (input) => {
      expect(String(input)).toBe(`https://${DOMAIN}/oauth/token`);
      return Response.json({ id_token: idToken });
    };
    const response = await handleAuth0Callback(
      new Request(
        `https://publiex.test/auth/callback?code=auth0-code&state=${authorizeUrl.searchParams.get("state")}`,
        { headers: { Cookie: `${AUTH0_TRANSACTION_COOKIE}=${transaction}` } },
      ),
      context(fetcher),
      executor,
    );

    expect(response.headers.get("location")).toContain("auth_error=login_failed");
    expect(
      (
        await resolveAuth0Session(
          new Request("https://publiex.test/api/v1/session"),
          context(fetcher),
          executor,
        )
      ).status,
    ).toBe("unauthorized");
  });

  it("rechaza una transaccion Auth0 vencida antes de intercambiar el codigo", async () => {
    const executor = sqliteExecutor();
    const loginContext = { ...context(fetch), nowSeconds: () => NOW_SECONDS };
    const login = await createAuth0LoginResponse(loginContext);
    const transaction = cookieValue(login.headers.get("set-cookie"), AUTH0_TRANSACTION_COOKIE);
    const state = new URL(login.headers.get("location") ?? "").searchParams.get("state");
    const response = await handleAuth0Callback(
      new Request(`https://publiex.test/auth/callback?code=auth0-code&state=${state}`, {
        headers: { Cookie: `${AUTH0_TRANSACTION_COOKIE}=${transaction}` },
      }),
      { ...context(fetch), nowSeconds: () => NOW_SECONDS + 10 * 60 + 1 },
      executor,
    );

    expect(response.headers.get("location")).toContain("auth_error=invalid_callback");
  });

  it("falla cerrado cuando Turso no esta disponible al resolver una sesion", async () => {
    const executor: TursoExecutor = {
      async execute() {
        throw new Error("turso unavailable");
      },
    };

    const result = await resolveAuth0Session(
      new Request("https://publiex.test/api/v1/session", {
        headers: { Cookie: `${AUTH0_SESSION_COOKIE}${"="}${"e".repeat(43)}` },
      }),
      context(fetch),
      executor,
    );

    expect(result).toEqual({ status: "unavailable" });
  });

  it("rechaza sesiones vencidas, inactivas o revocadas", async () => {
    const cases = [
      { name: "vencida", expiresAt: NOW_SECONDS - 1, lastSeenAt: NOW_SECONDS },
      { name: "inactiva", expiresAt: NOW_SECONDS + 3600, lastSeenAt: NOW_SECONDS - 61 },
      { name: "revocada", expiresAt: NOW_SECONDS + 3600, lastSeenAt: NOW_SECONDS },
    ];

    for (const [index, sessionCase] of cases.entries()) {
      const executor = sqliteExecutor();
      const rawToken = String.fromCharCode(102 + index).repeat(43);
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rawToken));
      const sessionHash = Array.from(new Uint8Array(digest))
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("");
      await executor.execute(
        `INSERT INTO auth_sessions
         (session_hash, provider, provider_subject, email_snapshot, display_name,
          created_at, expires_at, last_seen_at, revoked_at)
        VALUES (?, 'auth0', ?, ?, ?, ?, ?, ?, ?)`,
        [
          sessionHash,
          "auth0|owner-1",
          "owner@publiex.test",
          "Propietario Publiex",
          new Date((NOW_SECONDS - 120) * 1000).toISOString(),
          new Date(sessionCase.expiresAt * 1000).toISOString(),
          new Date(sessionCase.lastSeenAt * 1000).toISOString(),
          sessionCase.name === "revocada"
            ? new Date((NOW_SECONDS - 30) * 1000).toISOString()
            : null,
        ],
      );

      const result = await resolveAuth0Session(
        new Request("https://publiex.test/api/v1/session", {
          headers: { Cookie: `${AUTH0_SESSION_COOKIE}=${rawToken}` },
        }),
        { ...context(fetch), inactivitySeconds: 60 },
        executor,
      );

      expect(result.status, sessionCase.name).toBe("unauthorized");
    }
  });

  it("revoca la sesion local durante el logout", async () => {
    const executor = sqliteExecutor();
    const rawToken = "c".repeat(43);
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rawToken));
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
    const response = await handleAuth0Logout(
      new Request("https://publiex.test/auth/logout", {
        headers: { Cookie: `${AUTH0_SESSION_COOKIE}=${rawToken}` },
      }),
      context(fetch),
      executor,
      { nowIso: () => "2023-11-14T22:13:20.000Z", uuid: () => "unused" },
    );
    expect(response.status).toBe(302);
    expect(response.headers.get("set-cookie")).toContain(`${AUTH0_SESSION_COOKIE}=;`);
    const revoked = await executor.execute(
      "SELECT revoked_at FROM auth_sessions WHERE session_hash = ?",
      [sessionHash],
    );
    expect(revoked.rows[0]?.revoked_at).toBe("2023-11-14T22:13:20.000Z");
  });

  it("solicita el cambio de contraseña en Auth0 sin recibir la contraseña", async () => {
    const executor = sqliteExecutor();
    const rawToken = "d".repeat(43);
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rawToken));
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
    const response = await requestAuth0PasswordChange(
      new Request("https://publiex.test/auth/change-password", {
        method: "POST",
        headers: { Cookie: `${AUTH0_SESSION_COOKIE}=${rawToken}` },
      }),
      context(async (input, init) => {
        expect(String(input)).toBe(`https://${DOMAIN}/dbconnections/change_password`);
        requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return new Response(null, { status: 200 });
      }),
      executor,
    );

    expect(response).toEqual({ status: "sent" });
    expect(requestBody).toEqual({
      client_id: CLIENT_ID,
      email: "owner@publiex.test",
      connection: "Username-Password-Authentication",
    });
    expect(JSON.stringify(requestBody)).not.toContain("password");
  });
});
