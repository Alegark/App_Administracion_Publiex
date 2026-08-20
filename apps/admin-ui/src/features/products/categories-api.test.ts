import { afterEach, describe, expect, it, vi } from "vitest";

import type { Category } from "@publiex/api-contract";

import { createCategory, listCategories, updateCategory } from "./categories-api";

const category: Category = {
  id: "category-1",
  legacy_id: null,
  name: "Habladores",
  slug: "habladores",
  is_active: true,
  revision: 2,
  created_at: "2026-08-20T00:00:00.000Z",
  updated_at: "2026-08-20T00:00:00.000Z",
};

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

afterEach(() => vi.restoreAllMocks());

describe("categories API client", () => {
  it("lista categorias con respuesta estricta", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(response({ categories: [category], request_id: "r" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(listCategories()).resolves.toEqual([category]);
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/categories", {
      headers: { accept: "application/json" },
    });
  });

  it("crea y actualiza usando idempotencia y revision", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ category, request_id: "r1" }, 201))
      .mockResolvedValueOnce(response({ category, request_id: "r2" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(createCategory({ name: "Habladores" })).resolves.toEqual(category);
    await expect(
      updateCategory(category.id, category.revision, { is_active: false }),
    ).resolves.toEqual(category);

    const [createUrl, createInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(createUrl).toBe("/api/v1/categories");
    expect(createInit.method).toBe("POST");
    expect(new Headers(createInit.headers).get("idempotency-key")).toMatch(/^[0-9a-f-]{36}$/i);
    const [updateUrl, updateInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(updateUrl).toBe("/api/v1/categories/category-1");
    expect(updateInit.method).toBe("PATCH");
    expect(new Headers(updateInit.headers).get("if-match")).toBe('"2"');
  });
});
