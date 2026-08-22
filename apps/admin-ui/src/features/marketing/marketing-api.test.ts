import { afterEach, describe, expect, it, vi } from "vitest";

import type {
  CreateMarketingCampaignRequest,
  MarketingCampaign,
  MarketingCampaignSummary,
} from "@publiex/api-contract";

import {
  createMarketingCampaign,
  getMarketingCampaign,
  listMarketingCampaigns,
  MarketingCampaignUpdateError,
  updateMarketingCampaign,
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
});
