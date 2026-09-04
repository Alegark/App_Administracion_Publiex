import {
  CATALOG_BANNERS_ENDPOINT,
  CATALOG_ANALYTICS_EVENTS_ENDPOINT,
  CATALOG_CATEGORIES_ENDPOINT,
  CATALOG_EXCHANGE_RATE_ENDPOINT,
  CATALOG_PRODUCTS_ENDPOINT,
  isCatalogBannerListResponse,
  isCatalogCategoryListResponse,
  isCatalogExchangeRateResponse,
  isCatalogProductListResponse,
  isCatalogProductResponse,
  isCatalogAnalyticsEventResponse,
} from "@publiex/api-contract";
import type {
  CreateCatalogAnalyticsEventRequest,
  CatalogBanner,
  CatalogCategory,
  CatalogExchangeRate,
  CatalogProductDetail,
  CatalogProductSummary,
} from "@publiex/api-contract";

export interface PublicCatalogProductQuery {
  readonly q?: string;
  readonly category?: string;
  readonly limit?: number;
  readonly offset?: number;
}

export interface PublicCatalogProductPage {
  readonly products: readonly CatalogProductSummary[];
  readonly total: number;
  readonly limit: number;
  readonly offset: number;
}

export async function listPublicCatalogBanners(): Promise<readonly CatalogBanner[]> {
  const body = await request(CATALOG_BANNERS_ENDPOINT, "No se pudieron cargar las promociones.");
  if (!isCatalogBannerListResponse(body)) {
    throw new PublicCatalogRequestError("La respuesta de promociones no es válida.", 502);
  }
  return body.banners;
}

export class PublicCatalogRequestError extends Error {
  readonly status: number;
  readonly code: string | undefined;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "PublicCatalogRequestError";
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

function errorCode(body: unknown): string | undefined {
  if (!body || typeof body !== "object") return undefined;
  const error = (body as { error?: unknown }).error;
  if (!error || typeof error !== "object") return undefined;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code : undefined;
}

async function request(input: RequestInfo | URL, message: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(input, { headers: { accept: "application/json" } });
  } catch {
    throw new PublicCatalogRequestError("No se pudo conectar con el catálogo.", 0, "OFFLINE");
  }
  const body = await readJson(response);
  if (!response.ok) {
    throw new PublicCatalogRequestError(message, response.status, errorCode(body));
  }
  return body;
}

export async function listPublicCatalogCategories(): Promise<readonly CatalogCategory[]> {
  const body = await request(CATALOG_CATEGORIES_ENDPOINT, "No se pudieron cargar las categorías.");
  if (!isCatalogCategoryListResponse(body)) {
    throw new PublicCatalogRequestError("La respuesta de categorías no es válida.", 502);
  }
  return body.categories;
}

export async function listPublicCatalogProducts(
  query: PublicCatalogProductQuery = {},
): Promise<PublicCatalogProductPage> {
  const params = new URLSearchParams();
  if (query.q?.trim()) params.set("q", query.q.trim());
  if (query.category?.trim()) params.set("category", query.category.trim());
  params.set("limit", String(query.limit ?? 24));
  params.set("offset", String(query.offset ?? 0));
  const body = await request(
    `${CATALOG_PRODUCTS_ENDPOINT}?${params.toString()}`,
    "No se pudieron cargar los productos.",
  );
  if (!isCatalogProductListResponse(body)) {
    throw new PublicCatalogRequestError("La respuesta de productos no es válida.", 502);
  }
  return {
    products: body.products,
    total: body.total,
    limit: body.limit,
    offset: body.offset,
  };
}

export async function getPublicCatalogProduct(slug: string): Promise<CatalogProductDetail> {
  const body = await request(
    `${CATALOG_PRODUCTS_ENDPOINT}/${encodeURIComponent(slug)}`,
    "No se pudo cargar el producto.",
  );
  if (!isCatalogProductResponse(body)) {
    throw new PublicCatalogRequestError("La respuesta del producto no es válida.", 502);
  }
  return body.product;
}

export async function getPublicCatalogRate(): Promise<CatalogExchangeRate | null> {
  const body = await request(
    CATALOG_EXCHANGE_RATE_ENDPOINT,
    "No se pudo cargar la tasa de cambio.",
  );
  if (!isCatalogExchangeRateResponse(body)) {
    throw new PublicCatalogRequestError("La respuesta de la tasa no es válida.", 502);
  }
  return body.rate;
}

function analyticsEventId(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `catalog-event-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/** Best-effort public instrumentation; failures never block the catalog flow. */
export async function recordPublicCatalogEvent(
  input: Omit<CreateCatalogAnalyticsEventRequest, "event_id">,
): Promise<void> {
  let response: Response;
  try {
    response = await fetch(CATALOG_ANALYTICS_EVENTS_ENDPOINT, {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({ event_id: analyticsEventId(), ...input }),
      keepalive: true,
    });
  } catch {
    return;
  }
  const body = await readJson(response);
  if (!response.ok || !isCatalogAnalyticsEventResponse(body)) return;
}
