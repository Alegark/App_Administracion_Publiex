// @vitest-environment happy-dom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Quote } from "@publiex/api-contract";

import { listProductMedia } from "../products/product-media-api";
import { QuoteReferenceImages } from "./QuoteReferenceImages";

vi.mock("../products/product-media-api", () => ({
  listProductMedia: vi.fn(),
  productMediaContentUrl: vi.fn(
    (productId: string, mediaId: string) => `/private/products/${productId}/media/${mediaId}`,
  ),
}));

const items = [
  {
    product_id: "product-1",
    product_name_snapshot: "Cartel de bienvenida",
    is_custom: false,
  },
] as unknown as readonly Quote["items"][number][];

describe("QuoteReferenceImages", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("carga media lista y notifica la selección sin incluir media pendiente", async () => {
    vi.mocked(listProductMedia).mockResolvedValue([
      {
        product_id: "product-1",
        media_id: "media-ready",
        sort_order: 0,
        is_cover: true,
        alt_text: "Cartel",
        media: {
          id: "media-ready",
          r2_key: "private",
          bucket_scope: "staging-private",
          mime_type: "image/png",
          size_bytes: 1024,
          width: 640,
          height: 480,
          checksum_sha256: "a".repeat(64),
          original_filename: "cartel.png",
          status: "ready",
          created_by: "owner",
          created_at: "2026-08-31T00:00:00.000Z",
          updated_at: "2026-08-31T00:00:00.000Z",
          deleted_at: null,
        },
      },
      {
        product_id: "product-1",
        media_id: "media-pending",
        sort_order: 1,
        is_cover: false,
        alt_text: null,
        media: {
          id: "media-pending",
          r2_key: "private",
          bucket_scope: "staging-private",
          mime_type: "image/png",
          size_bytes: 1024,
          width: 640,
          height: 480,
          checksum_sha256: "b".repeat(64),
          original_filename: "pending.png",
          status: "pending_delete",
          created_by: "owner",
          created_at: "2026-08-31T00:00:00.000Z",
          updated_at: "2026-08-31T00:00:00.000Z",
          deleted_at: "2026-08-31T00:00:00.000Z",
        },
      },
    ]);
    const onSelectionChange = vi.fn();
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QuoteReferenceImages
          open
          items={items}
          selected={[]}
          onSelectionChange={onSelectionChange}
        />,
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.textContent).toContain("Cartel de bienvenida · cartel.png");
    expect(container.textContent).not.toContain("pending.png");
    const checkbox = container.querySelector('input[type="checkbox"]') as HTMLInputElement;
    expect(checkbox).toBeTruthy();
    await act(async () => {
      checkbox.click();
      await Promise.resolve();
    });
    expect(onSelectionChange).toHaveBeenCalledWith([
      expect.objectContaining({
        key: "product-1:media-ready",
        url: "/private/products/product-1/media/media-ready",
      }),
    ]);

    await act(async () => root.unmount());
    container.remove();
  });
});
