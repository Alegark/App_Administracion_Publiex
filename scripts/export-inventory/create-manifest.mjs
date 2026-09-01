import { access, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const INVENTORY_FILES = [
  "categories.json",
  "products.json",
  "banners.json",
  "exchange-rate.json",
  "storage-objects.json",
];

const DEFAULT_SCOPE = [
  "categories",
  "products",
  "banners",
  "exchange_rate",
  "storage metadata: products,banners",
];

const DEFAULT_EXCLUDED = [
  "users",
  "sessions",
  "login_attempts",
  "analytics_events",
  "storage binaries",
];

const STORAGE_IMAGE_MARKER = "/storage/v1/object/public/products/";

function asArray(value, name) {
  if (!Array.isArray(value)) throw new TypeError(`${name} debe ser un arreglo JSON.`);
  return value;
}

function sorted(values) {
  return [...values].sort((left, right) => left.localeCompare(right));
}

function storageIdentity(bucketId, name) {
  return `${String(bucketId)}/${String(name)}`;
}

function storageKeyFromProductUrl(url) {
  if (typeof url !== "string") return null;
  const markerPosition = url.indexOf(STORAGE_IMAGE_MARKER);
  if (markerPosition === -1) return null;
  const encodedKey = url.slice(markerPosition + STORAGE_IMAGE_MARKER.length);
  try {
    return decodeURIComponent(encodedKey);
  } catch {
    return null;
  }
}

function computeCounts({ categories, products, banners, exchangeRates, storageObjects }) {
  return {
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
}

function computeMissingReport({ products, banners, storageObjects }) {
  const actualKeys = new Set(
    storageObjects.map(({ bucket_id, name }) => storageIdentity(bucket_id, name)),
  );
  const expectedKeys = new Set();
  const unrecognizedImageUrls = [];

  for (const product of products) {
    for (const url of product.images ?? []) {
      const storageKey = storageKeyFromProductUrl(url);
      if (!storageKey) {
        unrecognizedImageUrls.push(`${String(product.id)}:${String(url)}`);
        continue;
      }
      expectedKeys.add(storageIdentity("products", storageKey));
    }
  }

  for (const banner of banners) {
    if (typeof banner.storage_path === "string" && banner.storage_path.trim()) {
      expectedKeys.add(storageIdentity("banners", banner.storage_path));
    }
  }

  const missing = sorted([...expectedKeys].filter((key) => !actualKeys.has(key)));
  const unreferenced = sorted([...actualKeys].filter((key) => !expectedKeys.has(key)));
  return {
    missing_storage_products: missing.filter((key) => key.startsWith("products/")),
    missing_storage_banners: missing.filter((key) => key.startsWith("banners/")),
    unreferenced_storage_objects: unreferenced,
    unrecognized_image_urls: sorted(unrecognizedImageUrls),
  };
}

function sourceMetadata(metadata = {}) {
  const source = metadata.source ?? {};
  const provider = typeof source.provider === "string" ? source.provider.trim() : "";
  const projectId = typeof source.project_id === "string" ? source.project_id.trim() : "";
  const capturedAt =
    typeof metadata.captured_at_utc === "string" ? metadata.captured_at_utc.trim() : "";

  if (!provider || !projectId || !capturedAt) {
    throw new Error(
      "El manifest necesita source.provider, source.project_id y captured_at_utc; " +
        "usa un manifest existente o proporciona --provider, --project-id y --captured-at.",
    );
  }

  return {
    snapshot_version: Number.isInteger(metadata.snapshot_version) ? metadata.snapshot_version : 1,
    captured_at_utc: capturedAt,
    source: { provider, project_id: projectId },
    scope: Array.isArray(metadata.scope) ? [...metadata.scope] : [...DEFAULT_SCOPE],
    explicitly_excluded: Array.isArray(metadata.explicitly_excluded)
      ? [...metadata.explicitly_excluded]
      : [...DEFAULT_EXCLUDED],
    documented_reference_counts:
      metadata.documented_reference_counts &&
      typeof metadata.documented_reference_counts === "object"
        ? { ...metadata.documented_reference_counts }
        : {},
    notes: Array.isArray(metadata.notes) ? [...metadata.notes] : [],
  };
}

export function buildManifest(snapshot, metadata = {}) {
  const categories = asArray(snapshot.categories, "categories");
  const products = asArray(snapshot.products, "products");
  const banners = asArray(snapshot.banners, "banners");
  const exchangeRates = asArray(snapshot.exchangeRates, "exchange-rate");
  const storageObjects = asArray(snapshot.storageObjects, "storage-objects");
  const report = computeMissingReport({ products, banners, storageObjects });
  const counts = computeCounts({ categories, products, banners, exchangeRates, storageObjects });
  const base = sourceMetadata(metadata);
  const manifestHash = createHash("sha256")
    .update(JSON.stringify({ counts, report }))
    .digest("hex");

  return {
    snapshot_version: base.snapshot_version,
    captured_at_utc: base.captured_at_utc,
    source: base.source,
    scope: base.scope,
    explicitly_excluded: base.explicitly_excluded,
    source_counts: counts,
    documented_reference_counts: base.documented_reference_counts,
    missing: report,
    notes: [
      ...base.notes,
      "Manifest generado de forma reproducible a partir de los JSON del snapshot.",
      `Huella de conteos y faltantes: ${manifestHash}`,
    ],
  };
}

export function buildMissingReport(snapshot) {
  return computeMissingReport({
    products: asArray(snapshot.products, "products"),
    banners: asArray(snapshot.banners, "banners"),
    storageObjects: asArray(snapshot.storageObjects, "storage-objects"),
  });
}

export async function readSnapshot(snapshotDirectory) {
  const entries = await Promise.all(
    INVENTORY_FILES.map(async (name) => {
      const value = JSON.parse(await readFile(resolve(snapshotDirectory, name), "utf8"));
      return [name, value];
    }),
  );
  const byName = new Map(entries);
  return {
    categories: byName.get("categories.json"),
    products: byName.get("products.json"),
    banners: byName.get("banners.json"),
    exchangeRates: byName.get("exchange-rate.json"),
    storageObjects: byName.get("storage-objects.json"),
  };
}

async function readOptionalManifest(path) {
  try {
    await access(path);
  } catch {
    return undefined;
  }
  return JSON.parse(await readFile(path, "utf8"));
}

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (!argument.startsWith("--")) {
      positional.push(argument);
      continue;
    }
    const key = argument.slice(2);
    if (key === "help" || key === "force") {
      flags[key] = true;
      continue;
    }
    const value = argv[index + 1];
    if (!value || value.startsWith("--")) throw new Error(`Falta valor para --${key}.`);
    flags[key] = value;
    index += 1;
  }
  return { positional, flags };
}

function usage() {
  return [
    "Uso:",
    "  node scripts/export-inventory/create-manifest.mjs <snapshot> [opciones]",
    "",
    "Opciones:",
    "  --output <ruta>       Escribe el manifest; por defecto solo imprime el resultado.",
    "  --report <ruta>       Escribe el reporte de faltantes en JSON.",
    "  --provider <nombre>   Requerido si no existe manifest.json en el snapshot.",
    "  --project-id <id>     Requerido si no existe manifest.json en el snapshot.",
    "  --captured-at <ISO>   Requerido si no existe manifest.json en el snapshot.",
    "  --reference-manifest <ruta> Usa otro manifest como metadatos/referencias.",
    "  --force               Permite reemplazar archivos de salida existentes.",
  ].join("\n");
}

function assertOutputInsideSnapshot(snapshotDirectory, outputPath) {
  const root = resolve(snapshotDirectory);
  const target = resolve(outputPath);
  const relativePath = relative(root, target);
  if (
    !relativePath ||
    relativePath === ".." ||
    relativePath.startsWith(`..${sep}`) ||
    isAbsolute(relativePath)
  ) {
    throw new Error("Las salidas deben permanecer dentro del directorio del snapshot.");
  }
  return target;
}

async function writeJsonOutput(path, value, force) {
  if (!force) {
    try {
      await access(path);
      throw new Error(`${path} ya existe; usa --force para reemplazarlo.`);
    } catch (error) {
      if (!(error && typeof error === "object" && "code" in error && error.code === "ENOENT")) {
        throw error;
      }
    }
  }
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

async function main() {
  const { positional, flags } = parseArgs(process.argv.slice(2));
  if (flags.help) {
    console.log(usage());
    return;
  }
  const snapshotDirectory = resolve(positional[0] ?? "migration-staging/snapshot-2026-08-13");
  const currentManifestPath = resolve(snapshotDirectory, "manifest.json");
  const referencePath = flags["reference-manifest"]
    ? resolve(flags["reference-manifest"])
    : currentManifestPath;
  const existingManifest = await readOptionalManifest(referencePath);
  const metadata = {
    ...existingManifest,
    source: existingManifest?.source ?? {
      provider: flags.provider,
      project_id: flags["project-id"],
    },
    captured_at_utc: existingManifest?.captured_at_utc ?? flags["captured-at"],
  };
  const snapshot = await readSnapshot(snapshotDirectory);
  const manifest = buildManifest(snapshot, metadata);
  const report = manifest.missing;

  if (flags.output) {
    const outputPath = assertOutputInsideSnapshot(
      snapshotDirectory,
      isAbsolute(flags.output) ? flags.output : resolve(snapshotDirectory, flags.output),
    );
    await writeJsonOutput(outputPath, manifest, Boolean(flags.force));
  }
  if (flags.report) {
    const reportPath = assertOutputInsideSnapshot(
      snapshotDirectory,
      isAbsolute(flags.report) ? flags.report : resolve(snapshotDirectory, flags.report),
    );
    await writeJsonOutput(reportPath, report, Boolean(flags.force));
  }

  console.log(JSON.stringify({ manifest, report }, null, 2));
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  await main();
}
