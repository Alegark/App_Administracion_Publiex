import { afterEach, describe, expect, it, vi } from "vitest";

import { runScheduledEmailDispatch } from "./index";

afterEach(() => vi.restoreAllMocks());

describe("runScheduledEmailDispatch", () => {
  it("permanece apagado por defecto y no construye un proveedor", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    await expect(
      runScheduledEmailDispatch({ EMAIL_DELIVERY_ENABLED: "false" }),
    ).resolves.toBeUndefined();
    expect(log).toHaveBeenCalledWith(
      JSON.stringify({ event: "email_dispatch_skipped", reason: "disabled" }),
    );
  });

  it("no activa red si falta la configuración de Gmail", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    await expect(
      runScheduledEmailDispatch({ EMAIL_DELIVERY_ENABLED: "true" }),
    ).resolves.toBeUndefined();
    expect(log).toHaveBeenCalledWith(
      JSON.stringify({ event: "email_dispatch_skipped", reason: "configuration_unavailable" }),
    );
  });
});
