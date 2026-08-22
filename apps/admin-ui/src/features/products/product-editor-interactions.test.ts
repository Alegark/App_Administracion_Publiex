import { describe, expect, it, vi } from "vitest";

import type { Product } from "@publiex/api-contract";

import { getProduct, ProductUpdateError, updateProduct } from "./products-api";

const product: Product = {
  id: "product-1",
  legacy_id: null,
  category_id: "category-1",
  name: "Cartelera",
  slug: "cartelera",
  description: null,
  base_price_minor_usd: 1000,
  lead_time_min_days: null,
  lead_time_max_days: null,
  lead_time_basis: "unspecified",
  lead_time_note: null,
  is_active: true,
  is_web_visible: false,
  web_available_quantity: null,
  revision: 5,
  created_at: "2026-08-22T00:00:00.000Z",
  updated_at: "2026-08-22T00:00:00.000Z",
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

describe("ProductEditor save and conflict recovery contract", () => {
  it("keeps If-Match on the first save and reloads the current product before retry", async () => {
    const fresh = { ...product, revision: 6, name: "Cartelera actualizada" };
    const saved = { ...fresh, revision: 7, name: "Cartelera guardada" };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        response({ error: { code: "REVISION_CONFLICT", message: "Conflicto." } }, 409),
      )
      .mockResolvedValueOnce(response({ product: fresh, request_id: "reload-request" }))
      .mockResolvedValueOnce(response({ product: saved, request_id: "save-request" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      updateProduct(product.id, product.revision, { is_web_visible: true }),
    ).rejects.toBeInstanceOf(ProductUpdateError);
    const reloaded = await getProduct(product.id);
    await updateProduct(reloaded.id, reloaded.revision, { is_web_visible: true });

    const firstInit = fetchMock.mock.calls[0]?.[1] as RequestInit;
    const retryInit = fetchMock.mock.calls[2]?.[1] as RequestInit;
    expect(new Headers(firstInit.headers).get("if-match")).toBe('"5"');
    expect(new Headers(retryInit.headers).get("if-match")).toBe('"6"');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
