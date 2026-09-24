export interface AccessIdentity {
  readonly subject: string;
  readonly email: string;
  readonly displayName?: string;
}

export interface Jwk extends JsonWebKey {
  readonly kid?: string;
}

export interface AccessAuthContext {
  readonly accessTeamDomain?: string;
  readonly accessAud?: string;
  readonly jwks?: readonly Jwk[];
  readonly nowSeconds?: () => number;
}

interface JwtHeader {
  readonly alg?: unknown;
  readonly kid?: unknown;
}

interface AccessJwtClaims {
  readonly aud?: unknown;
  readonly exp?: unknown;
  readonly iss?: unknown;
  readonly type?: unknown;
  readonly sub?: unknown;
  readonly email?: unknown;
}

function audMatches(aud: unknown, expected: string): boolean {
  if (typeof aud === "string") return aud === expected;
  if (Array.isArray(aud)) return aud.some((value) => value === expected);

  return false;
}

interface ParsedJwt {
  readonly header: JwtHeader;
  readonly payload: AccessJwtClaims;
  readonly signature: Uint8Array;
  readonly signedData: Uint8Array;
}

const ACCESS_JWT_HEADER = "cf-access-jwt-assertion";
const JWKS_CACHE_TTL_MS = 5 * 60 * 1000;

const jwksCache = new Map<string, { readonly expiresAt: number; readonly keys: Jwk[] }>();

function base64UrlToBytes(value: string): Uint8Array {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes;
}

function decodeJson<T>(segment: string): T | undefined {
  try {
    return JSON.parse(new TextDecoder().decode(base64UrlToBytes(segment))) as T;
  } catch {
    return undefined;
  }
}

function parseJwt(token: string): ParsedJwt | undefined {
  const [rawHeader, rawPayload, rawSignature] = token.split(".");
  if (!rawHeader || !rawPayload || !rawSignature) return undefined;

  const header = decodeJson<JwtHeader>(rawHeader);
  const payload = decodeJson<AccessJwtClaims>(rawPayload);
  if (!header || !payload) return undefined;

  return {
    header,
    payload,
    signature: base64UrlToBytes(rawSignature),
    signedData: new TextEncoder().encode(`${rawHeader}.${rawPayload}`),
  };
}

async function fetchJwks(issuer: string): Promise<Jwk[]> {
  const cached = jwksCache.get(issuer);
  if (cached && cached.expiresAt > Date.now()) return cached.keys;

  const response = await fetch(`${issuer}/cdn-cgi/access/certs`);
  if (!response.ok) {
    throw new Error(`No se pudieron obtener las claves de Access: ${response.status}`);
  }

  const body = (await response.json()) as { readonly keys?: Jwk[] };
  const keys = body.keys ?? [];
  jwksCache.set(issuer, { expiresAt: Date.now() + JWKS_CACHE_TTL_MS, keys });

  return keys;
}

async function verifySignature(jwt: ParsedJwt, jwks: readonly Jwk[]): Promise<boolean> {
  // Fail closed: never fall back to jwks[0] when kid is missing or unknown.
  if (typeof jwt.header.kid !== "string" || jwt.header.kid.length === 0) return false;
  const key = jwks.find((candidate) => candidate.kid === jwt.header.kid);
  if (!key) return false;

  const cryptoKey = await crypto.subtle.importKey(
    "jwk",
    key,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );

  return crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    cryptoKey,
    jwt.signature as unknown as BufferSource,
    jwt.signedData as unknown as BufferSource,
  );
}

export async function verifyAccessRequest(
  request: Request,
  context: AccessAuthContext,
): Promise<AccessIdentity | undefined> {
  const { accessTeamDomain, accessAud } = context;
  if (!accessTeamDomain || !accessAud) return undefined;

  const token = request.headers.get(ACCESS_JWT_HEADER);
  if (!token) return undefined;

  const jwt = parseJwt(token);
  if (!jwt || jwt.header.alg !== "RS256") return undefined;

  const nowSeconds = context.nowSeconds ?? (() => Math.floor(Date.now() / 1000));
  if (typeof jwt.payload.exp !== "number" || jwt.payload.exp <= nowSeconds()) return undefined;
  if (jwt.payload.type !== "app") return undefined;

  const issuer = `https://${accessTeamDomain}.cloudflareaccess.com`;
  if (jwt.payload.iss !== issuer) return undefined;
  if (!audMatches(jwt.payload.aud, accessAud)) return undefined;
  if (typeof jwt.payload.sub !== "string" || typeof jwt.payload.email !== "string") {
    return undefined;
  }

  const jwks =
    context.jwks && context.jwks.length > 0
      ? context.jwks
      : await fetchJwks(issuer).catch(() => undefined);
  if (!jwks || jwks.length === 0) return undefined;

  const valid = await verifySignature(jwt, jwks).catch(() => false);
  if (!valid) return undefined;

  return { subject: jwt.payload.sub, email: jwt.payload.email };
}
