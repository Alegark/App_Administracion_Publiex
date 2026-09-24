import { beforeAll, describe, expect, it } from "vitest";

import { verifyAccessRequest } from "./access-auth";
import type { AccessAuthContext, Jwk } from "./access-auth";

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

function context(overrides: Partial<AccessAuthContext> = {}): AccessAuthContext {
  return {
    accessTeamDomain: TEAM,
    accessAud: AUD,
    jwks: [publicJwk],
    nowSeconds: () => NOW_SECONDS,
    ...overrides,
  };
}

function requestWithToken(token?: string): Request {
  const headers = new Headers();
  if (token) headers.set("cf-access-jwt-assertion", token);

  return new Request("https://publiex.test/api/v1/session", { headers });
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

describe("verifyAccessRequest", () => {
  it("rechaza la solicitud sin header de Access", async () => {
    await expect(verifyAccessRequest(requestWithToken(), context())).resolves.toBeUndefined();
  });

  it("rechaza la solicitud sin configuracion de Access", async () => {
    const token = await signToken();
    await expect(
      verifyAccessRequest(requestWithToken(token), { jwks: [publicJwk] }),
    ).resolves.toBeUndefined();
  });

  it("devuelve la identidad para un token valido", async () => {
    const identity = await verifyAccessRequest(requestWithToken(await signToken()), context());
    expect(identity).toEqual({ subject: "user-1", email: "owner@publiex.test" });
  });

  it("acepta aud como array (token de identidad real)", async () => {
    const token = await signToken({ aud: [AUD] });
    const identity = await verifyAccessRequest(requestWithToken(token), context());
    expect(identity).toEqual({ subject: "user-1", email: "owner@publiex.test" });
  });

  it("rechaza un token expirado", async () => {
    const token = await signToken({ exp: NOW_SECONDS });
    await expect(verifyAccessRequest(requestWithToken(token), context())).resolves.toBeUndefined();
  });

  it("rechaza un token con aud incorrecto", async () => {
    const token = await signToken({ aud: "ffffffffffffffffffffffffffffffff" });
    await expect(verifyAccessRequest(requestWithToken(token), context())).resolves.toBeUndefined();
  });

  it("rechaza un token que no es de tipo app", async () => {
    const token = await signToken({ type: "user" });
    await expect(verifyAccessRequest(requestWithToken(token), context())).resolves.toBeUndefined();
  });

  it("rechaza un token con issuer incorrecto", async () => {
    const token = await signToken({ iss: "https://otro.cloudflareaccess.com" });
    await expect(verifyAccessRequest(requestWithToken(token), context())).resolves.toBeUndefined();
  });

  it("rechaza un token manipulado", async () => {
    const token = await signToken();
    const [header, , signature] = token.split(".");
    const forgedPayload = b64urlEncode(
      JSON.stringify({
        sub: "user-1",
        email: "owner@publiex.test",
        iss: ISSUER,
        aud: AUD,
        type: "app",
        exp: NOW_SECONDS + 300,
        admin: true,
      }),
    );

    await expect(
      verifyAccessRequest(requestWithToken(`${header}.${forgedPayload}.${signature}`), context()),
    ).resolves.toBeUndefined();
  });

  it("rechaza un token con kid desconocido sin caer en jwks[0]", async () => {
    const otherPair = await crypto.subtle.generateKey(
      {
        name: "RSASSA-PKCS1-v1_5",
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: "SHA-256",
      },
      true,
      ["sign", "verify"],
    );
    const otherPublic = await crypto.subtle.exportKey("jwk", otherPair.publicKey);
    const otherJwk: Jwk = { ...otherPublic, kid: "other-key" };

    const header = { alg: "RS256", typ: "JWT", kid: "unknown-kid" };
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
    const signature = new Uint8Array(
      await crypto.subtle.sign("RSASSA-PKCS1-v1_5", privateKey, data),
    );
    const token = `${headerB64}.${payloadB64}.${b64urlEncode(signature)}`;

    await expect(
      verifyAccessRequest(requestWithToken(token), context({ jwks: [publicJwk, otherJwk] })),
    ).resolves.toBeUndefined();
  });
});
