import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";

import { buildManifest, buildMissingReport, readSnapshot } from "./create-manifest.mjs";

const temporaryDirectories = [];

before(async () => {
  const directory = await mkdtemp(join(tmpdir(), "publiex-inventory-"));
  temporaryDirectories.push(directory);
  const files = {
    "categories.json": [{ id: 1, name: "Exhibidores", slug: "exhibidores" }],
    "products.json": [
      {
        id: 2,
        sizes: [{ name: "A", price: 0 }],
        images: [
          "https://example.supabase.co/storage/v1/object/public/products/catalog-products/cover.png",
          "https://example.invalid/image.png",
        ],
        keywords: ["exhibidor"],
        discount_tiers: [{ threshold: 10 }],
      },
    ],
    "banners.json": [{ id: 3, storage_path: "catalog-banners/banner.jpg" }],
    "exchange-rate.json": [{ id: 1, usd_to_bs: "1.0000" }],
    "storage-objects.json": [
      { bucket_id: "products", name: "catalog-products/cover.png" },
      { bucket_id: "products", name: "catalog-products/orphan.png" },
    ],
  };
  await Promise.all(
    Object.entries(files).map(([name, value]) =>
      writeFile(join(directory, name), `${JSON.stringify(value)}\n`, "utf8"),
    ),
  );
});

after(async () => {
  await Promise.all(
    temporaryDirectories.map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

describe("create-manifest", () => {
  it("calcula conteos y faltantes de forma determinista", async () => {
    const snapshot = await readSnapshot(temporaryDirectories[0]);
    const manifest = buildManifest(snapshot, {
      captured_at_utc: "2026-08-30T00:00:00.000Z",
      source: { provider: "test", project_id: "fixture" },
    });

    assert.deepEqual(manifest.source_counts, {
      categories: 1,
      products: 1,
      banners: 1,
      exchange_rate: 1,
      variants: 1,
      images: 2,
      keywords: 1,
      discount_tiers: 1,
      storage_products: 2,
      storage_banners: 0,
    });
    assert.deepEqual(manifest.missing.missing_storage_products, []);
    assert.deepEqual(manifest.missing.missing_storage_banners, [
      "banners/catalog-banners/banner.jpg",
    ]);
    assert.deepEqual(manifest.missing.unreferenced_storage_objects, [
      "products/catalog-products/orphan.png",
    ]);
    assert.deepEqual(manifest.missing.unrecognized_image_urls, [
      "2:https://example.invalid/image.png",
    ]);
  });

  it("expone el reporte reutilizable sin mutar el snapshot", async () => {
    const snapshot = await readSnapshot(temporaryDirectories[0]);
    assert.deepEqual(
      buildMissingReport(snapshot),
      buildManifest(snapshot, {
        captured_at_utc: "2026-08-30T00:00:00.000Z",
        source: { provider: "test", project_id: "fixture" },
      }).missing,
    );
  });
});
