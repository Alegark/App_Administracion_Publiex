import { describe, expect, it, vi } from "vitest";

import {
  clearOauthStateCookie,
  createGoogleAuthorizationUrl,
  createGoogleOAuthState,
  decryptGoogleRefreshToken,
  encryptGoogleRefreshToken,
  exchangeGoogleOAuthCode,
  hashGoogleOAuthState,
  oauthStateCookie,
  readOauthStateCookie,
  refreshGoogleAccessToken,
} from "./google-contacts-oauth";
import { GOOGLE_CONTACTS_SCOPE } from "@publiex/api-contract";

const config = {
  clientId: "client-id",
  clientSecret: "client-secret",
  redirectUri: "https://admin.example.test/auth/google-contacts/callback",
};
const key = "01234567890123456789012345678901";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("google contacts oauth", () => {
  it("creates a high-entropy state, binds it to a cookie and hashes it", async () => {
    const state = createGoogleOAuthState();
    expect(state).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const hash = await hashGoogleOAuthState(state);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(readOauthStateCookie(oauthStateCookie(state))).toBe(state);
    expect(clearOauthStateCookie()).toContain("Max-Age=0");
  });

  it("builds an exact readonly offline authorization request", () => {
    const url = new URL(createGoogleAuthorizationUrl(config, createGoogleOAuthState()));
    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(url.searchParams.get("scope")).toBe(GOOGLE_CONTACTS_SCOPE);
    expect(url.searchParams.get("access_type")).toBe("offline");
    expect(url.searchParams.get("prompt")).toBe("consent");
    expect(url.searchParams.get("redirect_uri")).toBe(config.redirectUri);
  });

  it("exchanges a code only when offline readonly scope is granted", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      json({
        access_token: "access",
        refresh_token: "refresh",
        expires_in: 3600,
        scope: GOOGLE_CONTACTS_SCOPE,
      }),
    );
    await expect(exchangeGoogleOAuthCode(config, "code", fetchMock)).resolves.toMatchObject({
      accessToken: "access",
      refreshToken: "refresh",
      grantedScopes: [GOOGLE_CONTACTS_SCOPE],
    });
    expect(String((fetchMock.mock.calls[0]?.[1] as RequestInit).body)).toContain(
      "grant_type=authorization_code",
    );
    await expect(
      exchangeGoogleOAuthCode(
        config,
        "code",
        vi.fn<typeof fetch>().mockResolvedValue(json({ access_token: "a", refresh_token: "r" })),
      ),
    ).rejects.toMatchObject({ code: "reauthorization_required" });
  });

  it("classifies invalid_grant as reauthorization without leaking the provider body", async () => {
    const result = refreshGoogleAccessToken(
      config,
      "refresh-token",
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(json({ error: "invalid_grant", secret: "never" }, 400)),
    );
    await expect(result).rejects.toMatchObject({ kind: "reauthorization_required" });
    await expect(result).rejects.not.toThrow("never");
  });

  it("encrypts and decrypts refresh tokens with AES-GCM and rejects tampering", async () => {
    const encrypted = await encryptGoogleRefreshToken("refresh-token", key, () =>
      new Uint8Array(12).fill(7),
    );
    expect(encrypted.ciphertext).not.toContain("refresh-token");
    await expect(decryptGoogleRefreshToken(encrypted, key)).resolves.toBe("refresh-token");
    await expect(
      decryptGoogleRefreshToken(
        { ...encrypted, ciphertext: `${encrypted.ciphertext.slice(0, -1)}A` },
        key,
      ),
    ).rejects.toThrow("No se pudo descifrar");
  });
});
