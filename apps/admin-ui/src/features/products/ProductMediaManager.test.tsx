import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { ProductMedia } from "@publiex/api-contract";

import { ProductMediaPreview } from "./ProductMediaManager";

const media: ProductMedia = {
  product_id: "product / 1",
  media_id: "media / 1",
  sort_order: 0,
  is_cover: true,
  alt_text: "Vista frontal del producto",
  media: {
    id: "media / 1",
    r2_key: "products/private/object.png",
    bucket_scope: "private",
    mime_type: "image/png",
    size_bytes: 4,
    width: 1,
    height: 1,
    checksum_sha256: "a".repeat(64),
    original_filename: "foto.png",
    status: "ready",
    created_by: "owner",
    created_at: "2026-08-30T00:00:00.000Z",
    updated_at: "2026-08-30T00:00:00.000Z",
    deleted_at: null,
  },
};

describe("ProductMediaPreview", () => {
  it("renderiza la imagen privada con ALT y carga diferida", () => {
    const html = renderToStaticMarkup(<ProductMediaPreview productId="product / 1" item={media} />);

    expect(html).toContain(
      'src="/api/v1/products/product%20%2F%201/media/media%20%2F%201/content"',
    );
    expect(html).toContain('alt="Vista frontal del producto"');
    expect(html).toContain('loading="lazy"');
    expect(html).not.toContain("products/private/object.png");
  });
});
