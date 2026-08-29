// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createCustomer } from "../features/customers/customers-api";
import { createMarketingCampaign } from "../features/marketing/marketing-api";
import { createOrder } from "../features/orders/orders-api";
import { createPayment } from "../features/payments/payments-api";
import { createCategory } from "../features/products/categories-api";
import { reorderProductMedia } from "../features/products/product-media-api";
import { createProduct } from "../features/products/products-api";
import { createQuote } from "../features/quotes/quotes-api";
import { putCompanyProfile, putSetting, SETTINGS_KEYS } from "../features/settings/settings-api";
import { putWebsitePublication } from "../features/web/web-api";
import { OfflineMutationError } from "./mutation-guard";

describe("integración del bloqueo offline de mutaciones", () => {
  beforeEach(() => {
    Object.defineProperty(window.navigator, "onLine", {
      configurable: true,
      value: false,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ["clientes", () => createCustomer({} as never)],
    ["marketing", () => createMarketingCampaign({} as never)],
    ["pedidos", () => createOrder({} as never)],
    ["pagos", () => createPayment({} as never)],
    ["categorías", () => createCategory({} as never)],
    ["imágenes", () => reorderProductMedia("product-1", [])],
    ["productos", () => createProduct({} as never)],
    ["cotizaciones", () => createQuote({} as never)],
    ["configuración", () => putSetting(SETTINGS_KEYS.companyName, "Publiex")],
    ["empresa", () => putCompanyProfile({} as never)],
    ["página web", () => putWebsitePublication({ automatic_publish: false, revision: 1 })],
  ] as const)("rechaza %s sin invocar la red", async (_name, action) => {
    const fetchMock = vi.spyOn(globalThis, "fetch");

    await expect(action()).rejects.toBeInstanceOf(OfflineMutationError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
