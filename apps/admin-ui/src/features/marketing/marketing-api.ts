import {
  MARKETING_AUDIENCE_ENDPOINT,
  MARKETING_CAMPAIGNS_ENDPOINT,
  MARKETING_EMAIL_CONSENTS_ENDPOINT,
  MARKETING_TEMPLATES_ENDPOINT,
  marketingCampaignEndpoint,
  marketingCampaignResultsEndpoint,
  marketingEmailConsentEndpoint,
  marketingEmailPrepareEndpoint,
  marketingEmailDispatchEndpoint,
  marketingEmailPauseEndpoint,
  marketingTemplateEndpoint,
  isMarketingAudienceResponse,
  isMarketingEmailConsentListResponse,
  isMarketingEmailConsentResponse,
  isMarketingEmailPrepareResponse,
  isMarketingEmailDispatchResponse,
  isMarketingCampaignListResponse,
  isMarketingCampaignResponse,
  isMarketingCampaignResultsResponse,
  isMarketingTemplateListResponse,
  isMarketingTemplateResponse,
} from "@publiex/api-contract";
import type {
  CreateMarketingCampaignRequest,
  MarketingEmailConsent,
  MarketingEmailPrepareResponse,
  MarketingEmailDispatch,
  MarketingEmailConsentStatus,
  MarketingAudienceQuery,
  MarketingAudienceResponse,
  MarketingCampaign,
  MarketingCampaignResults,
  MarketingCampaignSummary,
  PatchMarketingCampaignRequest,
  CreateMarketingTemplateRequest,
  MarketingTemplate,
  PatchMarketingTemplateRequest,
} from "@publiex/api-contract";
import { fetchMutation } from "../../app/mutation-guard";

export const DEFAULT_MARKETING_AUDIENCE_QUERY: MarketingAudienceQuery = {
  segment: "all",
  inactive_days: null,
  min_spend_minor: 0,
  min_orders: 0,
  limit: 50,
  offset: 0,
};

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

export async function listMarketingAudience(
  query: MarketingAudienceQuery = DEFAULT_MARKETING_AUDIENCE_QUERY,
): Promise<MarketingAudienceResponse> {
  const params = new URLSearchParams();
  if (query.segment !== "all") params.set("segment", query.segment);
  if (query.segment === "inactive_custom" && query.inactive_days !== null) {
    params.set("inactive_days", String(query.inactive_days));
  }
  if (query.min_spend_minor > 0) params.set("min_spend_minor", String(query.min_spend_minor));
  if (query.min_orders > 0) params.set("min_orders", String(query.min_orders));
  if (query.limit !== DEFAULT_MARKETING_AUDIENCE_QUERY.limit) {
    params.set("limit", String(query.limit));
  }
  if (query.offset > 0) params.set("offset", String(query.offset));

  const suffix = params.toString();
  const response = await fetch(`${MARKETING_AUDIENCE_ENDPOINT}${suffix ? `?${suffix}` : ""}`, {
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  if (!response.ok || !isMarketingAudienceResponse(body)) {
    throw new Error("No se pudo calcular la audiencia.");
  }
  return body;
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

export class MarketingTemplateUpdateError extends Error {
  readonly status: number;
  readonly code: string | undefined;

  constructor(status: number, code: string | undefined) {
    super("No se pudo actualizar la plantilla.");
    this.name = "MarketingTemplateUpdateError";
    this.status = status;
    this.code = code;
  }
}

export class MarketingEmailRequestError extends Error {
  readonly status: number;
  readonly code: string | undefined;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "MarketingEmailRequestError";
    this.status = status;
    this.code = code;
  }
}

export async function listMarketingCampaigns(): Promise<MarketingCampaignSummary[]> {
  const response = await fetchMutation(MARKETING_CAMPAIGNS_ENDPOINT, {
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  if (!response.ok || !isMarketingCampaignListResponse(body)) {
    throw new Error("No se pudieron cargar las campañas.");
  }
  return [...body.campaigns];
}

export async function getMarketingCampaign(id: string): Promise<MarketingCampaign> {
  const response = await fetchMutation(marketingCampaignEndpoint(id), {
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  if (!response.ok || !isMarketingCampaignResponse(body)) {
    throw new Error("No se pudo cargar la campaña.");
  }
  return body.campaign;
}

export async function getMarketingCampaignResults(id: string): Promise<MarketingCampaignResults> {
  const response = await fetchMutation(marketingCampaignResultsEndpoint(id), {
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  if (!response.ok || !isMarketingCampaignResultsResponse(body)) {
    throw new Error("No se pudieron cargar los resultados de la campaña.");
  }
  return body.results;
}

export async function createMarketingCampaign(
  input: CreateMarketingCampaignRequest,
): Promise<MarketingCampaign> {
  const response = await fetchMutation(MARKETING_CAMPAIGNS_ENDPOINT, {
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
  const response = await fetchMutation(marketingCampaignEndpoint(id), {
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

export async function listMarketingTemplates(): Promise<MarketingTemplate[]> {
  const response = await fetchMutation(MARKETING_TEMPLATES_ENDPOINT, {
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  if (!response.ok || !isMarketingTemplateListResponse(body)) {
    throw new Error("No se pudieron cargar las plantillas.");
  }
  return [...body.templates];
}

export async function createMarketingTemplate(
  input: CreateMarketingTemplateRequest,
): Promise<MarketingTemplate> {
  const response = await fetchMutation(MARKETING_TEMPLATES_ENDPOINT, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "Idempotency-Key": crypto.randomUUID(),
    },
    body: JSON.stringify(input),
  });
  const body = await readJson(response);
  if (!response.ok || !isMarketingTemplateResponse(body)) {
    throw new Error("No se pudo guardar la plantilla.");
  }
  return body.template;
}

export async function updateMarketingTemplate(
  id: string,
  revision: number,
  patch: PatchMarketingTemplateRequest,
): Promise<MarketingTemplate> {
  const response = await fetchMutation(marketingTemplateEndpoint(id), {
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
  if (!response.ok || !isMarketingTemplateResponse(body)) {
    throw new MarketingTemplateUpdateError(response.status, readErrorCode(body));
  }
  return body.template;
}

export async function archiveMarketingTemplate(
  id: string,
  revision: number,
): Promise<MarketingTemplate> {
  const response = await fetchMutation(marketingTemplateEndpoint(id), {
    method: "DELETE",
    headers: {
      accept: "application/json",
      "Idempotency-Key": crypto.randomUUID(),
      "If-Match": `"${revision}"`,
    },
  });
  const body = await readJson(response);
  if (!response.ok || !isMarketingTemplateResponse(body)) {
    throw new MarketingTemplateUpdateError(response.status, readErrorCode(body));
  }
  return body.template;
}

export async function listMarketingEmailConsents(
  customerIds: readonly string[],
): Promise<MarketingEmailConsent[]> {
  const ids = [...new Set(customerIds.map((id) => id.trim()).filter(Boolean))];
  if (ids.length === 0) return [];
  const response = await fetch(
    `${MARKETING_EMAIL_CONSENTS_ENDPOINT}?customer_ids=${encodeURIComponent(ids.join(","))}`,
    { headers: { accept: "application/json" } },
  );
  const body = await readJson(response);
  if (!response.ok || !isMarketingEmailConsentListResponse(body)) {
    throw new MarketingEmailRequestError(
      "No se pudo cargar el consentimiento de correo.",
      response.status,
    );
  }
  return [...body.consents];
}

export async function updateMarketingEmailConsent(
  customerId: string,
  status: MarketingEmailConsentStatus,
  source = "admin",
): Promise<MarketingEmailConsent> {
  const response = await fetchMutation(marketingEmailConsentEndpoint(customerId), {
    method: "PUT",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "Idempotency-Key": crypto.randomUUID(),
    },
    body: JSON.stringify({ status, source }),
  });
  const body = await readJson(response);
  if (!response.ok || !isMarketingEmailConsentResponse(body)) {
    throw new MarketingEmailRequestError(
      "No se pudo actualizar el consentimiento de correo.",
      response.status,
      readErrorCode(body),
    );
  }
  return body.consent;
}

export async function prepareMarketingCampaignEmail(
  campaignId: string,
): Promise<MarketingEmailPrepareResponse> {
  const response = await fetchMutation(marketingEmailPrepareEndpoint(campaignId), {
    method: "POST",
    headers: {
      accept: "application/json",
      "Idempotency-Key": crypto.randomUUID(),
    },
  });
  const body = await readJson(response);
  if (!response.ok || !isMarketingEmailPrepareResponse(body)) {
    throw new MarketingEmailRequestError(
      "No se pudo preparar el correo de la campaña.",
      response.status,
      readErrorCode(body),
    );
  }
  return body;
}

export async function dispatchMarketingCampaignEmail(
  campaignId: string,
  confirmedRecipientCount: number,
): Promise<MarketingEmailDispatch> {
  const response = await fetchMutation(marketingEmailDispatchEndpoint(campaignId), {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "Idempotency-Key": crypto.randomUUID(),
    },
    body: JSON.stringify({ confirmed_recipient_count: confirmedRecipientCount }),
  });
  const body = await readJson(response);
  if (!response.ok || !isMarketingEmailDispatchResponse(body)) {
    throw new MarketingEmailRequestError(
      "No se pudo activar el despacho de correo.",
      response.status,
      readErrorCode(body),
    );
  }
  return body.dispatch;
}

export async function pauseMarketingCampaignEmail(
  campaignId: string,
): Promise<MarketingEmailDispatch> {
  const response = await fetchMutation(marketingEmailPauseEndpoint(campaignId), {
    method: "POST",
    headers: {
      accept: "application/json",
      "Idempotency-Key": crypto.randomUUID(),
    },
  });
  const body = await readJson(response);
  if (!response.ok || !isMarketingEmailDispatchResponse(body)) {
    throw new MarketingEmailRequestError(
      "No se pudo pausar el despacho de correo.",
      response.status,
      readErrorCode(body),
    );
  }
  return body.dispatch;
}
