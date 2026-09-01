import { afterEach, describe, expect, it, vi } from "vitest";

import { runScheduledMediaReconciliation } from "./index";
import type { MediaObjectStore } from "./media-upload";
import type { TursoExecutor } from "./turso";

const store: MediaObjectStore = {
  async put() {
    throw new Error("not used");
  },
  async delete() {
    return undefined;
  },
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("scheduled media reconciliation", () => {
  it("skips cleanly when the staging bindings are unavailable", async () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    await expect(runScheduledMediaReconciliation({})).resolves.toBeUndefined();
    expect(warning).toHaveBeenCalledOnce();
    expect(warning.mock.calls[0]?.[0]).toContain('"media_reconciliation_skipped"');
  });

  it("contains a Turso transport failure so the next cron run can retry tombstones", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const unavailable: TursoExecutor = {
      async execute() {
        throw new Error("transport unavailable");
      },
      async transaction() {
        throw new Error("transport unavailable");
      },
    };

    await expect(
      runScheduledMediaReconciliation(
        {},
        {
          executor: unavailable,
          store,
          clock: { nowIso: () => "2026-09-01T00:00:00.000Z", uuid: () => "test" },
        },
      ),
    ).resolves.toBeUndefined();

    expect(error).toHaveBeenCalledOnce();
    expect(error.mock.calls[0]?.[0]).toContain('"media_reconciliation_failed"');
  });
});
