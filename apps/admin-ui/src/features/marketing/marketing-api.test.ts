import { afterEach, describe, expect, it, vi } from "vitest";

import type {
  CreateMarketingCampaignRequest,
  MarketingAudienceResponse,
  MarketingCampaign,
  MarketingCampaignSummary,
  MarketingCampaignResults,
  MarketingEmailDispatch,
  MarketingEmailConsent,
  MarketingTemplate,
} from "@publiex/api-contract";

import {
  createMarketingCampaign,
  getMarketingCampaign,
  getMarketingCampaignResults,
  listMarketingAudience,
  listMarketingCampaigns,
  listMarketingEmailConsents,
  MarketingCampaignUpdateError,
  MarketingEmailRequestError,
  prepareMarketingCampaignEmail,
  dispatchMarketingCampaignEmail,
  pauseMarketingCampaignEmail,
  updateMarketingEmailConsent,
  updateMarketingCampaign,
  archiveMarketingTemplate,
  createMarketingTemplate,
  listMarketingTemplates,
  MarketingTemplateUpdateError,
  updateMarketingTemplate,
} from "./marketing-api";

const summary: MarketingCampaignSummary = {
  id: "campaign-1",
  name: "Reactivación",
  subject: "Novedades",
  channel: "email",
  status: "draft",
  selection: "all",
  recipient_count: 1,
  revision: 1,
  created_by: "owner",
  updated_by: "owner",
  created_at: "2026-08-20T00:00:00.000Z",
  updated_at: "2026-08-20T00:00:00.000Z",
};

const campaign: MarketingCampaign = {
  ...summary,
  message: "Hola",
  recipients: [
    {
      campaign_id: "campaign-1",
      customer_id: "customer-1",
      name_snapshot: "Carlos",
      email_snapshot: "carlos@example.com",
      status: "draft",
      error: null,
    },
  ],
};

const input: CreateMarketingCampaignRequest = {
  name: "Reactivación",
  subject: "Novedades",
  message: "Hola",
  selection: "all",
};

const audience: MarketingAudienceResponse = {
  audience: [
    {
      id: "customer-1",
      name: "Carlos",
      email: "carlos@example.com",
      last_purchase_date: null,
      total_spend_minor: 0,
      order_count: 0,
    },
  ],
  total: 1,
  query: {
    segment: "inactive_custom",
    inactive_days: 90,
    min_spend_minor: 1000,
    min_orders: 2,
    limit: 25,
    offset: 0,
  },
  as_of: "2026-08-27",
  request_id: "audience-request",
};

const consent: MarketingEmailConsent = {
  customer_id: "customer-1",
  status: "subscribed",
  source: "admin",
  recorded_at: "2026-08-28T12:00:00.000Z",
  updated_at: "2026-08-28T12:00:00.000Z",
};

const template: MarketingTemplate = {
  id: "template-1",
  name: "Reactivación",
  subject_template: "Hola {{nombre}}",
  body_template: "Mensaje\ncon dos líneas",
  is_active: true,
  revision: 1,
  created_at: "2026-08-28T12:00:00.000Z",
  updated_at: "2026-08-28T12:00:00.000Z",
  archived_at: null,
};

const campaignResults: MarketingCampaignResults = {
  campaign_id: "campaign-1",
  recipient_count: 1,
  queued_count: 1,
  sending_count: 0,
  sent_count: 0,
  error_count: 0,
  not_queued_count: 0,
  accepted_event_count: 0,
  temporary_failure_event_count: 0,
  permanent_failure_event_count: 0,
  last_activity_at: "2026-08-28T12:00:00.000Z",
};

const dispatch: MarketingEmailDispatch = {
  campaign_id: "campaign-1",
  state: "armed",
  eligible_count: 1,
  attempts_used: 0,
  attempt_limit: 100,
  updated_at: "2026-08-28T12:00:00.000Z",
  paused_reason: null,
};

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

afterEach(() => vi.restoreAllMocks());

describe("marketing API client", () => {
  it("lista y obtiene campañas validando envelopes y codificando IDs", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ campaigns: [summary], request_id: "r1" }))
      .mockResolvedValueOnce(response({ campaign, request_id: "r2" }))
      .mockResolvedValueOnce(response({ invalid: true }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(listMarketingCampaigns()).resolves.toEqual([summary]);
    await expect(getMarketingCampaign("campaign / 1")).resolves.toEqual(campaign);
    await expect(listMarketingCampaigns()).rejects.toThrow("campañas");
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/marketing/campaigns");
    expect(fetchMock.mock.calls[1]?.[0]).toBe("/api/v1/marketing/campaigns/campaign%20%2F%201");
  });

  it("consulta resultados agregados de una campaña y valida el envelope", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ results: campaignResults, request_id: "r-results" }))
      .mockResolvedValueOnce(response({ results: { invalid: true }, request_id: "r-invalid" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(getMarketingCampaignResults("campaign / 1")).resolves.toEqual(campaignResults);
    await expect(getMarketingCampaignResults("campaign-1")).rejects.toThrow("resultados");
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/v1/marketing/campaigns/campaign%20%2F%201/results",
    );
  });

  it("envía headers de idempotencia y If-Match en alta y edición", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ campaign, request_id: "r1" }, 201))
      .mockResolvedValueOnce(response({ campaign, request_id: "r2" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(createMarketingCampaign(input)).resolves.toEqual(campaign);
    await expect(updateMarketingCampaign(campaign.id, 1, { subject: "Nuevo" })).resolves.toEqual(
      campaign,
    );
    const [, createInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    const createHeaders = new Headers(createInit.headers);
    expect(createHeaders.get("accept")).toBe("application/json");
    expect(createHeaders.get("content-type")).toBe("application/json");
    expect(createHeaders.get("idempotency-key")).toMatch(/^[0-9a-f-]{36}$/i);
    const [updateUrl, updateInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(updateUrl).toBe("/api/v1/marketing/campaigns/campaign-1");
    expect(new Headers(updateInit.headers).get("if-match")).toBe('"1"');
  });

  it("lista, crea, actualiza y archiva plantillas con headers de concurrencia", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ templates: [template], request_id: "r-template-list" }))
      .mockResolvedValueOnce(response({ template, request_id: "r-template-create" }, 201))
      .mockResolvedValueOnce(
        response({
          template: { ...template, revision: 2, is_active: false },
          request_id: "r-template-update",
        }),
      )
      .mockResolvedValueOnce(
        response({
          template: {
            ...template,
            revision: 3,
            is_active: false,
            archived_at: "2026-08-28T12:00:00.000Z",
          },
          request_id: "r-template-archive",
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(listMarketingTemplates()).resolves.toEqual([template]);
    await expect(
      createMarketingTemplate({
        name: template.name,
        subject_template: template.subject_template,
        body_template: template.body_template,
      }),
    ).resolves.toEqual(template);
    await expect(
      updateMarketingTemplate(template.id, 1, { is_active: false }),
    ).resolves.toMatchObject({
      revision: 2,
      is_active: false,
    });
    await expect(archiveMarketingTemplate(template.id, 2)).resolves.toMatchObject({
      revision: 3,
      archived_at: "2026-08-28T12:00:00.000Z",
    });

    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/marketing/templates");
    const [, createInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(new Headers(createInit.headers).get("idempotency-key")).toMatch(/^[0-9a-f-]{36}$/i);
    const [updateUrl, updateInit] = fetchMock.mock.calls[2] as [string, RequestInit];
    expect(updateUrl).toBe("/api/v1/marketing/templates/template-1");
    expect(new Headers(updateInit.headers).get("if-match")).toBe('"1"');
    const [, archiveInit] = fetchMock.mock.calls[3] as [string, RequestInit];
    expect(archiveInit.method).toBe("DELETE");
    expect(new Headers(archiveInit.headers).get("if-match")).toBe('"2"');
  });

  it("expone el conflicto tipado de edición de plantillas", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          response({ error: { code: "REVISION_CONFLICT" }, request_id: "r" }, 409),
        ),
    );
    const error = await updateMarketingTemplate(template.id, 1, { name: "Otra" }).catch(
      (value: unknown) => value,
    );
    expect(error).toBeInstanceOf(MarketingTemplateUpdateError);
    expect(error).toMatchObject({ status: 409, code: "REVISION_CONFLICT" });
  });

  it("expone status y código seguros para errores de actualización", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          response(
            { error: { code: "REVISION_CONFLICT", message: "interno", request_id: "r" } },
            409,
          ),
        ),
    );
    const error = await updateMarketingCampaign(campaign.id, 1, { subject: "Nuevo" }).catch(
      (value: unknown) => value,
    );
    expect(error).toBeInstanceOf(MarketingCampaignUpdateError);
    expect(error).toMatchObject({ status: 409, code: "REVISION_CONFLICT" });
    expect((error as MarketingCampaignUpdateError).message).toContain("actualizar la campaña");
  });

  it("lista la audiencia enviando solo filtros no predeterminados y valida la respuesta", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response(audience))
      .mockResolvedValueOnce(response({ audience: [], total: 0 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(listMarketingAudience(audience.query)).resolves.toEqual(audience);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/v1/marketing/audience?segment=inactive_custom&inactive_days=90&min_spend_minor=1000&min_orders=2&limit=25",
    );
    await expect(listMarketingAudience()).rejects.toThrow("audiencia");
  });

  it("consulta y actualiza consentimiento con contratos estrictos", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ consents: [consent], request_id: "r-consents" }))
      .mockResolvedValueOnce(response({ consent, request_id: "r-consent" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      listMarketingEmailConsents(["customer-1", "customer-1", "customer-2"]),
    ).resolves.toEqual([consent]);
    await expect(updateMarketingEmailConsent("customer-1", "subscribed")).resolves.toEqual(consent);

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/v1/marketing/email-consents?customer_ids=customer-1%2Ccustomer-2",
    );
    const [, updateInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(new Headers(updateInit.headers).get("idempotency-key")).toMatch(/^[0-9a-f-]{36}$/i);
    expect(JSON.parse(String(updateInit.body))).toEqual({ status: "subscribed", source: "admin" });
  });

  it("prepara una campaña sin enviar y expone errores tipados", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        response({
          campaign_id: "campaign-1",
          queued_count: 1,
          skipped_count: 2,
          skipped_customer_ids: ["customer-2", "customer-3"],
          request_id: "r-prepare",
        }),
      )
      .mockResolvedValueOnce(
        response({ error: { code: "SERVICE_UNAVAILABLE" }, request_id: "r-error" }, 503),
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(prepareMarketingCampaignEmail("campaign-1")).resolves.toMatchObject({
      queued_count: 1,
      skipped_count: 2,
    });
    await expect(prepareMarketingCampaignEmail("campaign-1")).rejects.toMatchObject({
      status: 503,
      code: "SERVICE_UNAVAILABLE",
    } satisfies Partial<MarketingEmailRequestError>);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/v1/marketing/campaigns/campaign-1/prepare-email",
    );
  });

  it("arma y pausa un despacho con idempotencia y contrato estricto", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ dispatch, request_id: "r-dispatch" }))
      .mockResolvedValueOnce(
        response({
          dispatch: { ...dispatch, state: "paused", paused_reason: "Manual" },
          request_id: "r-pause",
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(dispatchMarketingCampaignEmail("campaign-1", 1)).resolves.toEqual(dispatch);
    await expect(pauseMarketingCampaignEmail("campaign-1")).resolves.toMatchObject({
      state: "paused",
    });
    const [dispatchUrl, dispatchInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(dispatchUrl).toBe("/api/v1/marketing/campaigns/campaign-1/dispatch");
    expect(dispatchInit.method).toBe("POST");
    expect(JSON.parse(String(dispatchInit.body))).toEqual({ confirmed_recipient_count: 1 });
    expect(new Headers(dispatchInit.headers).get("idempotency-key")).toMatch(/^[0-9a-f-]{36}$/i);
    const [pauseUrl, pauseInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(pauseUrl).toBe("/api/v1/marketing/campaigns/campaign-1/pause-email");
    expect(pauseInit.method).toBe("POST");
    expect(new Headers(pauseInit.headers).get("idempotency-key")).toMatch(/^[0-9a-f-]{36}$/i);
  });
});
