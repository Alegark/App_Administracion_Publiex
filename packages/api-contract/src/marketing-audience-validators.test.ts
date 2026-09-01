import { describe, expect, it } from "vitest";

import {
  isMarketingAudienceResponse,
  parseMarketingAudienceQuery,
  type MarketingAudienceResponse,
} from "./marketing-audience-validators";

const response: MarketingAudienceResponse = {
  audience: [
    {
      id: "customer-1",
      name: "Carlos Pérez",
      email: "carlos@example.com",
      last_purchase_date: "2026-01-20",
      total_spend_minor: 86000,
      order_count: 11,
    },
  ],
  total: 1,
  query: {
    segment: "inactive_6m",
    inactive_days: null,
    min_spend_minor: 5000,
    min_orders: 2,
    limit: 50,
    offset: 0,
  },
  as_of: "2026-08-27",
  request_id: "request-1",
};

describe("marketing audience contract", () => {
  it("normaliza filtros, aplica defaults y conserva segmentaciones combinables", () => {
    expect(
      parseMarketingAudienceQuery(
        new URLSearchParams("segment=inactive_6m&min_spend_minor=5000&min_orders=2"),
      ),
    ).toEqual(response.query);
    expect(parseMarketingAudienceQuery(new URLSearchParams())).toEqual({
      segment: "all",
      inactive_days: null,
      min_spend_minor: 0,
      min_orders: 0,
      limit: 50,
      offset: 0,
    });
  });

  it("exige días para la inactividad personalizada y rechaza parámetros ambiguos", () => {
    expect(
      parseMarketingAudienceQuery(new URLSearchParams("segment=inactive_custom")),
    ).toBeUndefined();
    expect(
      parseMarketingAudienceQuery(
        new URLSearchParams("segment=inactive_custom&inactive_days=120&inactive_days=120"),
      ),
    ).toBeUndefined();
    expect(
      parseMarketingAudienceQuery(new URLSearchParams("segment=all&inactive_days=90")),
    ).toBeUndefined();
    expect(
      parseMarketingAudienceQuery(new URLSearchParams("min_spend_minor=10.5")),
    ).toBeUndefined();
    expect(parseMarketingAudienceQuery(new URLSearchParams("unknown=value"))).toBeUndefined();
  });

  it("valida la respuesta completa y rechaza dinero no entero o claves extra", () => {
    expect(isMarketingAudienceResponse(response)).toBe(true);
    expect(
      isMarketingAudienceResponse({
        ...response,
        audience: [{ ...response.audience[0], total_spend_minor: 10.5 }],
      }),
    ).toBe(false);
    expect(isMarketingAudienceResponse({ ...response, extra: true })).toBe(false);
  });
});
