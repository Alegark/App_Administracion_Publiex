import {
  MARKETING_CAMPAIGNS_ENDPOINT,
  marketingCampaignEndpoint,
  isMarketingCampaignListResponse,
  isMarketingCampaignResponse,
} from "@publiex/api-contract";
import type {
  CreateMarketingCampaignRequest,
  MarketingCampaign,
  MarketingCampaignSummary,
  PatchMarketingCampaignRequest,
} from "@publiex/api-contract";

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

function readErrorCode(body: unknown): string | undefined {
  if (!body || typeof body !== "object") return undefined;
  const error = (body as { error?: unknown }).error;
  if (!error || typeof error !== "object") return undefined;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code : undefined;
}

export class MarketingCampaignUpdateError extends Error {
  readonly status: number;
  readonly code: string | undefined;

  constructor(status: number, code: string | undefined) {
    super("No se pudo actualizar la campaña.");
    this.name = "MarketingCampaignUpdateError";
    this.status = status;
    this.code = code;
  }
}

export async function listMarketingCampaigns(): Promise<MarketingCampaignSummary[]> {
  const response = await fetch(MARKETING_CAMPAIGNS_ENDPOINT, {
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  if (!response.ok || !isMarketingCampaignListResponse(body)) {
    throw new Error("No se pudieron cargar las campañas.");
  }
  return [...body.campaigns];
}

export async function getMarketingCampaign(id: string): Promise<MarketingCampaign> {
  const response = await fetch(marketingCampaignEndpoint(id), {
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  if (!response.ok || !isMarketingCampaignResponse(body)) {
    throw new Error("No se pudo cargar la campaña.");
  }
  return body.campaign;
}

export async function createMarketingCampaign(
  input: CreateMarketingCampaignRequest,
): Promise<MarketingCampaign> {
  const response = await fetch(MARKETING_CAMPAIGNS_ENDPOINT, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "Idempotency-Key": crypto.randomUUID(),
    },
    body: JSON.stringify(input),
  });
  const body = await readJson(response);
  if (!response.ok || !isMarketingCampaignResponse(body)) {
    throw new Error("No se pudo guardar la campaña.");
  }
  return body.campaign;
}

export async function updateMarketingCampaign(
  id: string,
  revision: number,
  patch: PatchMarketingCampaignRequest,
): Promise<MarketingCampaign> {
  const response = await fetch(marketingCampaignEndpoint(id), {
    method: "PATCH",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "Idempotency-Key": crypto.randomUUID(),
      "If-Match": `"${revision}"`,
    },
    body: JSON.stringify(patch),
  });
  const body = await readJson(response);
  if (!response.ok || !isMarketingCampaignResponse(body)) {
    throw new MarketingCampaignUpdateError(response.status, readErrorCode(body));
  }
  return body.campaign;
}
