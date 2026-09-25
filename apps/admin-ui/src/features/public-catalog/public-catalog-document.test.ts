// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";

import type { CatalogProductDetail, CatalogProductSummary } from "@publiex/api-contract";

import {
  applyCatalogDocument,
  catalogListingDocument,
  catalogProductDocument,
  CATALOG_LISTING_DESCRIPTION,
  CATALOG_LISTING_TITLE,
} from "./public-catalog-document";

const summary: CatalogProductSummary = {
  id: "product-1",
  category_id: "category-1",
  category_name: "Señalética",
  category_slug: "senaletica",
  name: "Hablador",
  slug: "hablador",
  base_price_minor_usd: 1500,
  web_available_quantity: 4,
  lead_time_min_days: 2,
  lead_time_max_days: 4,
  lead_time_basis: "calendar_days",
  lead_time_note: null,
  variant_count: 1,
  cover_image_url: null,
};

const product: CatalogProductDetail = {
  ...summary,
  description: "Descripción pública",
  variants: [],
  quantity_discounts: [],
  images: [
    {
      id: "image-1",
      alt_text: "Portada",
      position: 0,
      is_cover: true,
      url: "https://cdn.example/hablador.webp",
    },
  ],
};

describe("public-catalog-document", () => {
  afterEach(() => {
    document.head.querySelectorAll("[data-publiex-catalog]").forEach((node) => node.remove());
    document.getElementById("publiex-catalog-jsonld")?.remove();
    document.title = "";
  });

  it("describe el listado con canónico e ItemList", () => {
    const head = catalogListingDocument([summary], "https://www.publiexmaracaibo.com");

    expect(head.title).toBe(CATALOG_LISTING_TITLE);
    expect(head.description).toBe(CATALOG_LISTING_DESCRIPTION);
    expect(head.canonical).toBe("https://www.publiexmaracaibo.com/catalog");
    expect(head.jsonLd).toMatchObject({
      "@type": "ItemList",
      itemListElement: [
        {
          position: 1,
          name: "Hablador",
          url: "https://www.publiexmaracaibo.com/catalog/producto/hablador",
        },
      ],
    });
  });

  it("describe el producto con oferta en USD y limpia la cabecera al salir", () => {
    const head = catalogProductDocument(
      { ...product, web_available_quantity: 0 },
      "https://www.publiexmaracaibo.com",
    );
    const cleanup = applyCatalogDocument(head);

    expect(document.title).toBe("Hablador | Publiex Maracaibo");
    expect(document.head.querySelector('meta[name="description"]')?.getAttribute("content")).toBe(
      "Descripción pública",
    );
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(
      "https://www.publiexmaracaibo.com/catalog/producto/hablador",
    );
    expect(document.head.querySelector('meta[property="og:image"]')?.getAttribute("content")).toBe(
      "https://cdn.example/hablador.webp",
    );
    expect(document.getElementById("publiex-catalog-jsonld")?.textContent).toContain("OutOfStock");
    expect(document.getElementById("publiex-catalog-jsonld")?.textContent).toContain("15.00");

    cleanup();
    expect(document.head.querySelector("[data-publiex-catalog]")).toBeNull();
    expect(document.getElementById("publiex-catalog-jsonld")).toBeNull();
  });
});
