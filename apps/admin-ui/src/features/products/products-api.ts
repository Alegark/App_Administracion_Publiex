import {
  PRODUCTS_ENDPOINT,
  isProductListResponse,
  isProductResponse,
  productEndpoint,
} from "@publiex/api-contract";
import type {
  CreateProductRequest,
  PatchProductRequest,
  Product,
  ProductListQuery,
  ProductSummary,
} from "@publiex/api-contract";

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

function errorMessage(body: unknown, fallback: string): string {
  if (body && typeof body === "object") {
    const error = (body as { error?: { message?: unknown } }).error;
    if (error && typeof error.message === "string" && error.message.trim()) return error.message;
  }
  return fallback;
}

function queryString(query: ProductListQuery): string {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.visibility !== "all") params.set("visibility", query.visibility);
  if (query.availability !== "all") params.set("availability", query.availability);
  params.set("limit", String(query.limit));
  params.set("offset", String(query.offset));
  return params.toString();
}

export async function listProducts(query: ProductListQuery): Promise<{
  products: ProductSummary[];
  total: number;
  limit: number;
  offset: number;
}> {
  const response = await fetch(`${PRODUCTS_ENDPOINT}?${queryString(query)}`, {
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  if (!response.ok || !isProductListResponse(body)) {
    throw new Error(errorMessage(body, "No se pudieron cargar los productos."));
  }
  return {
    products: [...body.products],
    total: body.total,
    limit: body.limit,
    offset: body.offset,
  };
}

export async function getProduct(id: string): Promise<Product> {
  const response = await fetch(productEndpoint(id), {
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  if (!response.ok || !isProductResponse(body)) {
    throw new Error(errorMessage(body, "No se pudo cargar el producto."));
  }
  return body.product;
}

export async function createProduct(input: CreateProductRequest): Promise<Product> {
  const response = await fetch(PRODUCTS_ENDPOINT, {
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
    throw new Error(errorMessage(body, "No se pudo guardar el producto."));
  }
  return body.product;
}

export async function updateProduct(
  id: string,
  revision: number,
  patch: PatchProductRequest,
): Promise<Product> {
  const response = await fetch(productEndpoint(id), {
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
    throw new Error(errorMessage(body, "No se pudo actualizar el producto."));
  }
  return body.product;
}
