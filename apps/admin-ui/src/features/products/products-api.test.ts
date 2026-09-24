import { afterEach, describe, expect, it, vi } from "vitest";

import type { Product, ProductSummary } from "@publiex/api-contract";

import {
  createProduct,
  getProduct,
  listProductKeywordSuggestions,
  listProducts,
  ProductUpdateError,
  updateProduct,
} from "./products-api";

const summary: ProductSummary = {
  id: "product-1",
  category_id: "category-1",
  name: "Cartelera",
  slug: "cartelera",
  base_price_minor_usd: 0,
  is_active: true,
  is_web_visible: false,
  web_available_quantity: 0,
  revision: 1,
  created_at: "2026-08-20T00:00:00.000Z",
  updated_at: "2026-08-20T00:00:00.000Z",
  variant_count: 0,
};

const product: Product = {
  id: summary.id,
  category_id: summary.category_id,
  name: summary.name,
  slug: summary.slug,
  base_price_minor_usd: summary.base_price_minor_usd,
  is_active: summary.is_active,
  is_web_visible: summary.is_web_visible,
  web_available_quantity: summary.web_available_quantity,
  revision: summary.revision,
  created_at: summary.created_at,
  updated_at: summary.updated_at,
  legacy_id: null,
  description: null,
  lead_time_min_days: null,
  lead_time_max_days: null,
  lead_time_basis: "unspecified",
  lead_time_note: null,
  variants: [],
  quantity_discounts: [],
  keywords: [],
};

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

afterEach(() => vi.restoreAllMocks());

describe("products API client", () => {
  it("lista con filtros paginados y valida el resumen", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        response({ products: [summary], total: 1, limit: 10, offset: 20, request_id: "r" }),
      )
      .mockResolvedValueOnce(
        response({ products: [summary], total: 1, limit: 50, offset: 0, request_id: "r2" }),
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      listProducts({
        q: "Cartelera",
        category_id: "category-1",
        is_active: true,
        is_web_visible: false,
        limit: 10,
        offset: 20,
      }),
    ).resolves.toEqual({ products: [summary], total: 1 });
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/v1/products?q=Cartelera&category_id=category-1&is_active=true&is_web_visible=false&limit=10&offset=20",
    );
    await expect(listProducts({ web_availability: "made_to_order" })).resolves.toEqual({
      products: [summary],
      total: 1,
    });
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      "/api/v1/products?web_availability=made_to_order&limit=50&offset=0",
    );
  });

  it("envía idempotencia e If-Match y rechaza respuestas inválidas", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ product, request_id: "r1" }, 201))
      .mockResolvedValueOnce(response({ product, request_id: "r2" }))
      .mockResolvedValueOnce(response({ product, request_id: "r3" }))
      .mockResolvedValueOnce(response({ nope: true }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      createProduct({ name: "Cartelera", category_id: "category-1", base_price_minor_usd: 0 }),
    ).resolves.toEqual(product);
    await expect(getProduct("product / 1")).resolves.toEqual(product);
    await expect(
      updateProduct(product.id, product.revision, { is_web_visible: true }),
    ).resolves.toEqual(product);
    await expect(listProducts()).rejects.toThrow("cargar los productos");

    const [, createInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(new Headers(createInit.headers).get("idempotency-key")).toMatch(/^[0-9a-f-]{36}$/i);
    const [getUrl] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(getUrl).toBe("/api/v1/products/product%20%2F%201");
    const [updateUrl, updateInit] = fetchMock.mock.calls[2] as [string, RequestInit];
    expect(updateUrl).toBe("/api/v1/products/product-1");
    expect(new Headers(updateInit.headers).get("if-match")).toBe('"1"');
  });

  it("reporta el estado y el código del error al actualizar", async () => {
    const conflict = new Response(
      JSON.stringify({
        error: { code: "REVISION_CONFLICT", message: "Conflicto de revisión.", request_id: "r" },
      }),
      { status: 409, headers: { "content-type": "application/json" } },
    );
    const fetchMock = vi.fn().mockResolvedValue(conflict);
    vi.stubGlobal("fetch", fetchMock);

    const error = await updateProduct(product.id, 1, { is_web_visible: true }).catch(
      (updateError: unknown) => updateError,
    );
    expect(error).toBeInstanceOf(ProductUpdateError);
    expect(error).toMatchObject({ status: 409, code: "REVISION_CONFLICT" });
    expect((error as ProductUpdateError).message).toContain("actualizar el producto");
  });

  it("busca palabras clave reutilizables con una consulta mínima", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      response({
        keywords: [{ value: "Reparación", normalized_value: "reparacion", usage_count: 3 }],
        request_id: "keywords-1",
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(listProductKeywordSuggestions("repa", 8)).resolves.toEqual([
      { value: "Reparación", normalized_value: "reparacion", usage_count: 3 },
    ]);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/products/keywords?q=repa&limit=8");
  });
});
