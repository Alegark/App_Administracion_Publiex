import { describe, expect, it } from "vitest";

import {
  isMarketingEmailConsent,
  isMarketingEmailConsentListResponse,
  isMarketingEmailConsentResponse,
  isMarketingEmailDispatchResponse,
  isArmMarketingEmailDispatchRequest,
  isMarketingEmailPrepareResponse,
  isMarketingCampaignResultsResponse,
  isUpdateMarketingEmailConsentRequest,
  parseMarketingEmailConsentQuery,
  type MarketingEmailConsent,
} from "./marketing-email-validators";

const consent: MarketingEmailConsent = {
  customer_id: "customer-1",
  status: "subscribed",
  source: "admin",
  recorded_at: "2026-08-28T12:00:00.000Z",
  updated_at: "2026-08-28T12:00:00.000Z",
};

describe("marketing email contracts", () => {
  it("valida actualizaciones estrictas y permite el estado desconocido", () => {
    expect(isUpdateMarketingEmailConsentRequest({ status: "unknown" })).toBe(true);
    expect(isUpdateMarketingEmailConsentRequest({ status: "subscribed", source: "import" })).toBe(
      true,
    );
    expect(isUpdateMarketingEmailConsentRequest({ status: "subscribed", extra: true })).toBe(false);
    expect(isUpdateMarketingEmailConsentRequest({ status: "bad" })).toBe(false);
    expect(isUpdateMarketingEmailConsentRequest({ status: "subscribed", source: "" })).toBe(false);
  });

  it("acepta una consulta de IDs estricta y rechaza duplicados o parámetros extra", () => {
    expect(parseMarketingEmailConsentQuery(new URLSearchParams("customer_ids=a,b"))).toEqual({
      customer_ids: ["a", "b"],
    });
    expect(parseMarketingEmailConsentQuery(new URLSearchParams("customer_ids=a,a"))).toBe(
      undefined,
    );
    expect(
      parseMarketingEmailConsentQuery(new URLSearchParams("customer_ids=a&source=admin")),
    ).toBe(undefined);
    expect(parseMarketingEmailConsentQuery(new URLSearchParams("customer_ids="))).toBe(undefined);
  });

  it("valida respuestas sin exponer updated_by ni claves extra", () => {
    expect(isMarketingEmailConsent(consent)).toBe(true);
    expect(isMarketingEmailConsent({ ...consent, updated_by: "owner" })).toBe(false);
    expect(isMarketingEmailConsentResponse({ consent, request_id: "request-1" })).toBe(true);
    expect(
      isMarketingEmailConsentListResponse({ consents: [consent], request_id: "request-2" }),
    ).toBe(true);
    expect(isMarketingEmailConsentListResponse({ consents: [consent], request_id: "" })).toBe(
      false,
    );
  });

  it("valida el resultado de preparación y rechaza contadores inconsistentes solo por forma", () => {
    expect(
      isMarketingEmailPrepareResponse({
        campaign_id: "campaign-1",
        queued_count: 2,
        skipped_count: 1,
        skipped_customer_ids: ["customer-2"],
        request_id: "request-3",
      }),
    ).toBe(true);
    expect(
      isMarketingEmailPrepareResponse({
        campaign_id: "campaign-1",
        queued_count: 2.5,
        skipped_count: 0,
        skipped_customer_ids: [],
        request_id: "request-3",
      }),
    ).toBe(false);
    expect(
      isMarketingEmailPrepareResponse({
        campaign_id: "campaign-1",
        queued_count: 0,
        skipped_count: 1,
        skipped_customer_ids: ["customer-2", "customer-2"],
        request_id: "request-3",
      }),
    ).toBe(false);
  });

  it("valida resultados agregados de campaña y fechas de actividad", () => {
    const results = {
      campaign_id: "campaign-1",
      recipient_count: 5,
      queued_count: 1,
      sending_count: 0,
      sent_count: 2,
      error_count: 1,
      retry_count: 1,
      not_queued_count: 0,
      accepted_event_count: 2,
      temporary_failure_event_count: 1,
      permanent_failure_event_count: 0,
      unknown_count: 0,
      unknown_event_count: 0,
      last_activity_at: "2026-08-28T12:00:00.000Z",
    };

    expect(isMarketingCampaignResultsResponse({ results, request_id: "request-4" })).toBe(true);
    expect(
      isMarketingCampaignResultsResponse({
        results: {
          ...results,
          recipient_count: 4,
          sent_count: 1,
          not_queued_count: 1,
          retry_count: 0,
        },
        request_id: "request-4",
      }),
    ).toBe(true);
    expect(
      isMarketingCampaignResultsResponse({
        results: { ...results, last_activity_at: "ayer" },
        request_id: "request-4",
      }),
    ).toBe(false);
    expect(
      isMarketingCampaignResultsResponse({
        results: { ...results, extra: 1 },
        request_id: "request-4",
      }),
    ).toBe(false);
  });

  it("valida la confirmación y el estado público del despacho", () => {
    expect(isArmMarketingEmailDispatchRequest({ confirmed_recipient_count: 2 })).toBe(true);
    expect(isArmMarketingEmailDispatchRequest({ confirmed_recipient_count: -1 })).toBe(false);
    expect(
      isMarketingEmailDispatchResponse({
        dispatch: {
          campaign_id: "campaign-1",
          state: "armed",
          eligible_count: 2,
          attempts_used: 3,
          attempt_limit: 100,
          updated_at: "2026-08-28T12:00:00.000Z",
          paused_reason: null,
        },
        request_id: "request-dispatch",
      }),
    ).toBe(true);
    expect(
      isMarketingEmailDispatchResponse({
        dispatch: {
          campaign_id: "campaign-1",
          state: "paused",
          eligible_count: 2,
          attempts_used: 3,
          attempt_limit: 100,
          updated_at: "2026-08-28T12:00:00.000Z",
          paused_reason: "Configuración de Gmail",
          secret: "no",
        },
        request_id: "request-dispatch",
      }),
    ).toBe(false);
  });
});
