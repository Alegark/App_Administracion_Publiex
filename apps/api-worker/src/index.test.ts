import { beforeAll, describe, expect, it } from "vitest";

import { createWorkerRequestHandler } from "./index";
import type { Jwk } from "./access-auth";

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
