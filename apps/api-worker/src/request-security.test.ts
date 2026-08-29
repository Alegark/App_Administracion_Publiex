import { describe, expect, it } from "vitest";

import { isMutationOriginAllowed } from "./request-security";

describe("request security", () => {
  it("allows GET regardless of Origin because it is not a mutation", () => {
    const request = new Request("https://publiex.test/api/v1/catalog/products", {
      headers: { Origin: "https://evil.example" },
    });

    expect(isMutationOriginAllowed(request, "https://publiex.test")).toBe(true);
  });

  it("allows server-to-server mutations without an Origin header", () => {
    const request = new Request("https://publiex.test/api/v1/control", { method: "POST" });

    expect(isMutationOriginAllowed(request, "https://publiex.test")).toBe(true);
  });

  it("allows the configured same origin and normalizes a trailing slash", () => {
    const request = new Request("https://publiex.test/api/v1/control", {
      method: "POST",
      headers: { Origin: "https://publiex.test" },
    });

    expect(isMutationOriginAllowed(request, "https://publiex.test/")).toBe(true);
  });

  it("rejects a cross-origin mutation", () => {
    const request = new Request("https://publiex.test/api/v1/control", {
      method: "PATCH",
      headers: { Origin: "https://evil.example" },
    });

    expect(isMutationOriginAllowed(request, "https://publiex.test")).toBe(false);
  });

  it("rejects null, malformed and credentialed origins", () => {
    for (const origin of ["null", "not-an-origin", "https://user:pass@publiex.test"]) {
      const request = new Request("https://publiex.test/api/v1/control", {
        method: "DELETE",
        headers: { Origin: origin },
      });

      expect(isMutationOriginAllowed(request, "https://publiex.test")).toBe(false);
    }
  });

  it("fails closed for an invalid configured origin when Origin is present", () => {
    const request = new Request("https://publiex.test/api/v1/control", {
      method: "PUT",
      headers: { Origin: "https://publiex.test" },
    });

    expect(isMutationOriginAllowed(request, "not-an-origin")).toBe(false);
  });
});
