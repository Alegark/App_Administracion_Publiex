import { afterEach, describe, expect, it, vi } from "vitest";

import { logPaymentVesRemainder } from "./observability";

describe("operational observability", () => {
  afterEach(() => vi.restoreAllMocks());

  it("emits only the allowlisted payment remainder fields", () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    logPaymentVesRemainder({
      requestId: "request-1",
      orderId: "order-1",
      remainderMinorVes: 50,
    });

    expect(warning).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(warning.mock.calls[0]?.[0]))).toEqual({
      event: "payment.ves_remainder",
      request_id: "request-1",
      order_id: "order-1",
      remainder_minor_ves: 50,
    });
  });
});
