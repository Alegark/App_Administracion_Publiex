import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildBatchPlan } from "./create-batch-plan.mjs";

const source = {
  provider: "supabase",
  project_id: "fixture-project",
  captured_at_utc: "2026-08-13T18:27:49.000Z",
};

const storageObjects = [
  {
    bucket_id: "products",
    name: "catalog-products/z.png",
    metadata: { size: 20, mimetype: "image/png", eTag: "z-etag" },
  },
  {
    bucket_id: "products",
    name: "catalog-products/a.png",
    metadata: { size: 10, mimetype: "image/png", eTag: "a-etag" },
  },
  {
    bucket_id: "banners",
    name: "catalog-banners/home.jpg",
    metadata: { size: 30, mimetype: "image/jpeg", eTag: "home-etag" },
  },
];

const mapping = {
  objects: [
    {
      bucket_id: "products",
      name: "catalog-products/z.png",
      r2_key: "products/product-z/media-z/image.png",
      checksum_sha256: "c".repeat(64),
    },
    {
      bucket_id: "products",
      name: "catalog-products/a.png",
      r2_key: "products/product-a/media-a/image.png",
      checksum_sha256: "a".repeat(64),
    },
    {
      bucket_id: "banners",
      name: "catalog-banners/home.jpg",
      r2_key: "banners/banner-home/media-home/image.jpg",
      checksum_sha256: "b".repeat(64),
    },
  ],
};

describe("create-batch-plan", () => {
  it("ordena operaciones, limita el lote y conserva metadatos esperados", () => {
    const plan = buildBatchPlan({
      storageObjects,
      mapping,
      source,
      bucketScope: "staging-private",
      limit: 2,
    });

    assert.equal(plan.mode, "plan-only");
    assert.equal(plan.writes_remote, false);
    assert.equal(plan.requires_operational_approval, true);
    assert.deepEqual(plan.batch, {
      requested_limit: 2,
      mapping_candidates: 3,
      operations: 2,
      remaining_candidates: 1,
    });
    assert.deepEqual(
      plan.operations.map(({ source: item }) => `${item.bucket_id}/${item.name}`),
      ["banners/catalog-banners/home.jpg", "products/catalog-products/a.png"],
    );
    assert.equal(plan.operations[0].expected.size_bytes, 30);
    assert.equal(plan.operations[1].expected.checksum_sha256, "a".repeat(64));
  });

  it("permite filtrar el bucket sin alterar el orden determinista", () => {
    const plan = buildBatchPlan({
      storageObjects,
      mapping,
      source,
      bucketScope: "staging-private",
      bucket: "products",
      limit: 25,
    });

    assert.equal(plan.batch.mapping_candidates, 2);
    assert.equal(plan.batch.remaining_candidates, 0);
    assert.deepEqual(
      plan.operations.map(({ destination }) => destination.r2_key),
      ["products/product-a/media-a/image.png", "products/product-z/media-z/image.png"],
    );
  });

  it("rechaza alcance de producción, claves inseguras y mappings sin checksum", () => {
    assert.throws(
      () => buildBatchPlan({ storageObjects, mapping, source, bucketScope: "production-private" }),
      /solo puede apuntar a un scope de staging/,
    );
    assert.throws(
      () =>
        buildBatchPlan({
          storageObjects,
          mapping: {
            objects: [
              {
                ...mapping.objects[0],
                r2_key: "products/../private.png",
              },
            ],
          },
          source,
          bucketScope: "staging-private",
        }),
      /clave relativa segura/,
    );
    assert.throws(
      () =>
        buildBatchPlan({
          storageObjects,
          mapping: { objects: [{ ...mapping.objects[0], checksum_sha256: "" }] },
          source,
          bucketScope: "staging-private",
        }),
      /no vacío/,
    );
  });
});
