import { describe, expect, it } from "vitest";

import {
  isCatalogAnalyticsEventResponse,
  isCreateCatalogAnalyticsEventRequest,
  isWebsiteAnalyticsResponse,
  parseWebsiteAnalyticsQuery,
} from "./analytics-validators";

describe("analytics event contract", () => {
  it("acepta los eventos comerciales confirmados", () => {
    expect(
      isCreateCatalogAnalyticsEventRequest({
        event_id: "event-1",
        event_type: "add_to_cart",
        product_slug: "hablador",
        source: "catalog",
        variant_name: null,
        quantity: 2,
        amount_usd_minor: 3000,
      }),
    ).toBe(true);
    expect(
      isCreateCatalogAnalyticsEventRequest({
        event_id: "event-2",
        event_type: "whatsapp_checkout",
        source: "catalog",
        item_count: 3,
        amount_usd_minor: 4500,
      }),
    ).toBe(true);
    expect(
      isCreateCatalogAnalyticsEventRequest({
        event_id: "event-3",
        event_type: "product_view",
        product_slug: "hablador",
        source: "product_detail",
        amount_usd_minor: 0,
      }),
    ).toBe(true);
  });

  it("rechaza PII accidental, claves extras y cantidades inválidas", () => {
    expect(
      isCreateCatalogAnalyticsEventRequest({
        event_id: "event-1",
        event_type: "add_to_cart",
        product_slug: "hablador",
        quantity: 0,
        amount_usd_minor: 100,
      }),
    ).toBe(false);
    expect(
      isCreateCatalogAnalyticsEventRequest({
        event_id: "event-1",
        event_type: "whatsapp_checkout",
        item_count: 1,
        amount_usd_minor: 100,
        email: "cliente@example.com",
      }),
    ).toBe(false);
    expect(
      isCreateCatalogAnalyticsEventRequest({
        event_id: "event-3",
        event_type: "product_view",
        product_slug: "hablador",
        amount_usd_minor: -1,
      }),
    ).toBe(false);
  });

  it("mantiene una respuesta mínima y permite rangos de 7/31 días", () => {
    expect(isCatalogAnalyticsEventResponse({ accepted: true, request_id: "r1" })).toBe(true);
    expect(parseWebsiteAnalyticsQuery(new URLSearchParams())).toEqual({ days: 7 });
    expect(parseWebsiteAnalyticsQuery(new URLSearchParams("days=31"))).toEqual({ days: 31 });
    expect(parseWebsiteAnalyticsQuery(new URLSearchParams("days=32"))).toBeUndefined();
  });
});

describe("analytics response contract", () => {
  it("valida la forma completa sin inventar tráfico", () => {
    expect(
      isWebsiteAnalyticsResponse({
        range: { from: "2026-09-01", to: "2026-09-07", days: 7 },
        traffic: { visitors: null, pageviews: null, daily: [], status: "not_configured" },
        commerce: {
          add_to_cart_events: 1,
          units_added: 2,
          whatsapp_intents: 1,
          potential_value_usd_minor: 3000,
          daily: [
            {
              date: "2026-09-01",
              add_to_cart: 1,
              whatsapp_checkout: 0,
              amount_usd_minor: 3000,
            },
          ],
          top_products: [
            { product_slug: "hablador", product_name: "Hablador", add_to_cart: 1, units_added: 2 },
          ],
          sources: [{ source: "catalog", add_to_cart: 1, whatsapp_checkout: 1 }],
        },
        warnings: ["Cloudflare Web Analytics no configurado."],
        request_id: "r2",
      }),
    ).toBe(true);
  });

  it("acepta la serie técnica allowlisted cuando Cloudflare responde", () => {
    expect(
      isWebsiteAnalyticsResponse({
        range: { from: "2026-09-01", to: "2026-09-03", days: 3 },
        traffic: {
          visitors: 6,
          pageviews: 12,
          daily: [
            { date: "2026-09-01", visitors: 2, pageviews: 3 },
            { date: "2026-09-02", visitors: 0, pageviews: 0 },
            { date: "2026-09-03", visitors: 4, pageviews: 9 },
          ],
          status: "ok",
        },
        commerce: {
          add_to_cart_events: 0,
          units_added: 0,
          whatsapp_intents: 0,
          potential_value_usd_minor: 0,
          daily: [],
          top_products: [],
          sources: [],
        },
        warnings: [],
        request_id: "r3",
      }),
    ).toBe(true);
  });
});
