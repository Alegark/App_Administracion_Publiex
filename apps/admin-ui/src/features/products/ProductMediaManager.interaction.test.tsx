// @vitest-environment happy-dom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type { ProductMedia } from "@publiex/api-contract";
import { ToastProvider } from "@publiex/ui";

import { deleteProductMedia, listProductMedia } from "./product-media-api";
import { ProductMediaManager } from "./ProductMediaManager";

vi.mock("./product-media-api", () => ({
  deleteProductMedia: vi.fn(),
  listProductMedia: vi.fn(),
  productMediaContentUrl: (productId: string, mediaId: string) =>
    `/api/v1/products/${encodeURIComponent(productId)}/media/${encodeURIComponent(mediaId)}/content`,
  ProductMediaUpdateError: class ProductMediaUpdateError extends Error {
    readonly code = "REVISION_CONFLICT";
  },
  reorderProductMedia: vi.fn(),
  setProductMediaCover: vi.fn(),
  uploadProductMedia: vi.fn(),
  updateProductMediaAltText: vi.fn(),
}));

const media: ProductMedia = {
  product_id: "product-1",
  media_id: "media-1",
  sort_order: 0,
  is_cover: true,
  alt_text: "Portada del producto",
  media: {
    id: "media-1",
    r2_key: "private/product-1/media-1.webp",
    bucket_scope: "private",
    mime_type: "image/webp",
    size_bytes: 100,
    width: 400,
    height: 300,
    checksum_sha256: "a".repeat(64),
    original_filename: "portada.webp",
    status: "ready",
    created_by: "owner",
    created_at: "2026-08-30T00:00:00.000Z",
    updated_at: "2026-08-30T00:00:00.000Z",
    deleted_at: null,
  },
};

const reactGlobal = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };

beforeAll(() => {
  reactGlobal.IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("ProductMediaManager", () => {
  it("usa confirmación propia de la aplicación y no window.confirm", async () => {
    vi.mocked(listProductMedia).mockResolvedValue([media]);
    vi.mocked(deleteProductMedia).mockResolvedValue([]);
    const nativeConfirm = vi.fn();
    vi.stubGlobal("confirm", nativeConfirm);
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <ToastProvider>
          <ProductMediaManager productId="product-1" readOnly={false} />
        </ToastProvider>,
      );
    });
    await act(async () => undefined);

    const removeButton = [...container.querySelectorAll("button")].find(
      (button) => button.textContent?.trim() === "Eliminar",
    );
    expect(removeButton).toBeDefined();

    await act(async () => removeButton?.click());
    expect(container.querySelector('[role="dialog"]')?.textContent).toContain("portada.webp");
    expect(nativeConfirm).not.toHaveBeenCalled();

    const cancelButton = [...container.querySelectorAll('[role="dialog"] button')].find(
      (button) => button.textContent?.trim() === "Cancelar",
    ) as HTMLButtonElement | undefined;
    await act(async () => cancelButton?.click());
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(deleteProductMedia).not.toHaveBeenCalled();

    await act(async () => removeButton?.click());
    const confirmButton = [...container.querySelectorAll('[role="dialog"] button')].find(
      (button) => button.textContent?.trim() === "Eliminar imagen",
    ) as HTMLButtonElement | undefined;
    await act(async () => confirmButton?.click());
    await act(async () => undefined);
    expect(deleteProductMedia).toHaveBeenCalledWith("product-1", "media-1");

    root.unmount();
    container.remove();
  });
});
