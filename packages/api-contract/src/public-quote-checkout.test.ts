import { describe, expect, it } from "vitest";

import { isPublicQuoteCheckoutRequest, isPublicQuoteCheckoutResult } from "./public-quote-checkout";

const valid = {
  version: 1,
  items: [{ productId: "product-1", variantId: "variant-1", quantity: 2 }],
  needsInvoice: false,
  displayCurrency: "USD",
  expectedTotalMinor: 2300,
} as const;

describe("public quote checkout contract", () => {
  it("accepts only the versioned public fields and bounded quantities", () => {
    expect(isPublicQuoteCheckoutRequest(valid)).toBe(true);
    expect(isPublicQuoteCheckoutRequest({ ...valid, actor: "owner" })).toBe(false);
    expect(
      isPublicQuoteCheckoutRequest({ ...valid, items: [{ ...valid.items[0], quantity: 0 }] }),
    ).toBe(false);
    expect(
      isPublicQuoteCheckoutRequest({ ...valid, items: [{ ...valid.items[0], quantity: 1.5 }] }),
    ).toBe(false);
  });

  it("accepts the allowlisted result without private quote fields", () => {
    expect(
      isPublicQuoteCheckoutResult({
        version: 1,
        reference: "00001",
        currency: "USD",
        totalMinor: 2300,
        subtotalMinor: 2400,
        discountMinor: 100,
        taxMinor: 0,
        needsInvoice: false,
        displayCurrency: "USD",
        vesMinorPerUsd: null,
        lines: [
          {
            productId: "product-1",
            variantId: "variant-1",
            productName: "Producto",
            variantName: "Estándar",
            quantity: 2,
            listedUnitPriceMinor: 1200,
            unitPriceMinor: 1200,
            discountPerUnitMinor: 50,
            subtotalMinor: 2400,
            discountMinor: 100,
            totalMinor: 2300,
          },
        ],
        replayed: false,
        customer_id: "private",
      }),
    ).toBe(false);
  });
});
