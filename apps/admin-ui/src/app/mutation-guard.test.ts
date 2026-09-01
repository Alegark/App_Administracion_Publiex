// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  assertMutationAvailable,
  fetchMutation,
  isBrowserOffline,
  OfflineMutationError,
  OFFLINE_MUTATION_MESSAGE,
} from "./mutation-guard";

describe("mutation guard", () => {
  beforeEach(() => {
    Object.defineProperty(window.navigator, "onLine", {
      configurable: true,
      value: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("bloquea una mutación antes de llamar a fetch cuando no hay conexión", async () => {
    Object.defineProperty(window.navigator, "onLine", { configurable: true, value: false });
    const fetchMock = vi.spyOn(globalThis, "fetch");

    expect(isBrowserOffline()).toBe(true);
    expect(() => assertMutationAvailable()).toThrow(OfflineMutationError);
    await expect(fetchMutation("/api/v1/example", { method: "POST" })).rejects.toMatchObject({
      code: "OFFLINE",
      status: 0,
      message: OFFLINE_MUTATION_MESSAGE,
      retryable: true,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("deja pasar la mutación conectada y conserva errores que no son offline", async () => {
    const response = new Response(null, { status: 204 });
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(response);

    await expect(fetchMutation("/api/v1/example", { method: "POST" })).resolves.toBe(response);
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/example", { method: "POST" });

    const networkError = new TypeError("fallo de red");
    fetchMock.mockRejectedValueOnce(networkError);
    await expect(fetchMutation("/api/v1/example", { method: "POST" })).rejects.toBe(networkError);
  });

  it("convierte una caída durante la solicitud en error accionable si el navegador pasa a offline", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
      Object.defineProperty(window.navigator, "onLine", { configurable: true, value: false });
      throw new TypeError("fallo de red");
    });

    await expect(fetchMutation("/api/v1/example", { method: "POST" })).rejects.toMatchObject({
      code: "OFFLINE",
      message: OFFLINE_MUTATION_MESSAGE,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
