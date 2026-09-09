import type { AccessIdentity, Jwk } from "./access-auth";
import { inTransaction, systemClock } from "./turso";
import type { TursoClock, TursoExecutor } from "./turso";

export const AUTH0_SESSION_COOKIE = "publiex_session" as const;
export const AUTH0_TRANSACTION_COOKIE = "publiex_auth_tx" as const;
export const AUTH0_SESSION_INACTIVITY_SECONDS = 12 * 60 * 60;
export const AUTH0_SESSION_ABSOLUTE_SECONDS = 7 * 24 * 60 * 60;
export const AUTH0_DEFAULT_DATABASE_CONNECTION = "Username-Password-Authentication";

const TRANSACTION_MAX_AGE_SECONDS = 10 * 60;
const SESSION_SECRET_MIN_LENGTH = 32;

export interface Auth0AuthContext {
  readonly domain?: string;
  readonly clientId?: string;
  readonly clientSecret?: string;
  readonly redirectUri?: string;
  readonly postLogoutRedirectUri?: string;
  readonly sessionSecret?: string;
  readonly databaseConnection?: string;
  readonly fetcher?: typeof fetch;
  readonly jwks?: readonly Jwk[];
  readonly nowSeconds?: () => number;
  readonly inactivitySeconds?: number;
  readonly absoluteSeconds?: number;
}

export interface Auth0Identity extends AccessIdentity {
  readonly displayName: string;
}

export type Auth0SessionResult =
  | { readonly status: "authorized"; readonly identity: Auth0Identity }
  | { readonly status: "unauthorized" }
  | { readonly status: "unavailable" };

export type Auth0PasswordChangeResult =
  | { readonly status: "sent" }
  | { readonly status: "unauthorized" }
  | { readonly status: "unavailable" };

export class Auth0ConfigurationError extends Error {
  constructor() {
    super("La autenticacion Auth0 no esta configurada.");
    this.name = "Auth0ConfigurationError";
  }
}

export class Auth0ProtocolError extends Error {
  constructor() {
    super("No se pudo completar la autenticacion Auth0.");
    this.name = "Auth0ProtocolError";
  }
}

interface Auth0Transaction {
  readonly state: string;
  readonly nonce: string;
  readonly verifier: string;
  readonly expiresAt: number;
}

interface Auth0IdTokenClaims {
  readonly iss?: unknown;
  readonly sub?: unknown;
  readonly aud?: unknown;
  readonly exp?: unknown;
  readonly nonce?: unknown;
  readonly email?: unknown;
  readonly name?: unknown;
  readonly nickname?: unknown;
}

interface Auth0TokenResponse {
  readonly id_token?: unknown;
}

function b64urlEncode(value: string | Uint8Array): string {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function b64urlDecode(value: string): Uint8Array {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function decodeJson<T>(segment: string): T | undefined {
  try {
    return JSON.parse(new TextDecoder().decode(b64urlDecode(segment))) as T;
  } catch {
    return undefined;
  }
}

function randomToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return b64urlEncode(bytes);
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function hmacSign(value: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return b64urlEncode(new Uint8Array(signature));
}

async function hmacVerify(value: string, signature: string, secret: string): Promise<boolean> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  return crypto.subtle.verify(
    "HMAC",
    key,
    b64urlDecode(signature) as unknown as BufferSource,
    new TextEncoder().encode(value) as unknown as BufferSource,
  );
}

function normalizedDomain(value: string | undefined): string | undefined {
  const domain = value
    ?.trim()
    .replace(/^https?:\/\//, "")
    .replace(/\/$/, "");
  if (!domain || domain.includes("/") || domain.includes("\\")) return undefined;
  return domain;
}

function requiredConfig(
  context: Auth0AuthContext,
): Required<
  Pick<
    Auth0AuthContext,
    "clientId" | "clientSecret" | "redirectUri" | "postLogoutRedirectUri" | "sessionSecret"
  >
> & { readonly domain: string } {
  const domain = normalizedDomain(context.domain);
  if (
    !domain ||
    !context.clientId?.trim() ||
    !context.clientSecret?.trim() ||
    !context.redirectUri?.trim() ||
    !context.postLogoutRedirectUri?.trim() ||
    !context.sessionSecret?.trim() ||
    context.sessionSecret.trim().length < SESSION_SECRET_MIN_LENGTH
  ) {
    throw new Auth0ConfigurationError();
  }
  return {
    domain,
    clientId: context.clientId.trim(),
    clientSecret: context.clientSecret.trim(),
    redirectUri: context.redirectUri.trim(),
    postLogoutRedirectUri: context.postLogoutRedirectUri.trim(),
    sessionSecret: context.sessionSecret.trim(),
  };
}

function passwordChangeConfig(context: Auth0AuthContext): {
  readonly domain: string;
  readonly clientId: string;
  readonly databaseConnection: string;
} {
  const domain = normalizedDomain(context.domain);
  const clientId = context.clientId?.trim();
  const databaseConnection =
    context.databaseConnection?.trim() || AUTH0_DEFAULT_DATABASE_CONNECTION;
  if (!domain || !clientId || !databaseConnection) throw new Auth0ConfigurationError();
  return { domain, clientId, databaseConnection };
}

function getCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get("cookie");
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() === name) return part.slice(separator + 1).trim();
  }
  return undefined;
}

function setCookie(name: string, value: string, maxAge: number, path: string): string {
  return `${name}=${value}; Path=${path}; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

function deleteCookie(name: string, path: string): string {
  return `${name}=; Path=${path}; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

function redirect(location: string, cookies: readonly string[] = []): Response {
  const headers = new Headers({ Location: location, "Cache-Control": "no-store" });
  for (const cookie of cookies) headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 302, headers });
}

function rootLocation(request: Request, query?: string): string {
  const url = new URL("/", request.url);
  if (query) url.searchParams.set("auth_error", query);
  return url.toString();
}

async function sealTransaction(transaction: Auth0Transaction, secret: string): Promise<string> {
  const payload = b64urlEncode(JSON.stringify(transaction));
  return `${payload}.${await hmacSign(payload, secret)}`;
}

async function unsealTransaction(
  value: string,
  secret: string,
): Promise<Auth0Transaction | undefined> {
  try {
    const separator = value.lastIndexOf(".");
    if (separator <= 0) return undefined;
    const payload = value.slice(0, separator);
    const signature = value.slice(separator + 1);
    if (!(await hmacVerify(payload, signature, secret))) return undefined;
    const transaction = decodeJson<Auth0Transaction>(payload);
    if (
      !transaction ||
      typeof transaction.state !== "string" ||
      typeof transaction.nonce !== "string" ||
      typeof transaction.verifier !== "string" ||
      typeof transaction.expiresAt !== "number"
    ) {
      return undefined;
    }
    return transaction;
  } catch {
    return undefined;
  }
}

async function pkceChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return b64urlEncode(new Uint8Array(digest));
}

export async function createAuth0LoginResponse(context: Auth0AuthContext): Promise<Response> {
  const config = requiredConfig(context);
  const now = context.nowSeconds?.() ?? Math.floor(Date.now() / 1000);
  const transaction: Auth0Transaction = {
    state: randomToken(),
    nonce: randomToken(),
    verifier: randomToken(),
    expiresAt: now + TRANSACTION_MAX_AGE_SECONDS,
  };
  const authorize = new URL(`https://${config.domain}/authorize`);
  authorize.searchParams.set("response_type", "code");
  authorize.searchParams.set("client_id", config.clientId);
  authorize.searchParams.set("redirect_uri", config.redirectUri);
  authorize.searchParams.set("scope", "openid profile email");
  authorize.searchParams.set("state", transaction.state);
  authorize.searchParams.set("nonce", transaction.nonce);
  authorize.searchParams.set("code_challenge", await pkceChallenge(transaction.verifier));
  authorize.searchParams.set("code_challenge_method", "S256");
  return redirect(authorize.toString(), [
    setCookie(
      AUTH0_TRANSACTION_COOKIE,
      await sealTransaction(transaction, config.sessionSecret),
      TRANSACTION_MAX_AGE_SECONDS,
      "/auth",
    ),
  ]);
}

async function exchangeCode(
  code: string,
  transaction: Auth0Transaction,
  context: Auth0AuthContext,
  config: ReturnType<typeof requiredConfig>,
): Promise<string> {
  const fetcher = context.fetcher ?? fetch;
  const response = await fetcher(`https://${config.domain}/oauth/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      redirect_uri: config.redirectUri,
      code_verifier: transaction.verifier,
    }),
  });
  if (!response.ok) throw new Auth0ProtocolError();
  const body = (await response.json()) as Auth0TokenResponse;
  if (typeof body.id_token !== "string") throw new Auth0ProtocolError();
  return body.id_token;
}

function audIncludes(aud: unknown, clientId: string): boolean {
  return aud === clientId || (Array.isArray(aud) && aud.includes(clientId));
}

async function verifyIdToken(
  token: string,
  transaction: Auth0Transaction,
  context: Auth0AuthContext,
  config: ReturnType<typeof requiredConfig>,
): Promise<Auth0Identity> {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Auth0ProtocolError();
  const [rawHeader, rawPayload, rawSignature] = parts;
  if (!rawHeader || !rawPayload || !rawSignature) throw new Auth0ProtocolError();
  const header = decodeJson<{ readonly alg?: unknown; readonly kid?: unknown }>(rawHeader);
  const claims = decodeJson<Auth0IdTokenClaims>(rawPayload);
  if (
    !header ||
    !claims ||
    header.alg !== "RS256" ||
    typeof header.kid !== "string" ||
    !header.kid.trim()
  ) {
    throw new Auth0ProtocolError();
  }
  const now = context.nowSeconds?.() ?? Math.floor(Date.now() / 1000);
  if (
    claims.iss !== `https://${config.domain}/` ||
    !audIncludes(claims.aud, config.clientId) ||
    typeof claims.exp !== "number" ||
    claims.exp <= now ||
    claims.nonce !== transaction.nonce
  ) {
    throw new Auth0ProtocolError();
  }
  if (
    typeof claims.sub !== "string" ||
    !claims.sub.trim() ||
    typeof claims.email !== "string" ||
    !claims.email.trim()
  ) {
    throw new Auth0ProtocolError();
  }

  const fetcher = context.fetcher ?? fetch;
  let keys: readonly Jwk[];
  if (context.jwks && context.jwks.length > 0) {
    keys = context.jwks;
  } else {
    const jwksResponse = await fetcher(`https://${config.domain}/.well-known/jwks.json`);
    if (!jwksResponse.ok) throw new Auth0ProtocolError();
    const body = (await jwksResponse.json()) as { readonly keys?: readonly Jwk[] };
    keys = body.keys ?? [];
  }
  const key = keys.find((candidate) => candidate.kid === header.kid);
  if (!key) throw new Auth0ProtocolError();
  const cryptoKey = await crypto.subtle.importKey(
    "jwk",
    key,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    cryptoKey,
    b64urlDecode(rawSignature) as unknown as BufferSource,
    new TextEncoder().encode(`${rawHeader}.${rawPayload}`) as unknown as BufferSource,
  );
  if (!valid) throw new Auth0ProtocolError();

  const email = claims.email.trim();
  const displayName =
    (typeof claims.name === "string" && claims.name.trim()) ||
    (typeof claims.nickname === "string" && claims.nickname.trim()) ||
    email;
  return { subject: claims.sub.trim(), email, displayName };
}

async function createSession(
  executor: TursoExecutor,
  identity: Auth0Identity,
  context: Auth0AuthContext,
  clock: TursoClock,
): Promise<string> {
  const rawToken = randomToken();
  const now = context.nowSeconds?.() ?? Math.floor(Date.now() / 1000);
  const absoluteSeconds = context.absoluteSeconds ?? AUTH0_SESSION_ABSOLUTE_SECONDS;
  const nowIso = clock.nowIso();
  const expiresAt = new Date((now + absoluteSeconds) * 1000).toISOString();
  const sessionHash = await sha256(rawToken);
  await inTransaction(executor, async (transaction) => {
    const inserted = await transaction.execute(
      `INSERT INTO auth_sessions
       (session_hash, provider, provider_subject, email_snapshot, display_name,
        created_at, expires_at, last_seen_at)
       VALUES (?, 'auth0', ?, ?, ?, ?, ?, ?)`,
      [
        sessionHash,
        identity.subject,
        identity.email,
        identity.displayName,
        nowIso,
        expiresAt,
        nowIso,
      ],
    );
    if (inserted.rowsAffected !== 1) throw new Auth0ProtocolError();
  });
  return rawToken;
}

export async function handleAuth0Callback(
  request: Request,
  context: Auth0AuthContext,
  executor: TursoExecutor | undefined,
  clock: TursoClock = systemClock,
): Promise<Response> {
  const config = requiredConfig(context);
  const url = new URL(request.url);
  const transactionCookie = getCookie(request, AUTH0_TRANSACTION_COOKIE);
  const transaction = transactionCookie
    ? await unsealTransaction(transactionCookie, config.sessionSecret)
    : undefined;
  const now = context.nowSeconds?.() ?? Math.floor(Date.now() / 1000);
  if (
    !transaction ||
    transaction.expiresAt <= now ||
    url.searchParams.get("state") !== transaction.state
  ) {
    return redirect(rootLocation(request, "invalid_callback"), [
      deleteCookie(AUTH0_TRANSACTION_COOKIE, "/auth"),
    ]);
  }
  if (url.searchParams.get("error") || !url.searchParams.get("code")) {
    return redirect(rootLocation(request, "login_failed"), [
      deleteCookie(AUTH0_TRANSACTION_COOKIE, "/auth"),
    ]);
  }
  if (!executor) {
    return redirect(rootLocation(request, "service_unavailable"), [
      deleteCookie(AUTH0_TRANSACTION_COOKIE, "/auth"),
    ]);
  }

  try {
    const token = await exchangeCode(
      url.searchParams.get("code") as string,
      transaction,
      context,
      config,
    );
    const identity = await verifyIdToken(token, transaction, context, config);
    const sessionToken = await createSession(executor, identity, context, clock);
    return redirect(rootLocation(request), [
      deleteCookie(AUTH0_TRANSACTION_COOKIE, "/auth"),
      setCookie(
        AUTH0_SESSION_COOKIE,
        sessionToken,
        context.absoluteSeconds ?? AUTH0_SESSION_ABSOLUTE_SECONDS,
        "/",
      ),
    ]);
  } catch {
    return redirect(rootLocation(request, "login_failed"), [
      deleteCookie(AUTH0_TRANSACTION_COOKIE, "/auth"),
    ]);
  }
}

export async function resolveAuth0Session(
  request: Request,
  context: Auth0AuthContext,
  executor: TursoExecutor | undefined,
): Promise<Auth0SessionResult> {
  try {
    requiredConfig(context);
  } catch {
    return { status: "unavailable" };
  }
  if (!executor) return { status: "unavailable" };
  const rawToken = getCookie(request, AUTH0_SESSION_COOKIE);
  if (!rawToken || rawToken.length < 32) return { status: "unauthorized" };
  try {
    const sessionHash = await sha256(rawToken);
    const result = await executor.execute(
      `SELECT provider, provider_subject, email_snapshot, display_name,
              created_at, expires_at, last_seen_at, revoked_at
       FROM auth_sessions
       WHERE session_hash = ?
       LIMIT 1`,
      [sessionHash],
    );
    const row = result.rows[0];
    if (!row || row.provider !== "auth0" || row.revoked_at) return { status: "unauthorized" };
    const now = context.nowSeconds?.() ?? Math.floor(Date.now() / 1000);
    const expiresAt = Date.parse(String(row.expires_at));
    const lastSeenAt = Date.parse(String(row.last_seen_at));
    const inactivitySeconds = context.inactivitySeconds ?? AUTH0_SESSION_INACTIVITY_SECONDS;
    if (
      !Number.isFinite(expiresAt) ||
      !Number.isFinite(lastSeenAt) ||
      expiresAt <= now * 1000 ||
      lastSeenAt + inactivitySeconds * 1000 <= now * 1000 ||
      typeof row.provider_subject !== "string" ||
      typeof row.email_snapshot !== "string" ||
      typeof row.display_name !== "string"
    ) {
      return { status: "unauthorized" };
    }
    await executor.execute("UPDATE auth_sessions SET last_seen_at = ? WHERE session_hash = ?", [
      new Date(now * 1000).toISOString(),
      sessionHash,
    ]);
    return {
      status: "authorized",
      identity: {
        subject: row.provider_subject,
        email: row.email_snapshot,
        displayName: row.display_name,
      },
    };
  } catch {
    return { status: "unavailable" };
  }
}

export async function handleAuth0Logout(
  request: Request,
  context: Auth0AuthContext,
  executor: TursoExecutor | undefined,
  clock: TursoClock = systemClock,
): Promise<Response> {
  const rawToken = getCookie(request, AUTH0_SESSION_COOKIE);
  if (rawToken && executor) {
    try {
      await executor.execute(
        "UPDATE auth_sessions SET revoked_at = ? WHERE session_hash = ? AND revoked_at IS NULL",
        [clock.nowIso(), await sha256(rawToken)],
      );
    } catch {
      // Local logout still clears the browser cookie if Turso is unavailable.
    }
  }
  let destination = rootLocation(request);
  try {
    const config = requiredConfig(context);
    const logout = new URL(`https://${config.domain}/v2/logout`);
    logout.searchParams.set("client_id", config.clientId);
    logout.searchParams.set("returnTo", config.postLogoutRedirectUri);
    destination = logout.toString();
  } catch {
    // A local logout is still useful while Auth0 is not configured.
  }
  return redirect(destination, [deleteCookie(AUTH0_SESSION_COOKIE, "/")]);
}

/**
 * Starts Auth0's hosted password-change flow for the currently authenticated
 * owner. The Worker never receives or stores a password; Auth0 sends the
 * one-time reset link to the provider email address.
 */
export async function requestAuth0PasswordChange(
  request: Request,
  context: Auth0AuthContext,
  executor: TursoExecutor | undefined,
): Promise<Auth0PasswordChangeResult> {
  const session = await resolveAuth0Session(request, context, executor);
  if (session.status !== "authorized") return { status: session.status };

  try {
    const config = passwordChangeConfig(context);
    const response = await (context.fetcher ?? fetch)(
      `https://${config.domain}/dbconnections/change_password`,
      {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({
          client_id: config.clientId,
          email: session.identity.email,
          connection: config.databaseConnection,
        }),
      },
    );
    if (!response.ok) return { status: "unavailable" };
    return { status: "sent" };
  } catch {
    return { status: "unavailable" };
  }
}
