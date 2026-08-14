import { describe, expect, it } from "vitest";

import { API_V1_PREFIX, HEALTH_ENDPOINT, isHealthResponse, isSessionResponse } from "./index";

describe("API contract", () => {
  it("mantiene la API versionada", () => {
    expect(API_V1_PREFIX).toBe("/api/v1");
    expect(HEALTH_ENDPOINT).toBe("/api/v1/health");
  });

  it("valida la respuesta minima de salud", () => {
    expect(
      isHealthResponse({
        service: "publiex-admin",
        status: "ok",
        version: "0.0.0",
        request_id: "test-request",
      }),
    ).toBe(true);
    expect(isHealthResponse({ service: "publiex-admin-local", status: "ok" })).toBe(false);
  });

  it("valida la respuesta de sesion autorizada", () => {
    expect(
      isSessionResponse({
        user: {
          id: "user-1",
          display_name: "owner@publiex.test",
          roles: ["owner_admin"],
        },
        request_id: "test-request",
      }),
    ).toBe(true);
    expect(isSessionResponse({ user: { id: "user-1" }, request_id: "test-request" })).toBe(false);
  });
});
