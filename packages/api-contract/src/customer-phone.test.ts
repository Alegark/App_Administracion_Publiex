import { describe, expect, it } from "vitest";

import { isCreateCustomerRequest, isPatchCustomerRequest, normalizeCustomerPhone } from "./index";

describe("customer phone contract", () => {
  it("normalizes accepted local and international phone formats to E.164", () => {
    expect(normalizeCustomerPhone("0414 123 45 67")).toBe("+584141234567");
    expect(normalizeCustomerPhone("584141234567")).toBe("+584141234567");
    expect(normalizeCustomerPhone("+58 (414) 123-45-67")).toBe("+584141234567");
    expect(normalizeCustomerPhone("+57 300 123 4567")).toBe("+573001234567");
  });

  it("rejects unsupported or invalid phone formats", () => {
    expect(normalizeCustomerPhone("4141234567")).toBeUndefined();
    expect(normalizeCustomerPhone("+58ABC")).toBeUndefined();
    expect(normalizeCustomerPhone("+1234567")).toBeUndefined();
    expect(normalizeCustomerPhone("+1234567890123456")).toBeUndefined();
  });

  it("accepts whatsapp availability in customer write requests", () => {
    expect(
      isCreateCustomerRequest({
        type: "persona",
        name: "Ana",
        phone: "0414 123 45 67",
        whatsapp_available: true,
        address: "Av. 4, Maracaibo",
      }),
    ).toBe(true);
    expect(isCreateCustomerRequest({ type: "persona", name: "Ana", phone: "123" })).toBe(false);
    expect(
      isCreateCustomerRequest({
        type: "persona",
        name: "Ana",
        whatsapp_phone: "04141234567",
      }),
    ).toBe(false);
    expect(isPatchCustomerRequest({ whatsapp_available: false })).toBe(true);
    expect(isPatchCustomerRequest({ whatsapp_available: null })).toBe(false);
  });
});
