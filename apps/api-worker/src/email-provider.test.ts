import { describe, expect, it } from "vitest";

import {
  isEmailConsent,
  isEmailMessage,
  isEmailOutboxRecord,
  isEmailProviderResult,
} from "./email-provider";

const message = {
  outbox_id: "outbox-1",
  campaign_id: "campaign-1",
  recipient_id: "customer-1",
  to: "cliente@example.com",
  recipient_name: "Cliente",
  subject: "Novedades",
  text: "Hola",
} as const;

const timestamp = "2026-08-28T00:00:00.000Z";

describe("email-provider contracts", () => {
  it("accepts a provider message without exposing credentials", () => {
    expect(isEmailMessage(message)).toBe(true);
    expect(isEmailMessage({ ...message, to: "not-an-email" })).toBe(false);
    expect(isEmailMessage({ ...message, secret: "never" })).toBe(false);
  });

  it("distinguishes accepted and temporary/permanent provider results", () => {
    expect(isEmailProviderResult({ outcome: "accepted", provider_message_id: "provider-1" })).toBe(
      true,
    );
    expect(
      isEmailProviderResult({ outcome: "rejected", kind: "temporary", message: "Rate limit" }),
    ).toBe(true);
    expect(
      isEmailProviderResult({ outcome: "rejected", kind: "unknown", message: "invalid" }),
    ).toBe(false);
    expect(
      isEmailProviderResult({ outcome: "rejected", kind: "configuration", message: "invalid" }),
    ).toBe(true);
    expect(isEmailProviderResult({ outcome: "accepted", api_key: "secret" })).toBe(false);
  });

  it("keeps consent explicit, including unknown and unsubscribe", () => {
    expect(
      isEmailConsent({
        customer_id: "customer-1",
        status: "unknown",
        source: null,
        recorded_at: null,
        updated_at: timestamp,
        updated_by: "owner",
      }),
    ).toBe(true);
    expect(
      isEmailConsent({
        customer_id: "customer-1",
        status: "unsubscribed",
        source: "manual",
        recorded_at: timestamp,
        updated_at: timestamp,
        updated_by: "owner",
      }),
    ).toBe(true);
    expect(
      isEmailConsent({
        customer_id: "customer-1",
        status: "subscribed",
        source: "manual",
        recorded_at: "2026-08-28",
        updated_at: timestamp,
        updated_by: "owner",
      }),
    ).toBe(false);
  });

  it("validates outbox status and retry metadata without fixing policy values", () => {
    expect(
      isEmailOutboxRecord({
        id: "outbox-1",
        campaign_id: "campaign-1",
        recipient_id: "customer-1",
        provider_id: null,
        status: "queued",
        attempt_count: 0,
        next_attempt_at: null,
        last_error: null,
        provider_message_id: null,
        created_at: timestamp,
        updated_at: timestamp,
      }),
    ).toBe(true);
    expect(
      isEmailOutboxRecord({
        id: "outbox-1",
        campaign_id: "campaign-1",
        recipient_id: "customer-1",
        provider_id: null,
        status: "sent",
        attempt_count: -1,
        next_attempt_at: null,
        last_error: null,
        provider_message_id: "provider-1",
        created_at: timestamp,
        updated_at: timestamp,
      }),
    ).toBe(false);
    expect(
      isEmailOutboxRecord({
        id: "outbox-1",
        campaign_id: "campaign-1",
        recipient_id: "customer-1",
        provider_id: null,
        status: "unknown",
        attempt_count: 1,
        next_attempt_at: null,
        last_error: "No se pudo confirmar el resultado.",
        provider_message_id: null,
        created_at: timestamp,
        updated_at: timestamp,
      }),
    ).toBe(true);
  });
});
