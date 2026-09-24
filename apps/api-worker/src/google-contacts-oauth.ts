import { GOOGLE_CONTACTS_SCOPE, type GoogleContactsErrorCode } from "@publiex/api-contract";

export const GOOGLE_OAUTH_AUTHORIZE_ENDPOINT =
  "https://accounts.google.com/o/oauth2/v2/auth" as const;
export const GOOGLE_OAUTH_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token" as const;
export const GOOGLE_OAUTH_REVOKE_ENDPOINT = "https://oauth2.googleapis.com/revoke" as const;

const AES_GCM_ALGORITHM = "AES-GCM" as const;
const TOKEN_KEY_VERSION = 1;
const TOKEN_IV_BYTES = 12;
const STATE_BYTES = 32;
const PKCE_VERIFIER_BYTES = 32;
const MAX_OAUTH_RESPONSE_BYTES = 32_768;
const MAX_REFRESH_TOKEN_LENGTH = 4_096;
const STATE_COOKIE = "publiex_google_contacts_oauth" as const;
const OAUTH_STATE_PATTERN = /^[A-Za-z0-9_-]{32,200}$/;
const OAUTH_VERIFIER_PATTERN = /^[A-Za-z0-9_-]{43,128}$/;
const OAUTH_COOKIE_PATTERN = /^([A-Za-z0-9_-]{32,200})\.([A-Za-z0-9_-]{43,128})$/;

export type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export interface GoogleContactsOAuthConfig {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly redirectUri: string;
}

export interface GoogleOAuthTokenSet {
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly expiresInSeconds: number | null;
  readonly grantedScopes: readonly string[];
}

export interface GoogleAccessTokenResult {
  readonly accessToken: string;
  readonly expiresInSeconds: number | null;
  readonly grantedScopes: readonly string[];
}

export type GoogleOAuthFailureKind =
  "configuration" | "reauthorization_required" | "temporary" | "permanent";

export class GoogleContactsOAuthError extends Error {
  readonly kind: GoogleOAuthFailureKind;
  readonly code: GoogleContactsErrorCode;

  constructor(kind: GoogleOAuthFailureKind, code: GoogleContactsErrorCode, message: string) {
    super(message);
    this.name = "GoogleContactsOAuthError";
    this.kind = kind;
    this.code = code;
  }
}

function randomBytes(size: number): Uint8Array {
  const bytes = new Uint8Array(size);
  crypto.getRandomValues(bytes);
  return bytes;
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlDecode(value: string): Uint8Array | undefined {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return undefined;
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  try {
    const binary = atob(padded);
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
  } catch {
    return undefined;
  }
}

function textBytes(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

function bufferSource(value: Uint8Array): BufferSource {
  const copy = new Uint8Array(value.byteLength);
  copy.set(value);
  return copy.buffer;
}

function assertConfiguration(config: GoogleContactsOAuthConfig): void {
  if (
    !config.clientId.trim() ||
    !config.clientSecret.trim() ||
    !isExactHttpsRedirectUri(config.redirectUri)
  ) {
    throw new GoogleContactsOAuthError(
      "configuration",
      "configuration",
      "La configuración OAuth de contactos requiere atención.",
    );
  }
}

export function isExactHttpsRedirectUri(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.hash;
  } catch {
    return false;
  }
}

export function createGoogleOAuthState(): string {
  return base64UrlEncode(randomBytes(STATE_BYTES));
}

/** High-entropy PKCE code_verifier kept only in the HttpOnly state cookie. */
export function createGoogleOAuthPkceVerifier(): string {
  return base64UrlEncode(randomBytes(PKCE_VERIFIER_BYTES));
}

export async function googleOAuthPkceChallenge(verifier: string): Promise<string> {
  if (!OAUTH_VERIFIER_PATTERN.test(verifier)) throw new Error("OAuth PKCE verifier inválido.");
  const digest = await crypto.subtle.digest("SHA-256", bufferSource(textBytes(verifier)));
  return base64UrlEncode(new Uint8Array(digest));
}

export async function hashGoogleOAuthState(state: string): Promise<string> {
  if (!OAUTH_STATE_PATTERN.test(state)) throw new Error("OAuth state inválido.");
  const digest = await crypto.subtle.digest("SHA-256", bufferSource(textBytes(state)));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

/** Hashes an external identity before storing it as a connection locator. */
export async function hashGoogleContactsSubject(subject: string): Promise<string> {
  if (!subject.trim() || subject.length > 300) throw new Error("El sujeto OAuth no es válido.");
  const digest = await crypto.subtle.digest("SHA-256", bufferSource(textBytes(subject.trim())));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export function createGoogleAuthorizationUrl(
  config: GoogleContactsOAuthConfig,
  state: string,
  codeChallenge: string,
): string {
  assertConfiguration(config);
  if (!OAUTH_STATE_PATTERN.test(state)) {
    throw new GoogleContactsOAuthError(
      "configuration",
      "configuration",
      "El estado OAuth no es válido.",
    );
  }
  if (!/^[A-Za-z0-9_-]{43,128}$/.test(codeChallenge)) {
    throw new GoogleContactsOAuthError(
      "configuration",
      "configuration",
      "El desafío PKCE no es válido.",
    );
  }
  const url = new URL(GOOGLE_OAUTH_AUTHORIZE_ENDPOINT);
  url.search = new URLSearchParams({
    client_id: config.clientId.trim(),
    redirect_uri: config.redirectUri,
    response_type: "code",
    scope: GOOGLE_CONTACTS_SCOPE,
    access_type: "offline",
    prompt: "consent",
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  }).toString();
  return url.toString();
}

export interface GoogleOAuthStateCookie {
  readonly state: string;
  readonly codeVerifier: string;
}

export function oauthStateCookie(state: string, codeVerifier: string, maxAgeSeconds = 600): string {
  if (!OAUTH_STATE_PATTERN.test(state) || !OAUTH_VERIFIER_PATTERN.test(codeVerifier)) {
    throw new Error("OAuth state inválido.");
  }
  const maxAge = Number.isSafeInteger(maxAgeSeconds) && maxAgeSeconds > 0 ? maxAgeSeconds : 600;
  return `${STATE_COOKIE}=${state}.${codeVerifier}; Max-Age=${maxAge}; Path=/auth/google-contacts; HttpOnly; SameSite=Lax; Secure`;
}

export function clearOauthStateCookie(): string {
  return `${STATE_COOKIE}=; Max-Age=0; Path=/auth/google-contacts; HttpOnly; SameSite=Lax; Secure`;
}

export function readOauthStateCookie(
  cookieHeader: string | null,
): GoogleOAuthStateCookie | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === STATE_COOKIE) {
      const value = rest.join("=");
      const match = OAUTH_COOKIE_PATTERN.exec(value);
      if (!match) return undefined;
      return { state: match[1]!, codeVerifier: match[2]! };
    }
  }
  return undefined;
}

async function readJsonBounded(response: Response): Promise<Record<string, unknown>> {
  const contentLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_OAUTH_RESPONSE_BYTES) return {};
  let text: string;
  try {
    text = await response.text();
  } catch {
    return {};
  }
  if (new TextEncoder().encode(text).byteLength > MAX_OAUTH_RESPONSE_BYTES) return {};
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function parseScopes(value: unknown): string[] {
  if (typeof value !== "string") return [];
  return [
    ...new Set(
      value
        .split(/\s+/u)
        .map((scope) => scope.trim())
        .filter(Boolean),
    ),
  ].slice(0, 8);
}

function parseExpiresIn(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= 86_400
    ? value
    : null;
}

function classifyTokenFailure(
  status: number,
  body: Record<string, unknown>,
): GoogleContactsOAuthError {
  const error = typeof body.error === "string" ? body.error : "";
  if (error === "invalid_grant" || status === 401 || status === 403) {
    return new GoogleContactsOAuthError(
      "reauthorization_required",
      "reauthorization_required",
      "La autorización de Google requiere reautorización.",
    );
  }
  if (status === 408 || status === 429 || status >= 500) {
    return new GoogleContactsOAuthError(
      "temporary",
      "temporary",
      "Google no respondió temporalmente.",
    );
  }
  return new GoogleContactsOAuthError(
    "permanent",
    "authorization",
    "Google rechazó la autorización.",
  );
}

function fetcherOrGlobal(fetchImpl?: FetchLike): FetchLike {
  return fetchImpl ?? globalThis.fetch.bind(globalThis);
}

export async function exchangeGoogleOAuthCode(
  config: GoogleContactsOAuthConfig,
  code: string,
  codeVerifier: string,
  fetchImpl?: FetchLike,
): Promise<GoogleOAuthTokenSet> {
  assertConfiguration(config);
  if (!code.trim() || code.length > 4_000) {
    throw new GoogleContactsOAuthError(
      "permanent",
      "authorization",
      "El código OAuth no es válido.",
    );
  }
  if (!OAUTH_VERIFIER_PATTERN.test(codeVerifier)) {
    throw new GoogleContactsOAuthError(
      "permanent",
      "authorization",
      "El verificador PKCE no es válido.",
    );
  }
  let response: Response;
  try {
    response = await fetcherOrGlobal(fetchImpl)(GOOGLE_OAUTH_TOKEN_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: config.clientId.trim(),
        client_secret: config.clientSecret.trim(),
        redirect_uri: config.redirectUri,
        grant_type: "authorization_code",
        code_verifier: codeVerifier,
      }),
    });
  } catch {
    throw new GoogleContactsOAuthError(
      "temporary",
      "temporary",
      "Google no respondió temporalmente.",
    );
  }
  const body = await readJsonBounded(response);
  if (!response.ok) throw classifyTokenFailure(response.status, body);
  const accessToken = typeof body.access_token === "string" ? body.access_token.trim() : "";
  const refreshToken = typeof body.refresh_token === "string" ? body.refresh_token.trim() : "";
  const scopes = parseScopes(body.scope);
  if (!accessToken || !refreshToken || refreshToken.length > MAX_REFRESH_TOKEN_LENGTH) {
    throw new GoogleContactsOAuthError(
      "reauthorization_required",
      "reauthorization_required",
      "Google no concedió una autorización offline válida.",
    );
  }
  if (!scopes.includes(GOOGLE_CONTACTS_SCOPE)) {
    throw new GoogleContactsOAuthError(
      "reauthorization_required",
      "reauthorization_required",
      "La autorización no incluye contactos de solo lectura.",
    );
  }
  return {
    accessToken,
    refreshToken,
    expiresInSeconds: parseExpiresIn(body.expires_in),
    grantedScopes: scopes,
  };
}

export async function refreshGoogleAccessToken(
  config: GoogleContactsOAuthConfig,
  refreshToken: string,
  fetchImpl?: FetchLike,
): Promise<GoogleAccessTokenResult> {
  assertConfiguration(config);
  if (!refreshToken.trim() || refreshToken.length > MAX_REFRESH_TOKEN_LENGTH) {
    throw new GoogleContactsOAuthError(
      "configuration",
      "configuration",
      "El token guardado no es válido.",
    );
  }
  let response: Response;
  try {
    response = await fetcherOrGlobal(fetchImpl)(GOOGLE_OAUTH_TOKEN_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: config.clientId.trim(),
        client_secret: config.clientSecret.trim(),
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
    });
  } catch {
    throw new GoogleContactsOAuthError(
      "temporary",
      "temporary",
      "Google no respondió temporalmente.",
    );
  }
  const body = await readJsonBounded(response);
  if (!response.ok) throw classifyTokenFailure(response.status, body);
  const accessToken = typeof body.access_token === "string" ? body.access_token.trim() : "";
  if (!accessToken) {
    throw new GoogleContactsOAuthError(
      "reauthorization_required",
      "reauthorization_required",
      "Google no renovó la sesión.",
    );
  }
  const scopes = parseScopes(body.scope);
  if (scopes.length > 0 && !scopes.includes(GOOGLE_CONTACTS_SCOPE)) {
    throw new GoogleContactsOAuthError(
      "reauthorization_required",
      "reauthorization_required",
      "La autorización de contactos cambió.",
    );
  }
  return {
    accessToken,
    expiresInSeconds: parseExpiresIn(body.expires_in),
    grantedScopes: scopes,
  };
}

export async function revokeGoogleToken(
  token: string,
  fetchImpl?: FetchLike,
): Promise<"revoked" | "unavailable"> {
  if (!token.trim() || token.length > MAX_REFRESH_TOKEN_LENGTH) return "unavailable";
  let response: Response;
  try {
    response = await fetcherOrGlobal(fetchImpl)(GOOGLE_OAUTH_REVOKE_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token }),
    });
  } catch {
    return "unavailable";
  }
  return response.ok || response.status === 400 || response.status === 401
    ? "revoked"
    : "unavailable";
}

function encryptionKeyBytes(material: string): Uint8Array {
  const trimmed = material.trim();
  const decoded = base64UrlDecode(trimmed);
  if (decoded?.byteLength === 32) return decoded;
  const raw = textBytes(material);
  if (raw.byteLength === 32) return raw;
  throw new Error("La clave de cifrado de contactos debe tener 32 bytes.");
}

async function importEncryptionKey(material: string, usages: KeyUsage[]): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    bufferSource(encryptionKeyBytes(material)),
    { name: AES_GCM_ALGORITHM },
    false,
    usages,
  );
}

export interface EncryptedGoogleRefreshToken {
  readonly ciphertext: string;
  readonly iv: string;
  readonly keyVersion: number;
}

export async function encryptGoogleRefreshToken(
  refreshToken: string,
  keyMaterial: string,
  randomIv: () => Uint8Array = () => randomBytes(TOKEN_IV_BYTES),
): Promise<EncryptedGoogleRefreshToken> {
  if (!refreshToken.trim() || refreshToken.length > MAX_REFRESH_TOKEN_LENGTH) {
    throw new Error("El refresh token no es válido.");
  }
  const iv = randomIv();
  if (iv.byteLength !== TOKEN_IV_BYTES) throw new Error("El IV AES-GCM no es válido.");
  const key = await importEncryptionKey(keyMaterial, ["encrypt"]);
  const ciphertext = await crypto.subtle.encrypt(
    {
      name: AES_GCM_ALGORITHM,
      iv: bufferSource(iv),
      additionalData: bufferSource(textBytes(`publiex-google-contacts-v${TOKEN_KEY_VERSION}`)),
    },
    key,
    bufferSource(textBytes(refreshToken)),
  );
  return {
    ciphertext: base64UrlEncode(new Uint8Array(ciphertext)),
    iv: base64UrlEncode(iv),
    keyVersion: TOKEN_KEY_VERSION,
  };
}

export async function decryptGoogleRefreshToken(
  encrypted: EncryptedGoogleRefreshToken,
  keyMaterial: string,
): Promise<string> {
  if (encrypted.keyVersion !== TOKEN_KEY_VERSION) throw new Error("Versión de clave no soportada.");
  const iv = base64UrlDecode(encrypted.iv);
  const ciphertext = base64UrlDecode(encrypted.ciphertext);
  if (!iv || iv.byteLength !== TOKEN_IV_BYTES || !ciphertext || ciphertext.byteLength < 16) {
    throw new Error("Material cifrado no válido.");
  }
  const key = await importEncryptionKey(keyMaterial, ["decrypt"]);
  try {
    const plaintext = await crypto.subtle.decrypt(
      {
        name: AES_GCM_ALGORITHM,
        iv: bufferSource(iv),
        additionalData: bufferSource(textBytes(`publiex-google-contacts-v${TOKEN_KEY_VERSION}`)),
      },
      key,
      bufferSource(ciphertext),
    );
    const token = new TextDecoder().decode(plaintext);
    if (!token || token.length > MAX_REFRESH_TOKEN_LENGTH) throw new Error("Token inválido.");
    return token;
  } catch {
    throw new Error("No se pudo descifrar el refresh token.");
  }
}

export const GOOGLE_CONTACTS_OAUTH_STATE_COOKIE = STATE_COOKIE;
