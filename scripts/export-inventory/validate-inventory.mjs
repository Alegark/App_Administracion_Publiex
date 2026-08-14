import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const snapshotDirectory = resolve(process.argv[2] ?? "migration-staging/snapshot-2026-08-13");

async function readJson(name) {
  return JSON.parse(await readFile(resolve(snapshotDirectory, name), "utf8"));
}

const [categories, products, banners, exchangeRates, storageObjects, manifest] = await Promise.all([
  readJson("categories.json"),
  readJson("products.json"),
  readJson("banners.json"),
  readJson("exchange-rate.json"),
  readJson("storage-objects.json"),
  readJson("manifest.json"),
]);

const failures = [];
const warnings = [];
const categoryIds = new Set(categories.map(({ id }) => id));
const productIds = new Set(products.map(({ id }) => id));
const slugs = new Set();

for (const product of products) {
  if (!categoryIds.has(product.category_id)) {
    failures.push(`Producto ${product.id} referencia categoría inexistente ${product.category_id}`);
  }
  if (slugs.has(product.slug)) failures.push(`Slug duplicado: ${product.slug}`);
  slugs.add(product.slug);
  if (!/^\d+\.\d{2}$/.test(product.base_price)) {
    failures.push(`Precio base no exacto en producto ${product.id}: ${product.base_price}`);
  }
  for (const variant of product.sizes ?? []) {
    if (typeof variant.price !== "number" || variant.price < 0) {
      failures.push(`Precio de variante inválido en producto ${product.id}`);
    }
  }
}

for (const banner of banners) {
  if (banner.product_id !== null && !productIds.has(banner.product_id)) {
    failures.push(`Banner ${banner.id} referencia producto inexistente ${banner.product_id}`);
  }
}

const computed = {
  categories: categories.length,
  products: products.length,
  banners: banners.length,
  exchange_rate: exchangeRates.length,
  variants: products.reduce((total, product) => total + (product.sizes?.length ?? 0), 0),
  images: products.reduce((total, product) => total + (product.images?.length ?? 0), 0),
  keywords: products.reduce((total, product) => total + (product.keywords?.length ?? 0), 0),
  discount_tiers: products.reduce(
    (total, product) => total + (product.discount_tiers?.length ?? 0),
    0,
  ),
  storage_products: storageObjects.filter(({ bucket_id }) => bucket_id === "products").length,
  storage_banners: storageObjects.filter(({ bucket_id }) => bucket_id === "banners").length,
};

for (const [key, value] of Object.entries(computed)) {
  if (manifest.source_counts[key] !== value) {
    failures.push(`Conteo ${key}: manifest=${manifest.source_counts[key]}, calculado=${value}`);
  }
}

for (const [key, referenceValue] of Object.entries(manifest.documented_reference_counts)) {
  const currentValue = computed[key];
  if (currentValue !== referenceValue) {
    warnings.push(`Deriva ${key}: referencia=${referenceValue}, snapshot=${currentValue}`);
  }
}

const storageNames = new Set(storageObjects.map(({ bucket_id, name }) => `${bucket_id}/${name}`));
for (const product of products) {
  for (const url of product.images ?? []) {
    const marker = "/storage/v1/object/public/products/";
    const position = url.indexOf(marker);
    if (position === -1) {
      warnings.push(`URL no reconocida en producto ${product.id}: ${url}`);
      continue;
    }
    const storageName = decodeURIComponent(url.slice(position + marker.length));
    if (!storageNames.has(`products/${storageName}`)) {
      failures.push(`Imagen sin objeto Storage: producto ${product.id}, ${storageName}`);
    }
  }
}

console.log(JSON.stringify({ snapshot: snapshotDirectory, computed, warnings, failures }, null, 2));
if (failures.length > 0) process.exitCode = 1;
