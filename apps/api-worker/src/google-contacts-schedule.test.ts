import { afterEach, describe, expect, it, vi } from "vitest";

import type { GoogleContactsSyncRunSummary } from "@publiex/api-contract";

import { runScheduledGoogleContactsSync } from "./index";

function runSummary(
  overrides: Partial<GoogleContactsSyncRunSummary> = {},
): GoogleContactsSyncRunSummary {
  return {
    id: "run-1",
    trigger: "scheduled",
    status: "no_changes",
    cursor_before: "cursor-old",
    cursor_after: "cursor-new",
    contacts_seen: 2,
    contacts_allowed: 1,
    proposals_created: 0,
    proposals_superseded: 0,
    invalid_count: 1,
    conflict_count: 0,
    started_at: "2026-09-15T12:00:00.000Z",
    completed_at: "2026-09-15T12:00:01.000Z",
    last_error_code: null,
    ...overrides,
  };
}

function logPayload(spy: ReturnType<typeof vi.spyOn>): Record<string, unknown> {
  return JSON.parse(String(spy.mock.calls[0]?.[0])) as Record<string, unknown>;
}

afterEach(() => vi.restoreAllMocks());

describe("runScheduledGoogleContactsSync", () => {
  it("respects the flag before touching the coordinator", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const run = vi.fn();

    await runScheduledGoogleContactsSync(
      { GOOGLE_CONTACTS_SYNC_ENABLED: "false" },
      { coordinator: { run } },
    );

    expect(run).not.toHaveBeenCalled();
    expect(logPayload(log)).toEqual({
      event: "google_contacts_sync",
      trigger: "scheduled",
      status: "disabled",
    });
  });

  it("skips without a Turso binding and does not construct a provider", async () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    await runScheduledGoogleContactsSync({ GOOGLE_CONTACTS_SYNC_ENABLED: "true" });

    expect(logPayload(warning)).toEqual({
      event: "google_contacts_sync",
      trigger: "scheduled",
      status: "skipped",
      error_kind: "binding_unavailable",
    });
  });

  it.each(["not_connected", "not_eligible"] as const)(
    "records a clean scheduled %s outcome",
    async (kind) => {
      const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
      const run = vi.fn().mockResolvedValue({ kind });

      await runScheduledGoogleContactsSync(
        { GOOGLE_CONTACTS_SYNC_ENABLED: "true" },
        { coordinator: { run } },
      );

      expect(run).toHaveBeenCalledWith("scheduled", "system:cron", expect.stringMatching(/^cron:/));
      expect(logPayload(log)).toMatchObject({
        event: "google_contacts_sync",
        trigger: "scheduled",
        status: kind,
        request_id: expect.stringMatching(/^cron:/),
      });
    },
  );

  it("logs a bounded success with the run counts and no PII fields", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const run = vi.fn().mockResolvedValue({ kind: "completed", run: runSummary() });

    await runScheduledGoogleContactsSync(
      { GOOGLE_CONTACTS_SYNC_ENABLED: "true" },
      { coordinator: { run } },
    );

    const payload = logPayload(log);
    expect(payload).toMatchObject({
      event: "google_contacts_sync",
      trigger: "scheduled",
      status: "completed",
      run_id: "run-1",
      contacts_seen: 2,
      contacts_allowed: 1,
      proposals_created: 0,
      invalid_count: 1,
      conflict_count: 0,
    });
    expect(Object.keys(payload).sort()).toEqual(
      [
        "conflict_count",
        "contacts_allowed",
        "contacts_seen",
        "duration_ms",
        "event",
        "invalid_count",
        "proposals_created",
        "request_id",
        "run_id",
        "status",
        "trigger",
      ].sort(),
    );
    expect(JSON.stringify(payload)).not.toContain("cursor-new");
  });

  it("contains coordinator failures and never logs the provider error text", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const run = vi.fn().mockRejectedValue(new Error("refresh-token Ada Lovelace +584141234567"));

    await expect(
      runScheduledGoogleContactsSync(
        { GOOGLE_CONTACTS_SYNC_ENABLED: "true" },
        { coordinator: { run } },
      ),
    ).resolves.toBeUndefined();

    const serialized = String(error.mock.calls[0]?.[0]);
    expect(serialized).toContain('"status":"failed"');
    expect(serialized).toContain('"error_kind":"unknown"');
    expect(serialized).not.toContain("refresh-token");
    expect(serialized).not.toContain("Ada Lovelace");
    expect(serialized).not.toContain("584141234567");
  });

  it("logs coordinator error outcomes as allowlisted error kinds", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const run = vi.fn().mockResolvedValue({
      kind: "failed",
      errorCode: "temporary",
      run: runSummary({ status: "failed", last_error_code: "temporary" }),
    });

    await runScheduledGoogleContactsSync(
      { GOOGLE_CONTACTS_SYNC_ENABLED: "true" },
      { coordinator: { run } },
    );

    expect(logPayload(error)).toMatchObject({
      event: "google_contacts_sync",
      trigger: "scheduled",
      status: "failed",
      error_kind: "temporary",
      run_id: "run-1",
    });
  });
});
