import {
  PRODUCTS_ENDPOINT,
  PRODUCT_KEYWORDS_ENDPOINT,
  productEndpoint,
  isProductListResponse,
  isProductResponse,
  isProductKeywordSuggestionsResponse,
} from "@publiex/api-contract";
import type {
  CreateProductRequest,
  PatchProductRequest,
  Product,
  ProductListQuery,
  ProductKeywordSuggestion,
  ProductSummary,
} from "@publiex/api-contract";
import { fetchMutation } from "../../app/mutation-guard";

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

export class ProductUpdateError extends Error {
  readonly status: number;
  readonly code: string | undefined;

  constructor(status: number, code: string | undefined) {
    super("No se pudo actualizar el producto.");
    this.name = "ProductUpdateError";
    this.status = status;
    this.code = code;
  }
}

export interface ProductListResult {
  readonly products: ProductSummary[];
  readonly total: number;
}

export async function listProductKeywordSuggestions(
  q: string,
  limit = 8,
): Promise<ProductKeywordSuggestion[]> {
  const params = new URLSearchParams({ q, limit: String(limit) });
  const response = await fetch(`${PRODUCT_KEYWORDS_ENDPOINT}?${params.toString()}`, {
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  if (!response.ok || !isProductKeywordSuggestionsResponse(body)) {
    throw new Error("No se pudieron cargar las sugerencias de palabras clave.");
  }
  return [...body.keywords];
}

export async function listProducts(
  query: Partial<Omit<ProductListQuery, "limit" | "offset">> &
    Partial<Pick<ProductListQuery, "limit" | "offset">> = {},
): Promise<ProductListResult> {
  const params: string[] = [];
  if (query.q) params.push(`q=${encodeURIComponent(query.q)}`);
  if (query.category_id) params.push(`category_id=${encodeURIComponent(query.category_id)}`);
  if (query.is_active !== undefined) params.push(`is_active=${String(query.is_active)}`);
  if (query.is_web_visible !== undefined) {
    params.push(`is_web_visible=${String(query.is_web_visible)}`);
  }
  if (query.web_availability !== undefined) {
    params.push(`web_availability=${encodeURIComponent(query.web_availability)}`);
  }
  params.push(`limit=${query.limit ?? 50}`);
  params.push(`offset=${query.offset ?? 0}`);

  const response = await fetch(`${PRODUCTS_ENDPOINT}?${params.join("&")}`, {
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  if (!response.ok || !isProductListResponse(body)) {
    throw new Error("No se pudieron cargar los productos.");
  }
  return { products: [...body.products], total: body.total };
}

export async function getProduct(id: string): Promise<Product> {
  const response = await fetch(productEndpoint(id), {
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  if (!response.ok || !isProductResponse(body)) {
    throw new Error("No se pudo cargar el producto.");
  }
  return body.product;
}

export async function createProduct(input: CreateProductRequest): Promise<Product> {
  const response = await fetchMutation(PRODUCTS_ENDPOINT, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "Idempotency-Key": crypto.randomUUID(),
    },
    body: JSON.stringify(input),
  });
  const body = await readJson(response);
  if (!response.ok || !isProductResponse(body)) {
    throw new Error("No se pudo guardar el producto.");
  }
  return body.product;
}

export async function updateProduct(
  id: string,
  revision: number,
  patch: PatchProductRequest,
): Promise<Product> {
  const response = await fetchMutation(productEndpoint(id), {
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
  if (!response.ok || !isProductResponse(body)) {
    throw new ProductUpdateError(response.status, readErrorCode(body));
  }
  return body.product;
}
