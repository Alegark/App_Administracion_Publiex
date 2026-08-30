import { afterEach, describe, expect, it, vi } from "vitest";

import {
  getPublicCatalogProduct,
  getPublicCatalogRate,
  listPublicCatalogBanners,
  listPublicCatalogCategories,
  listPublicCatalogProducts,
} from "./public-catalog-api";

const productSummary = {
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
  lead_time_note: "Entrega",
  variant_count: 1,
  cover_image_url: null,
} as const;

const banner = {
  id: "banner-1",
  title: "Soluciones para tu negocio",
  subtitle: "Hecho a tu medida",
  product_slug: "hablador",
  product_name: "Hablador",
  link_url: "/catalog/producto/hablador",
  position: 0,
  image_url: null,
} as const;

const productDetail = {
  id: productSummary.id,
  category_id: productSummary.category_id,
  category_name: productSummary.category_name,
  category_slug: productSummary.category_slug,
  name: productSummary.name,
  slug: productSummary.slug,
  base_price_minor_usd: productSummary.base_price_minor_usd,
  web_available_quantity: productSummary.web_available_quantity,
  lead_time_min_days: productSummary.lead_time_min_days,
  lead_time_max_days: productSummary.lead_time_max_days,
  lead_time_basis: productSummary.lead_time_basis,
  lead_time_note: productSummary.lead_time_note,
  description: "Descripción pública",
  variants: [
    {
      id: "variant-1",
      name: "Estándar",
      price_minor_usd: 1500,
      measurements_text: "20 x 30 cm",
      acrylic_thickness_mm: 3,
      acrylic_color: "Transparente",
    },
  ],
  quantity_discounts: [],
  images: [],
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("public-catalog-api", () => {
  it("construye la consulta pública y valida la respuesta", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      expect(url).toContain("/api/v1/catalog/products?");
      expect(url).toContain("q=hablador+de+pared");
      expect(url).toContain("category=carteleras");
      expect(url).toContain("limit=12");
      expect(url).toContain("offset=24");
      return new Response(
        JSON.stringify({
          products: [productSummary],
          total: 1,
          limit: 12,
          offset: 24,
          request_id: "request-1",
        }),
        { status: 200 },
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      listPublicCatalogProducts({
        q: "hablador de pared",
        category: "carteleras",
        limit: 12,
        offset: 24,
      }),
    ).resolves.toMatchObject({ products: [productSummary], total: 1 });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("lee categorías, detalle y tasa con allowlist del contrato", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/categories")) {
        return new Response(
          JSON.stringify({
            categories: [{ id: "category-1", name: "Carteleras", slug: "carteleras" }],
            request_id: "request-1",
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/exchange-rate")) {
        return new Response(
          JSON.stringify({
            rate: { ves_minor_per_usd: 10050, effective_at: "2026-08-28T00:00:00.000Z" },
            request_id: "request-2",
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ product: productDetail, request_id: "request-3" }), {
        status: 200,
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(listPublicCatalogCategories()).resolves.toEqual([
      { id: "category-1", name: "Carteleras", slug: "carteleras" },
    ]);
    await expect(getPublicCatalogProduct("hablador")).resolves.toMatchObject({
      slug: "hablador",
      variants: [{ id: "variant-1" }],
    });
    await expect(getPublicCatalogRate()).resolves.toEqual({
      ves_minor_per_usd: 10050,
      effective_at: "2026-08-28T00:00:00.000Z",
    });
  });

  it("lee promociones públicas sin exponer metadatos administrativos", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toBe("/api/v1/catalog/banners");
      return new Response(JSON.stringify({ banners: [banner], request_id: "request-banner" }), {
        status: 200,
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(listPublicCatalogBanners()).resolves.toEqual([banner]);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("expone errores seguros para HTTP, contrato inválido y desconexión", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: { code: "SERVICE_UNAVAILABLE" } }), { status: 503 }),
      ),
    );
    await expect(listPublicCatalogCategories()).rejects.toMatchObject({
      status: 503,
      code: "SERVICE_UNAVAILABLE",
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ nope: true }), { status: 200 })),
    );
    await expect(getPublicCatalogRate()).rejects.toMatchObject({ status: 502 });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("network");
      }),
    );
    await expect(getPublicCatalogProduct("hablador")).rejects.toMatchObject({
      status: 0,
      code: "OFFLINE",
    });
  });
});
