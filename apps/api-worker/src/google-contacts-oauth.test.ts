import { describe, expect, it, vi } from "vitest";

import {
  clearOauthStateCookie,
  createGoogleAuthorizationUrl,
  createGoogleOAuthPkceVerifier,
  createGoogleOAuthState,
  decryptGoogleRefreshToken,
  encryptGoogleRefreshToken,
  exchangeGoogleOAuthCode,
  googleOAuthPkceChallenge,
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
  it("creates a high-entropy state, binds PKCE to a cookie and hashes it", async () => {
    const state = createGoogleOAuthState();
    const verifier = createGoogleOAuthPkceVerifier();
    expect(state).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const hash = await hashGoogleOAuthState(state);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(readOauthStateCookie(oauthStateCookie(state, verifier))).toEqual({
      state,
      codeVerifier: verifier,
    });
    expect(clearOauthStateCookie()).toContain("Max-Age=0");
  });

  it("builds an exact readonly offline authorization request with PKCE S256", async () => {
    const state = createGoogleOAuthState();
    const verifier = createGoogleOAuthPkceVerifier();
    const challenge = await googleOAuthPkceChallenge(verifier);
    const url = new URL(createGoogleAuthorizationUrl(config, state, challenge));
    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(url.searchParams.get("scope")).toBe(GOOGLE_CONTACTS_SCOPE);
    expect(url.searchParams.get("access_type")).toBe("offline");
    expect(url.searchParams.get("prompt")).toBe("consent");
    expect(url.searchParams.get("redirect_uri")).toBe(config.redirectUri);
    expect(url.searchParams.get("code_challenge")).toBe(challenge);
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
  });

  it("exchanges a code only with PKCE verifier when offline readonly scope is granted", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      json({
        access_token: "access",
        refresh_token: "refresh",
        expires_in: 3600,
        scope: GOOGLE_CONTACTS_SCOPE,
      }),
    );
    const verifier = createGoogleOAuthPkceVerifier();
    await expect(
      exchangeGoogleOAuthCode(config, "code", verifier, fetchMock),
    ).resolves.toMatchObject({
      accessToken: "access",
      refreshToken: "refresh",
      grantedScopes: [GOOGLE_CONTACTS_SCOPE],
    });
    const body = String((fetchMock.mock.calls[0]?.[1] as RequestInit).body);
    expect(body).toContain("grant_type=authorization_code");
    expect(body).toContain(`code_verifier=${encodeURIComponent(verifier)}`);
    await expect(
      exchangeGoogleOAuthCode(
        config,
        "code",
        verifier,
        vi.fn<typeof fetch>().mockResolvedValue(json({ access_token: "a", refresh_token: "r" })),
      ),
    ).rejects.toMatchObject({ code: "reauthorization_required" });
  });

  it("rejects token exchange without a valid PKCE verifier", async () => {
    await expect(exchangeGoogleOAuthCode(config, "code", "short", vi.fn())).rejects.toMatchObject({
      code: "authorization",
    });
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
