import { afterEach, describe, expect, it, vi } from "vitest";

import {
  confirmGoogleContactsProposals,
  getGoogleContactsImportStatus,
  listGoogleContactsProposals,
  triggerGoogleContactsSync,
} from "./google-contacts-api";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const status = {
  status: "ready",
  account_email_masked: "c***@example.test",
  granted_scopes: ["https://www.googleapis.com/auth/contacts.readonly"],
  source_group_resource_name: null,
  last_attempt_at: "2026-09-15T10:00:00.000Z",
  last_success_at: "2026-09-15T09:00:00.000Z",
  next_eligible_at: "2026-09-15T21:00:00.000Z",
  last_error_code: null,
  running_run_id: null,
  pending_proposal_count: 0,
  sync_interval_hours: 12,
} as const;

describe("google contacts customer API", () => {
  afterEach(() => vi.restoreAllMocks());

  it("reads status and pending proposals through same-origin no-store endpoints", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(jsonResponse({ connection: status, request_id: "request-1" }))
      .mockResolvedValueOnce(
        jsonResponse({
          proposals: [],
          total: 0,
          limit: 100,
          offset: 0,
          request_id: "request-2",
        }),
      );

    await expect(getGoogleContactsImportStatus()).resolves.toEqual(status);
    await expect(
      listGoogleContactsProposals({ decision: "pending", limit: 100 }),
    ).resolves.toMatchObject({
      total: 0,
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "/api/v1/customer-contact-import/google/status",
      expect.objectContaining({ headers: { accept: "application/json" } }),
    );
    const [proposalUrl] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(new URL(proposalUrl, "https://admin.publiex.test").search).toBe(
      "?decision=pending&limit=100&offset=0",
    );
  });

  it("sends sync and confirmation writes with idempotency for the batch", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        jsonResponse({
          run: {
            id: "run-1",
            trigger: "manual",
            status: "no_changes",
            cursor_before: null,
            cursor_after: "cursor-1",
            contacts_seen: 0,
            contacts_allowed: 0,
            proposals_created: 0,
            proposals_superseded: 0,
            invalid_count: 0,
            conflict_count: 0,
            started_at: "2026-09-15T09:00:00.000Z",
            completed_at: "2026-09-15T09:00:01.000Z",
            last_error_code: null,
          },
          request_id: "request-3",
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          result: { applied: ["proposal-1"], rejected: [], conflicts: [], superseded: [] },
          request_id: "request-4",
        }),
      );

    await expect(triggerGoogleContactsSync()).resolves.toMatchObject({ id: "run-1" });
    await expect(
      confirmGoogleContactsProposals([{ proposal_id: "proposal-1", decision: "reject" }]),
    ).resolves.toMatchObject({ result: { rejected: [] } });

    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/customer-contact-import/google/sync");
    const [, init] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(new Headers(init.headers).get("Idempotency-Key")).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(init.body).toBe(
      JSON.stringify({ proposals: [{ proposal_id: "proposal-1", decision: "reject" }] }),
    );
  });

  it("does not turn malformed or forbidden responses into success", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({ error: { code: "FORBIDDEN", message: "forbidden" } }, 403),
    );

    await expect(getGoogleContactsImportStatus()).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
    });
  });
});
