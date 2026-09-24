import { describe, expect, it } from "vitest";

import {
  isQuoteRetentionGraceDays,
  isQuoteRetentionMonths,
  isQuoteRetentionSettingsResponse,
  isUpdateQuoteRetentionSettingsRequest,
  validateQuoteRetentionSettingsRequest,
} from "./quote-retention-validators";

describe("quote retention contract", () => {
  it("accepts the documented month options and Never", () => {
    expect([null, 1, 3, 6, 12, 24].every(isQuoteRetentionMonths)).toBe(true);
    expect(isQuoteRetentionMonths(2)).toBe(false);
    expect(isQuoteRetentionMonths("12")).toBe(false);
  });

  it("accepts only the documented grace options", () => {
    expect([7, 15, 30, 60].every(isQuoteRetentionGraceDays)).toBe(true);
    expect(isQuoteRetentionGraceDays(14)).toBe(false);
    expect(isQuoteRetentionGraceDays("30")).toBe(false);
  });

  it("keeps request and response allowlists exact", () => {
    expect(
      isUpdateQuoteRetentionSettingsRequest({ retention_months: 12, grace_days: 30, revision: 1 }),
    ).toBe(true);
    expect(
      isUpdateQuoteRetentionSettingsRequest({
        retention_months: 12,
        grace_days: 30,
        revision: 1,
        extra: true,
      }),
    ).toBe(false);
    expect(
      isQuoteRetentionSettingsResponse({
        retention_months: 12,
        grace_days: 30,
        retention_paused: false,
        pending_purge_count: 0,
        revision: 2,
        updated_at: "2026-09-14T00:00:00.000Z",
        eligible_count: 3,
        next_execution_at: "2026-09-15T00:00:00.000Z",
        next_purge_at: null,
        request_id: "request-1",
      }),
    ).toBe(true);
    expect(
      isQuoteRetentionSettingsResponse({
        retention_months: null,
        grace_days: 30,
        retention_paused: true,
        pending_purge_count: 2,
        revision: 2,
        updated_at: "2026-09-14T00:00:00.000Z",
        eligible_count: 2,
        next_execution_at: "2026-09-15T00:00:00.000Z",
        next_purge_at: "2026-09-20T00:00:00.000Z",
        request_id: "request-2",
      }),
    ).toBe(true);
    expect(
      isQuoteRetentionSettingsResponse({
        retention_months: 12,
        grace_days: 30,
        retention_paused: false,
        pending_purge_count: 0,
        revision: 2,
        updated_at: "2026-09-14T00:00:00.000Z",
        eligible_count: 3,
        next_execution_at: "2026-09-15T00:00:00.000Z",
        next_purge_at: null,
        request_id: "request-1",
        actor: "owner@example.test",
      }),
    ).toBe(false);
  });

  it("returns a client-safe validation message", () => {
    expect(
      validateQuoteRetentionSettingsRequest({ retention_months: 2, grace_days: 30, revision: 1 }),
    ).toMatch(/retención/i);
    expect(
      validateQuoteRetentionSettingsRequest({
        retention_months: null,
        grace_days: 30,
        revision: 1,
      }),
    ).toBe(undefined);
  });
});
