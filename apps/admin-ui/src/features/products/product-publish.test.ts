import { afterEach, describe, expect, it, vi } from "vitest";

import type { Product, ProductSummary } from "@publiex/api-contract";

import {
  availabilityLabel,
  classifyPublishFailure,
  toggleProductWebVisibility,
  toProductSummary,
} from "./product-publish";
import { listProducts, ProductUpdateError, updateProduct } from "./products-api";

const product: Product = {
  id: "product-1",
  legacy_id: null,
  category_id: "category-1",
  name: "Cartelera",
  slug: "cartelera",
  description: null,
  base_price_minor_usd: 0,
  lead_time_min_days: null,
  lead_time_max_days: null,
  lead_time_basis: "unspecified",
  lead_time_note: null,
  is_active: true,
  is_web_visible: false,
  web_available_quantity: null,
  revision: 2,
  created_at: "2026-08-21T00:00:00.000Z",
  updated_at: "2026-08-21T01:00:00.000Z",
  variants: [
    {
      id: "variant-1",
      product_id: "product-1",
      sort_order: 0,
      name: "Pega",
      price_minor_usd: 0,
      measurements_text: null,
      acrylic_thickness_mm: null,
      acrylic_color: null,
      is_active: true,
    },
  ],
  quantity_discounts: [],
  keywords: [],
};

describe("availabilityLabel", () => {
  it("presenta null y cero como por encargo y el resto como unidades", () => {
    expect(availabilityLabel(null)).toBe("Por encargo");
    expect(availabilityLabel(0)).toBe("Por encargo");
    expect(availabilityLabel(1)).toBe("1 disponible");
    expect(availabilityLabel(12)).toBe("12 disponibles");
  });
});

describe("toProductSummary", () => {
  it("reduce un producto completo al resumen de lista con variant_count", () => {
    const summary = toProductSummary({ ...product, is_web_visible: true });
    expect(summary).toEqual({
      id: "product-1",
      category_id: "category-1",
      name: "Cartelera",
      slug: "cartelera",
      base_price_minor_usd: 0,
      is_active: true,
      is_web_visible: true,
      web_available_quantity: null,
      revision: 2,
      created_at: "2026-08-21T00:00:00.000Z",
      updated_at: "2026-08-21T01:00:00.000Z",
      variant_count: 1,
    });
  });
});

describe("classifyPublishFailure", () => {
  it("reconoce conflicto de revisión y trata el resto como error genérico", () => {
    expect(classifyPublishFailure(new ProductUpdateError(409, "REVISION_CONFLICT"))).toBe(
      "conflict",
    );
    expect(classifyPublishFailure(new ProductUpdateError(409, "IDEMPOTENCY_CONFLICT"))).toBe(
      "error",
    );
    expect(classifyPublishFailure(new ProductUpdateError(428, "PRECONDITION_REQUIRED"))).toBe(
      "error",
    );
    expect(classifyPublishFailure(new Error("network"))).toBe("error");
  });
});

function summaryOf(productFixture: Product, overrides: Partial<ProductSummary>): ProductSummary {
  return { ...toProductSummary(productFixture), ...overrides };
}

describe("toggleProductWebVisibility", () => {
  afterEach(() => vi.unstubAllGlobals());

  function json(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    });
  }

  it("publica con PATCH If-Match, reemplaza el resumen y avisa éxito", async () => {
    const published = { ...product, is_web_visible: true, revision: 3 };
    const fetchMock = vi.fn().mockResolvedValueOnce(json({ product: published, request_id: "r1" }));
    vi.stubGlobal("fetch", fetchMock);
    const replace = vi.fn();
    const notify = vi.fn();
    const reload = vi.fn();

    await toggleProductWebVisibility(summaryOf(product, {}), true, {
      update: updateProduct,
      reload,
      replace,
      notify,
    });

    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith(toProductSummary(published));
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith("“Cartelera” ahora se muestra en la web.", "success");
    expect(reload).not.toHaveBeenCalled();

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/products/product-1");
    expect(init.method).toBe("PATCH");
    expect(new Headers(init.headers).get("if-match")).toBe('"2"');
    expect(init.body).toBe(JSON.stringify({ is_web_visible: true }));
  });

  it("oculta con mensaje de éxito sin recargar la lista", async () => {
    const hidden = { ...product, is_web_visible: false };
    const fetchMock = vi.fn().mockResolvedValueOnce(json({ product: hidden, request_id: "r1" }));
    vi.stubGlobal("fetch", fetchMock);
    const replace = vi.fn();
    const notify = vi.fn();
    const reload = vi.fn();

    await toggleProductWebVisibility(summaryOf(product, { revision: 7 }), false, {
      update: updateProduct,
      reload,
      replace,
      notify,
    });

    expect(new Headers((fetchMock.mock.calls[0]?.[1] as RequestInit).headers).get("if-match")).toBe(
      '"7"',
    );
    expect(notify).toHaveBeenCalledWith("“Cartelera” se ocultó de la web.", "success");
    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith(toProductSummary(hidden));
    expect(reload).not.toHaveBeenCalled();
  });

  it("en conflicto avisa, recarga la lista y no reemplaza la fila", async () => {
    const conflict = json(
      { error: { code: "REVISION_CONFLICT", message: "Conflicto.", request_id: "r" } },
      409,
    );
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(conflict)
      .mockResolvedValueOnce(
        json({ products: [], total: 0, limit: 12, offset: 0, request_id: "r2" }, 200),
      );
    vi.stubGlobal("fetch", fetchMock);
    const replace = vi.fn();
    const notify = vi.fn();
    const reload = vi.fn(() => listProducts({ limit: 12, offset: 0 }));

    await toggleProductWebVisibility(summaryOf(product, {}), true, {
      update: updateProduct,
      reload,
      replace,
      notify,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]?.[0]).toBe("/api/v1/products?limit=12&offset=0");
    expect(notify).toHaveBeenCalledWith(
      "“Cartelera” cambió en el servidor mientras se actualizaba. Se recargó la lista.",
      "warning",
    );
    expect(replace).not.toHaveBeenCalled();
  });

  it("ante error genérico avisa peligro sin reemplazar ni recargar", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(json({ error: { code: "INTERNAL", request_id: "r" } }, 500));
    vi.stubGlobal("fetch", fetchMock);
    const replace = vi.fn();
    const notify = vi.fn();
    const reload = vi.fn();

    await toggleProductWebVisibility(summaryOf(product, {}), false, {
      update: updateProduct,
      reload,
      replace,
      notify,
    });

    expect(notify).toHaveBeenCalledWith(
      "No se pudo actualizar la visibilidad de “Cartelera”.",
      "danger",
    );
    expect(replace).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });
});
