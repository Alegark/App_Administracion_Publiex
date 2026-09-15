import { afterEach, describe, expect, it, vi } from "vitest";

import worker, {
  runScheduledDocumentFileReconciliation,
  runScheduledQuoteRetention,
} from "./index";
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

const clock = {
  nowIso: () => "2026-09-01T00:00:00.000Z",
  uuid: () => "document-schedule-test-id",
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("scheduled document file reconciliation", () => {
  it("queues media and document reconciliation from the same scheduled event", async () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const pending: Promise<unknown>[] = [];
    const scheduled = worker.scheduled;
    if (!scheduled) throw new Error("scheduled handler is missing");

    scheduled(
      {} as ScheduledController,
      {} as Env,
      {
        waitUntil(promise: Promise<unknown>) {
          pending.push(promise);
        },
      } as ExecutionContext,
    );

    expect(pending).toHaveLength(1);
    const completion = pending[0];
    if (!completion) throw new Error("scheduled promise is missing");
    await expect(completion).resolves.toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
    expect(warning).toHaveBeenCalledTimes(2);
  });

  it("skips cleanly when the staging bindings are unavailable", async () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    await expect(runScheduledDocumentFileReconciliation({})).resolves.toBeUndefined();
    expect(warning).toHaveBeenCalledOnce();
    expect(warning.mock.calls[0]?.[0]).toContain('"document_reconciliation_skipped"');
  });

  it("logs a bounded success summary", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const executor: TursoExecutor = {
      async execute(sql) {
        if (sql.includes("SELECT id AS file_id")) {
          return {
            rows: [
              {
                file_id: "file-1",
                r2_key: "documents/quote/quote-1/file-1.pdf",
              },
            ],
            rowsAffected: 1,
          };
        }
        return { rows: [], rowsAffected: 1 };
      },
      async transaction<T>(callback: (executor: TursoExecutor) => Promise<T>) {
        return callback(executor);
      },
    };

    await expect(
      runScheduledDocumentFileReconciliation(
        { MEDIA_BUCKET_SCOPE: "staging-private" },
        { executor, store, clock },
      ),
    ).resolves.toBeUndefined();
    expect(log).toHaveBeenCalledOnce();
    expect(log.mock.calls[0]?.[0]).toContain('"document_reconciliation"');
    expect(log.mock.calls[0]?.[0]).toContain('"completed":1');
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
      runScheduledDocumentFileReconciliation(
        {},
        {
          executor: unavailable,
          store,
          clock,
        },
      ),
    ).resolves.toBeUndefined();

    expect(error).toHaveBeenCalledOnce();
    expect(error.mock.calls[0]?.[0]).toContain('"document_reconciliation_failed"');
  });

  it("skips quote retention when the staging flag is enabled without a Turso binding", async () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    await expect(
      runScheduledQuoteRetention({ QUOTE_RETENTION_ENABLED: "true" }),
    ).resolves.toBeUndefined();
    expect(warning).toHaveBeenCalledOnce();
    expect(warning.mock.calls[0]?.[0]).toContain('"quote_retention_skipped"');
    expect(warning.mock.calls[0]?.[0]).toContain('"binding_unavailable"');
  });

  it("does not open a database connection when the retention flag is off", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const executor: TursoExecutor = {
      async execute() {
        throw new Error("the disabled job must not query Turso");
      },
    };

    await expect(
      runScheduledQuoteRetention({ QUOTE_RETENTION_ENABLED: "false" }, { executor }),
    ).resolves.toBeUndefined();
    expect(log).toHaveBeenCalledOnce();
    expect(log.mock.calls[0]?.[0]).toContain('"quote_retention_skipped"');
    expect(log.mock.calls[0]?.[0]).toContain('"disabled"');
  });
});
