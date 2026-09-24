import { describe, expect, it } from "vitest";

import { googleContactsErrorCode, readGoogleContactsJson } from "./google-contacts-response";

describe("google-contacts-response helpers", () => {
  it("lee JSON válido y tolera cuerpos inválidos", async () => {
    await expect(
      readGoogleContactsJson(new Response(JSON.stringify({ ok: true }), { status: 200 })),
    ).resolves.toEqual({ ok: true });
    await expect(readGoogleContactsJson(new Response("no-json", { status: 500 }))).resolves.toBe(
      undefined,
    );
  });

  it("extrae el código de error allowlisted", () => {
    expect(googleContactsErrorCode({ error: { code: "FORBIDDEN" } })).toBe("FORBIDDEN");
    expect(googleContactsErrorCode({ error: "broken" })).toBeUndefined();
    expect(googleContactsErrorCode(undefined)).toBeUndefined();
  });
});
