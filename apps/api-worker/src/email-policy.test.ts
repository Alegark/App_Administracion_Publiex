import { describe, expect, it } from "vitest";

import {
  EMAIL_MAX_ATTEMPTS,
  EMAIL_RETENTION_DAYS,
  emailDeliveryEventExpiry,
  emailRetryAt,
  isEmailSendableConsent,
} from "./email-policy";

describe("email policy", () => {
  it("only sends to customers with explicit subscribed consent", () => {
    expect(isEmailSendableConsent("subscribed")).toBe(true);
    expect(isEmailSendableConsent("unknown")).toBe(false);
    expect(isEmailSendableConsent("unsubscribed")).toBe(false);
  });

  it("uses bounded retry delays and stops at the maximum attempt count", () => {
    const now = "2026-08-28T12:00:00.000Z";

    expect(EMAIL_MAX_ATTEMPTS).toBe(3);
    expect(emailRetryAt(1, now)).toBe("2026-08-28T12:05:00.000Z");
    expect(emailRetryAt(2, now)).toBe("2026-08-28T12:30:00.000Z");
    expect(emailRetryAt(3, now)).toBeNull();
    expect(emailRetryAt(0, now)).toBeNull();
  });

  it("expires delivery events after the documented retention period", () => {
    const now = "2026-08-28T12:00:00.000Z";

    expect(EMAIL_RETENTION_DAYS).toBe(90);
    expect(emailDeliveryEventExpiry(now)).toBe("2026-11-26T12:00:00.000Z");
  });
});
