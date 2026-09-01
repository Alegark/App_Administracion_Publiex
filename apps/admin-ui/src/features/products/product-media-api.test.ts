import { afterEach, describe, expect, it, vi } from "vitest";

import type { ProductMedia } from "@publiex/api-contract";

import {
  deleteProductMedia,
  listProductMedia,
  ProductMediaUpdateError,
  reorderProductMedia,
  setProductMediaCover,
  uploadProductMedia,
  updateProductMediaAltText,
} from "./product-media-api";

const media: ProductMedia = {
  product_id: "product-1",
  media_id: "media-1",
  sort_order: 0,
  is_cover: true,
  alt_text: "Vista frontal",
  media: {
    id: "media-1",
    r2_key: "products/product-1/media-1.webp",
    bucket_scope: "staging",
    mime_type: "image/webp",
    size_bytes: 1024,
    width: 800,
    height: 600,
    checksum_sha256: "a".repeat(64),
    original_filename: "media-1.webp",
    status: "ready",
    created_by: "owner",
    created_at: "2026-08-20T00:00:00.000Z",
    updated_at: "2026-08-20T00:00:00.000Z",
    deleted_at: null,
  },
};

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

afterEach(() => vi.restoreAllMocks());

describe("product media API client", () => {
  it("lista y ejecuta las mutaciones con rutas e idempotencia", async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(() => Promise.resolve(response({ media: [media], request_id: "r" })));
    vi.stubGlobal("fetch", fetchMock);

    await expect(listProductMedia("product / 1")).resolves.toEqual([media]);
    await expect(reorderProductMedia("product-1", ["media-1"])).resolves.toEqual([media]);
    await expect(setProductMediaCover("product-1", "media-1")).resolves.toEqual([media]);
    await expect(
      updateProductMediaAltText("product-1", "media-1", "Vista frontal"),
    ).resolves.toEqual([media]);
    await expect(deleteProductMedia("product-1", "media-1")).resolves.toEqual([media]);

    const [listUrl, listInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(listUrl).toBe("/api/v1/products/product%20%2F%201/media");
    expect(new Headers(listInit.headers).get("accept")).toBe("application/json");
    const [, reorderInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    const [, coverInit] = fetchMock.mock.calls[2] as [string, RequestInit];
    const [, altInit] = fetchMock.mock.calls[3] as [string, RequestInit];
    const [, deleteInit] = fetchMock.mock.calls[4] as [string, RequestInit];
    for (const init of [reorderInit, coverInit, altInit, deleteInit]) {
      expect(new Headers(init.headers).get("idempotency-key")).toMatch(/^[0-9a-f-]{36}$/i);
    }
    expect(JSON.parse(String(altInit.body))).toEqual({ alt_text: "Vista frontal" });
    expect(new Headers(deleteInit.headers).get("content-type")).toBeNull();
  });

  it("expone el código de error remoto y valida ALT antes de llamar al Worker", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        response({ error: { code: "REVISION_CONFLICT", message: "Cambio concurrente." } }, 409),
      );
    vi.stubGlobal("fetch", fetchMock);

    const error = await reorderProductMedia("product-1", ["media-1"]).catch(
      (requestError: unknown) => requestError,
    );
    expect(error).toBeInstanceOf(ProductMediaUpdateError);
    expect(error).toMatchObject({ status: 409, code: "REVISION_CONFLICT" });

    await expect(
      updateProductMediaAltText("product-1", "media-1", "x".repeat(1001)),
    ).rejects.toMatchObject({
      status: 400,
      code: "VALIDATION_ERROR",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("envía la imagen como multipart con idempotencia y sin fijar content-type", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(response({ media: [media], request_id: "upload-1" }));
    vi.stubGlobal("fetch", fetchMock);
    const file = new File([new Uint8Array([1, 2, 3])], "foto.png", { type: "image/png" });

    await expect(uploadProductMedia("product-1", file, "Frontal")).resolves.toEqual([media]);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/products/product-1/media");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("idempotency-key")).toMatch(/^[0-9a-f-]{36}$/i);
    expect(new Headers(init.headers).get("content-type")).toBeNull();
    expect(init.body).toBeInstanceOf(FormData);
    expect((init.body as FormData).get("file")).toMatchObject({
      name: "foto.png",
      type: "image/png",
      size: 3,
    });
    expect((init.body as FormData).get("alt_text")).toBe("Frontal");
  });
});
