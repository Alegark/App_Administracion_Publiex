import {
  WEBSITE_BANNERS_ENDPOINT,
  WEBSITE_BANNERS_ORDER_ENDPOINT,
  WEBSITE_ENDPOINT,
  WEBSITE_PUBLICATION_ENDPOINT,
  WEBSITE_RATE_ENDPOINT,
  websiteBannerMediaContentEndpoint,
  websiteBannerMediaItemEndpoint,
  websiteBannerMediaEndpoint,
  isCreateWebsiteBannerRequest,
  isPatchWebsiteBannerRequest,
  isReorderWebsiteBannersRequest,
  isWebsiteBannerListResponse,
  isWebsiteBannerOrderResponse,
  isWebsiteBannerResponse,
  isUpdateWebsitePublicationRequest,
  isUpdateWebsiteRateRequest,
  isWebsiteOverviewResponse,
  isWebsitePublicationResponse,
  isWebsiteRateResponse,
  type UpdateWebsitePublicationRequest,
  type UpdateWebsiteRateRequest,
  type CreateWebsiteBannerRequest,
  type PatchWebsiteBannerRequest,
  type ReorderWebsiteBannersRequest,
  type WebsiteOverviewResponse,
  type WebsiteBannerListResponse,
  type WebsiteBannerResponse,
  type WebsiteBannerOrderResponse,
  type WebsitePublicationResponse,
  type WebsiteRateResponse,
} from "@publiex/api-contract";
import { fetchMutation } from "../../app/mutation-guard";

export class WebsiteApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "WebsiteApiError";
    this.status = status;
    this.code = code;
  }
}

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

async function request<T>(
  endpoint: string,
  guard: (value: unknown) => value is T,
  init?: RequestInit,
): Promise<T> {
  const response =
    init?.method && init.method.toUpperCase() !== "GET"
      ? await fetchMutation(endpoint, {
          ...init,
          headers: {
            accept: "application/json",
            ...(init?.body ? { "content-type": "application/json" } : {}),
            ...init?.headers,
          },
        })
      : await fetch(endpoint, {
          ...init,
          headers: {
            accept: "application/json",
            ...(init?.body ? { "content-type": "application/json" } : {}),
            ...init?.headers,
          },
        });
  const body = await readJson(response);
  if (!response.ok || !guard(body)) {
    throw new WebsiteApiError(
      "No se pudo cargar la configuración de la página web.",
      response.status,
      readErrorCode(body),
    );
  }
  return body;
}

function idempotencyKey(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `banner-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function acceptsEmptyResponse(value: unknown): value is undefined {
  void value;
  return true;
}

export function getWebsiteOverview(): Promise<WebsiteOverviewResponse> {
  return request(WEBSITE_ENDPOINT, isWebsiteOverviewResponse);
}

export function getWebsiteRate(): Promise<WebsiteRateResponse> {
  return request(WEBSITE_RATE_ENDPOINT, isWebsiteRateResponse);
}

export function putWebsiteRate(input: UpdateWebsiteRateRequest): Promise<WebsiteRateResponse> {
  if (!isUpdateWebsiteRateRequest(input)) {
    return Promise.reject(new WebsiteApiError("La tasa de cambio no es válida.", 400));
  }
  return request(WEBSITE_RATE_ENDPOINT, isWebsiteRateResponse, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export function getWebsitePublication(): Promise<WebsitePublicationResponse> {
  return request(WEBSITE_PUBLICATION_ENDPOINT, isWebsitePublicationResponse);
}

export function putWebsitePublication(
  input: UpdateWebsitePublicationRequest,
): Promise<WebsitePublicationResponse> {
  if (!isUpdateWebsitePublicationRequest(input)) {
    return Promise.reject(new WebsiteApiError("El control de publicación no es válido.", 400));
  }
  return request(WEBSITE_PUBLICATION_ENDPOINT, isWebsitePublicationResponse, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export function getWebsiteBanners(): Promise<WebsiteBannerListResponse> {
  return request(WEBSITE_BANNERS_ENDPOINT, isWebsiteBannerListResponse);
}

export function websiteBannerMediaContentUrl(bannerId: string, mediaId: string): string {
  return websiteBannerMediaContentEndpoint(bannerId, mediaId);
}

export async function uploadWebsiteBannerMedia(
  bannerId: string,
  file: File,
): Promise<WebsiteBannerResponse> {
  const form = new FormData();
  form.append("file", file, file.name);
  const response = await fetchMutation(websiteBannerMediaEndpoint(bannerId), {
    method: "POST",
    headers: {
      accept: "application/json",
      "Idempotency-Key": idempotencyKey(),
    },
    body: form,
  });
  const body = await readJson(response);
  if (!response.ok || !isWebsiteBannerResponse(body)) {
    throw new WebsiteApiError(
      "No se pudo guardar la imagen del banner.",
      response.status,
      readErrorCode(body),
    );
  }
  return body;
}

export async function replaceWebsiteBannerMedia(
  bannerId: string,
  file: File,
  revision: number,
): Promise<WebsiteBannerResponse> {
  if (!Number.isSafeInteger(revision) || revision < 1) {
    throw new WebsiteApiError("La revisión del banner no es válida.", 400);
  }
  const form = new FormData();
  form.append("file", file, file.name);
  const response = await fetchMutation(websiteBannerMediaEndpoint(bannerId), {
    method: "PUT",
    headers: {
      accept: "application/json",
      "Idempotency-Key": idempotencyKey(),
      "If-Match": `"${revision}"`,
    },
    body: form,
  });
  const body = await readJson(response);
  if (!response.ok || !isWebsiteBannerResponse(body)) {
    throw new WebsiteApiError(
      "No se pudo reemplazar la imagen del banner.",
      response.status,
      readErrorCode(body),
    );
  }
  return body;
}

export async function deleteWebsiteBannerMedia(
  bannerId: string,
  mediaId: string,
  revision: number,
): Promise<WebsiteBannerResponse> {
  if (!mediaId || !Number.isSafeInteger(revision) || revision < 1) {
    throw new WebsiteApiError("La imagen del banner no es válida.", 400);
  }
  const response = await fetchMutation(websiteBannerMediaItemEndpoint(bannerId, mediaId), {
    method: "DELETE",
    headers: {
      accept: "application/json",
      "Idempotency-Key": idempotencyKey(),
      "If-Match": `"${revision}"`,
    },
  });
  const body = await readJson(response);
  if (!response.ok || !isWebsiteBannerResponse(body)) {
    throw new WebsiteApiError(
      "No se pudo retirar la imagen del banner.",
      response.status,
      readErrorCode(body),
    );
  }
  return body;
}

export function createWebsiteBanner(
  input: CreateWebsiteBannerRequest,
): Promise<WebsiteBannerResponse> {
  if (!isCreateWebsiteBannerRequest(input)) {
    return Promise.reject(new WebsiteApiError("El banner no es válido.", 400));
  }
  return request(WEBSITE_BANNERS_ENDPOINT, isWebsiteBannerResponse, {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey() },
    body: JSON.stringify(input),
  });
}

export function patchWebsiteBanner(
  id: string,
  input: PatchWebsiteBannerRequest,
  revision: number,
): Promise<WebsiteBannerResponse> {
  if (!isPatchWebsiteBannerRequest(input) || !Number.isSafeInteger(revision) || revision < 1) {
    return Promise.reject(new WebsiteApiError("El banner no es válido.", 400));
  }
  return request(`${WEBSITE_BANNERS_ENDPOINT}/${encodeURIComponent(id)}`, isWebsiteBannerResponse, {
    method: "PATCH",
    headers: { "Idempotency-Key": idempotencyKey(), "If-Match": `"${revision}"` },
    body: JSON.stringify(input),
  });
}

export function deleteWebsiteBanner(id: string, revision: number): Promise<void> {
  if (!id || !Number.isSafeInteger(revision) || revision < 1) {
    return Promise.reject(new WebsiteApiError("El banner no es válido.", 400));
  }
  return request(`${WEBSITE_BANNERS_ENDPOINT}/${encodeURIComponent(id)}`, acceptsEmptyResponse, {
    method: "DELETE",
    headers: { "Idempotency-Key": idempotencyKey(), "If-Match": `"${revision}"` },
  }).then(() => undefined);
}

export function reorderWebsiteBanners(
  input: ReorderWebsiteBannersRequest,
): Promise<WebsiteBannerOrderResponse> {
  if (!isReorderWebsiteBannersRequest(input)) {
    return Promise.reject(new WebsiteApiError("El orden de banners no es válido.", 400));
  }
  return request(WEBSITE_BANNERS_ORDER_ENDPOINT, isWebsiteBannerOrderResponse, {
    method: "PUT",
    headers: { "Idempotency-Key": idempotencyKey() },
    body: JSON.stringify(input),
  });
}

async function getWebsiteBannersCompat(): Promise<WebsiteBannerListResponse> {
  try {
    return await getWebsiteBanners();
  } catch (error) {
    // Older local/staging Workers may not have WEB-A2a yet; keep the rest of
    // the Página web center usable while the metadata migration is applied.
    if (error instanceof WebsiteApiError && error.status === 404) {
      return { banners: [], request_id: "legacy-banner-endpoint" };
    }
    throw error;
  }
}

export async function loadWebsiteData(): Promise<{
  readonly overview: WebsiteOverviewResponse;
  readonly rate: WebsiteRateResponse;
  readonly publication: WebsitePublicationResponse;
  readonly banners: WebsiteBannerListResponse;
}> {
  const [overview, rate, publication, banners] = await Promise.all([
    getWebsiteOverview(),
    getWebsiteRate(),
    getWebsitePublication(),
    getWebsiteBannersCompat(),
  ]);
  return { overview, rate, publication, banners };
}
