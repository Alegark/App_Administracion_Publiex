import { describe, expect, it } from "vitest";

import {
  PRODUCTS_ENDPOINT,
  isCreateProductRequest,
  isPatchProductRequest,
  isProductListResponse,
  isProductResponse,
  normalizeProductKeyword,
  normalizeProductSlug,
  parseProductListQuery,
  productEndpoint,
} from "./index";

describe("contrato de productos", () => {
  it("expone rutas y normaliza slug y palabras clave", () => {
    expect(PRODUCTS_ENDPOINT).toBe("/api/v1/products");
    expect(productEndpoint("product / 1")).toBe("/api/v1/products/product%20%2F%201");
    expect(normalizeProductSlug(" Reparación de Cubos ")).toBe("reparacion-de-cubos");
    expect(normalizeProductKeyword("  Habladores  ")).toBe("habladores");
  });

  it("acepta precio cero y variantes con campos opcionales omitidos", () => {
    expect(
      isCreateProductRequest({
        category_id: "category-1",
        name: "Reparación de Cubos",
        base_price_minor_usd: 0,
        variants: [{ name: "Gratis", price_minor_usd: 0 }],
      }),
    ).toBe(true);
    expect(
      isCreateProductRequest({
        category_id: "category-1",
        name: "Producto",
        base_price_minor_usd: -1,
      }),
    ).toBe(false);
    expect(isPatchProductRequest({ is_web_visible: true })).toBe(true);
    expect(isPatchProductRequest({})).toBe(false);
  });

  it("valida filtros y respuestas completas", () => {
    expect(
      parseProductListQuery(
        new URLSearchParams(
          "q=%20cartelera%20&visibility=web&availability=encargo&limit=10&offset=20",
        ),
      ),
    ).toEqual({
      q: "cartelera",
      visibility: "web",
      availability: "encargo",
      limit: 10,
      offset: 20,
    });
    expect(parseProductListQuery(new URLSearchParams("visibility=unknown"))).toBeUndefined();

    const summary = {
      id: "product-1",
      legacy_id: null,
      category_id: "category-1",
      category_name: "Habladores",
      name: "Producto",
      slug: "producto",
      base_price_minor_usd: 0,
      is_active: true,
      is_web_visible: false,
      web_available_quantity: null,
      variant_count: 1,
      keyword_count: 1,
      quantity_discount_count: 0,
      revision: 1,
      created_at: "2026-08-20T00:00:00.000Z",
      updated_at: "2026-08-20T00:00:00.000Z",
    };
    const product = {
      ...summary,
      description: null,
      lead_time_min_days: null,
      lead_time_max_days: null,
      lead_time_basis: "unspecified",
      lead_time_note: null,
      variants: [
        {
          id: "variant-1",
          product_id: "product-1",
          sort_order: 0,
          name: "Gratis",
          price_minor_usd: 0,
          measurements_text: null,
          acrylic_thickness_mm: null,
          acrylic_color: null,
          is_active: true,
        },
      ],
      keywords: [
        {
          product_id: "product-1",
          sort_order: 0,
          value: "Producto",
          normalized_value: "producto",
        },
      ],
      quantity_discounts: [],
    };
    expect(isProductResponse({ product, request_id: "request-1" })).toBe(true);
    expect(
      isProductListResponse({
        products: [summary],
        total: 1,
        limit: 50,
        offset: 0,
        request_id: "request-1",
      }),
    ).toBe(true);
  });
});
