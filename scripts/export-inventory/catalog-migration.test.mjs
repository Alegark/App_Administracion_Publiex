import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildCatalogImport, legacyCentimetersToMicrometers } from "./catalog-migration.mjs";

describe("conversion del catalogo legacy", () => {
  it("convierte centimetros decimales a micrometros exactos", () => {
    assert.equal(legacyCentimetersToMicrometers(0.2), 2000);
    assert.equal(legacyCentimetersToMicrometers(0.27), 2700);
  });

  it("rechaza espesores legacy negativos o con precision no representable", () => {
    assert.throws(() => legacyCentimetersToMicrometers(-0.1));
    assert.throws(() => legacyCentimetersToMicrometers(0.27111));
  });

  it("construye filas deterministas, conserva stock y exige un solo banner", () => {
    const imported = buildCatalogImport(
      {
        captured_at_utc: "2026-09-08T00:00:00.000Z",
        categories: [{ id: 1, name: "Carteleras", slug: "carteleras", created_at: "2026-09-01" }],
        products: [
          {
            id: 24,
            name: "Reparacion de cubos",
            slug: "reparacion-de-cubos",
            category_id: 1,
            base_price: "10.00",
            description: "Servicio",
            delivery_time: "3-5 dias",
            stock_quantity: 0,
            sizes: [{ name: "Lateral", price: 20, acrylicThicknessCm: 0.27 }],
            keywords: ["Cubos", "cubos"],
            discount_tiers: [],
            created_at: "2026-09-01",
            updated_at: "2026-09-02",
          },
        ],
        banners: [{ id: 2, product_id: 24, position: 0, created_at: "2026-09-02" }],
        exchangeRates: [{ key: "default", usd_to_bs: "950.0000", updated_at: "2026-09-03" }],
      },
      {
        objects: [
          {
            bucket_id: "products",
            name: "catalog-products/product.jpg",
            product_legacy_id: 24,
            sort_order: 0,
            size_bytes: 100,
            mime_type: "image/jpeg",
            checksum_sha256: "a".repeat(64),
            relative_local_path: "products/product.jpg",
            width: 1200,
            height: 900,
          },
          {
            bucket_id: "banners",
            name: "catalog-banners/banner.jpg",
            banner_legacy_id: 2,
            product_legacy_id: 24,
            sort_order: 0,
            size_bytes: 200,
            mime_type: "image/jpeg",
            checksum_sha256: "b".repeat(64),
            relative_local_path: "banners/banner.jpg",
            width: 1600,
            height: 600,
          },
        ],
      },
      { nowIso: "2026-09-08T00:00:00.000Z" },
    );

    assert.deepEqual(imported.counts, {
      categories: 1,
      products: 1,
      variants: 1,
      keywords: 1,
      keywords_source: 2,
      keyword_collisions: 1,
      discounts: 0,
      product_media: 1,
      banners: 1,
      banner_media: 1,
      media: 2,
      media_bytes: 300,
    });
    assert.equal(imported.variants[0].acrylic_thickness_micrometers, 2700);
    assert.equal(imported.variants[0].acrylic_thickness_mm, null);
    assert.deepEqual(imported.warnings.keyword_collisions[0], {
      product_legacy_id: 24,
      product_slug: "reparacion-de-cubos",
      normalized_value: "cubos",
      retained_value: "Cubos",
      retained_sort_order: 1,
      skipped_value: "cubos",
      skipped_sort_order: 2,
    });
    assert.equal(imported.products[0].web_available_quantity, 0);
    assert.equal(imported.products[0].is_web_visible, 0);
    assert.equal(imported.exchange_rate.ves_minor_per_usd, 95000);
    assert.equal(imported.banners[0].media_id !== null, true);
    assert.equal(
      imported.media_mapping.every((entry) => entry.r2_key.includes("migration-20260908")),
      true,
    );
  });
});
