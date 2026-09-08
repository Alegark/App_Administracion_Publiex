import { describe, expect, it } from "vitest";

import {
  CATALOG_BANNERS_ENDPOINT,
  CATALOG_CATEGORIES_ENDPOINT,
  CATALOG_EXCHANGE_RATE_ENDPOINT,
  CATALOG_PRODUCTS_ENDPOINT,
  isCatalogBannerListResponse,
  isCatalogCategoryListResponse,
  isCatalogExchangeRateResponse,
  isCatalogProductListResponse,
  isCatalogProductResponse,
  parseCatalogProductListQuery,
} from "./catalog-validators";

const product = {
  id: "product-1",
  category_id: "category-1",
  category_name: "Carteleras",
  category_slug: "carteleras",
  name: "Hablador",
  slug: "hablador",
  base_price_minor_usd: 1500,
  web_available_quantity: 4,
  lead_time_min_days: 2,
  lead_time_max_days: 4,
  lead_time_basis: "calendar_days",
  lead_time_note: "Entrega coordinada",
  variant_count: 1,
  cover_image_url: null,
};

const banner = {
  id: "banner-1",
  title: "Soluciones para tu negocio",
  subtitle: "Hecho a tu medida",
  product_slug: "hablador",
  product_name: "Hablador",
  link_url: "/catalog/producto/hablador",
  position: 0,
  image_url: null,
};

describe("catalog public contracts", () => {
  it("expone endpoints publicos y valida listados seguros", () => {
    expect(CATALOG_CATEGORIES_ENDPOINT).toBe("/api/v1/catalog/categories");
    expect(CATALOG_PRODUCTS_ENDPOINT).toBe("/api/v1/catalog/products");
    expect(CATALOG_EXCHANGE_RATE_ENDPOINT).toBe("/api/v1/catalog/exchange-rate");
    expect(CATALOG_BANNERS_ENDPOINT).toBe("/api/v1/catalog/banners");

    expect(
      isCatalogCategoryListResponse({
        categories: [{ id: "category-1", name: "Carteleras", slug: "carteleras" }],
        request_id: "request-1",
      }),
    ).toBe(true);
    expect(
      isCatalogProductListResponse({
        products: [product],
        total: 1,
        limit: 24,
        offset: 0,
        request_id: "request-1",
      }),
    ).toBe(true);
    expect(
      isCatalogProductListResponse({
        products: [{ ...product, is_active: true }],
        total: 1,
        limit: 24,
        offset: 0,
        request_id: "request-1",
      }),
    ).toBe(false);
    expect(isCatalogBannerListResponse({ banners: [banner], request_id: "request-1" })).toBe(true);
    expect(
      isCatalogBannerListResponse({
        banners: [{ ...banner, media_id: "internal-media" }],
        request_id: "request-1",
      }),
    ).toBe(false);
  });

  it("valida detalle, tasa y filtros estrictos", () => {
    const {
      variant_count: _variantCount,
      cover_image_url: _coverImageUrl,
      ...detailBase
    } = product;
    void _variantCount;
    void _coverImageUrl;
    expect(
      isCatalogProductResponse({
        product: {
          ...detailBase,
          description: "Hablador para interiores",
          variants: [
            {
              id: "variant-1",
              name: "Estandar",
              price_minor_usd: 1500,
              measurements_text: "20 x 30 cm",
              acrylic_thickness_mm: 2.7,
              acrylic_color: "Transparente",
            },
          ],
          quantity_discounts: [
            { id: "discount-1", minimum_quantity: 10, amount_off_minor_usd: 50 },
          ],
          images: [{ id: "media-1", alt_text: "Hablador", position: 0, is_cover: true, url: null }],
        },
        request_id: "request-1",
      }),
    ).toBe(true);
    expect(
      isCatalogProductResponse({
        product: {
          ...detailBase,
          variants: [
            {
              id: "variant-1",
              name: "Estandar",
              price_minor_usd: 1500,
              measurements_text: null,
              acrylic_thickness_mm: 2.7001,
              acrylic_color: null,
            },
          ],
          quantity_discounts: [],
          images: [],
        },
        request_id: "request-1",
      }),
    ).toBe(false);
    expect(
      isCatalogExchangeRateResponse({
        rate: { ves_minor_per_usd: 10050, effective_at: "2026-08-28T00:00:00.000Z" },
        request_id: "request-1",
      }),
    ).toBe(true);
    expect(
      parseCatalogProductListQuery(
        new URLSearchParams("q=hablador&category=carteleras&limit=12&offset=24"),
      ),
    ).toEqual({ q: "hablador", category: "carteleras", limit: 12, offset: 24 });
    expect(parseCatalogProductListQuery(new URLSearchParams("is_active=true"))).toBeUndefined();
    expect(parseCatalogProductListQuery(new URLSearchParams("limit=51"))).toBeUndefined();
    expect(parseCatalogProductListQuery(new URLSearchParams("category=!!!"))).toBeUndefined();
    expect(
      isCatalogBannerListResponse({
        banners: [{ ...banner, link_url: "http://inseguro.example" }],
        request_id: "request-1",
      }),
    ).toBe(false);
  });
});
