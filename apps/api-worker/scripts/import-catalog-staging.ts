import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { applyMigrations, planMigrations, type Migration } from "../src/migrate.ts";
import { createTursoExecutor } from "../src/turso-executor.ts";
import type { TursoExecutor } from "../src/turso.ts";

const TARGET = "publiex-admin-staging-v2";

type ImportedCatalog = {
  readonly target: { readonly bucket_scope: string; readonly source_prefix: string };
  readonly categories: readonly Record<string, unknown>[];
  readonly products: readonly Record<string, unknown>[];
  readonly variants: readonly Record<string, unknown>[];
  readonly keywords: readonly Record<string, unknown>[];
  readonly discounts: readonly Record<string, unknown>[];
  readonly media: readonly Record<string, unknown>[];
  readonly product_media: readonly Record<string, unknown>[];
  readonly banners: readonly Record<string, unknown>[];
  readonly exchange_rate: Record<string, unknown>;
  readonly counts: Record<string, number>;
};

type R2Report = {
  readonly bucket?: string;
  readonly source_prefix?: string;
  readonly objects?: readonly { readonly r2_key: string; readonly status: string }[];
};

function parseArgs(argv: readonly string[]) {
  const positional: string[] = [];
  const flags = new Map<string, string | true>();
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index] ?? "";
    if (!argument.startsWith("--")) {
      positional.push(argument);
      continue;
    }
    const key = argument.slice(2);
    if (key === "apply" || key === "activate" || key === "help") {
      flags.set(key, true);
      continue;
    }
    const value = argv[index + 1];
    if (!value || value.startsWith("--")) throw new Error(`Falta valor para --${key}.`);
    flags.set(key, value);
    index += 1;
  }
  return { positional, flags };
}

function flag(flags: Map<string, string | true>, key: string): string | undefined {
  const value = flags.get(key);
  return typeof value === "string" ? value : undefined;
}

function hasFlag(flags: Map<string, string | true>, key: string): boolean {
  return flags.get(key) === true;
}

async function readJson<T>(filePath: string): Promise<T> {
  return JSON.parse(await readFile(filePath, "utf8")) as T;
}

async function loadMigrations(): Promise<Migration[]> {
  const directory = fileURLToPath(new URL("../turso/migrations", import.meta.url));
  const names = (await readdir(directory)).filter((name) => name.endsWith(".sql")).sort();
  return Promise.all(
    names.map(async (name) => ({
      version: name.slice(0, 4),
      sql: await readFile(path.join(directory, name), "utf8"),
    })),
  );
}

function requireStagingTarget(url: string): void {
  const hostname = new URL(url).hostname;
  if (!hostname.startsWith(`${TARGET}-`)) {
    throw new Error(`TURSO_DATABASE_URL no apunta a ${TARGET}.`);
  }
}

function placeholders(count: number): string {
  return Array.from({ length: count }, () => "?").join(", ");
}

async function conflicts(executor: TursoExecutor, imported: ImportedCatalog) {
  const categoryIds = imported.categories.map((row) => row.legacy_id);
  const categorySlugs = imported.categories.map((row) => row.slug);
  const productIds = imported.products.map((row) => row.legacy_id);
  const productSlugs = imported.products.map((row) => row.slug);
  const mediaKeys = imported.media.map((row) => row.r2_key);
  const bannerIds = imported.banners.map((row) => row.id);
  const [categories, products, media, banners, currentRates] = await Promise.all([
    executor.execute(
      `SELECT id, legacy_id, slug FROM categories
        WHERE legacy_id IN (${placeholders(categoryIds.length)})
           OR slug IN (${placeholders(categorySlugs.length)})`,
      [...categoryIds, ...categorySlugs],
    ),
    executor.execute(
      `SELECT id, legacy_id, slug FROM products
        WHERE legacy_id IN (${placeholders(productIds.length)})
           OR slug IN (${placeholders(productSlugs.length)})`,
      [...productIds, ...productSlugs],
    ),
    executor.execute(
      `SELECT id, r2_key FROM media_objects WHERE r2_key IN (${placeholders(mediaKeys.length)})`,
      mediaKeys,
    ),
    executor.execute(
      `SELECT id FROM banners WHERE id IN (${placeholders(bannerIds.length)})`,
      bannerIds,
    ),
    executor.execute("SELECT id, ves_minor_per_usd FROM exchange_rates WHERE is_current = 1"),
  ]);
  return {
    categories: categories.rows,
    products: products.rows,
    media: media.rows,
    banners: banners.rows,
    currentRates: currentRates.rows,
  };
}

function assertR2Ready(imported: ImportedCatalog, report: R2Report): void {
  if (report.bucket !== "publiex-admin-staging-private") {
    throw new Error("El reporte R2 no pertenece al bucket staging privado esperado.");
  }
  if (report.source_prefix !== imported.target.source_prefix) {
    throw new Error("El prefijo del reporte R2 no coincide con el plan de importacion.");
  }
  const verified = new Set(
    (report.objects ?? [])
      .filter((object) => object.status === "verified")
      .map((object) => object.r2_key),
  );
  const missing = imported.media
    .map((row) => String(row.r2_key))
    .filter((key) => !verified.has(key));
  if (missing.length > 0) {
    throw new Error(`Faltan ${missing.length} objetos R2 verificados antes de importar Turso.`);
  }
}

async function insertImportedCatalog(
  executor: TursoExecutor,
  imported: ImportedCatalog,
  activate: boolean,
) {
  return executor.transaction!(async (transaction) => {
    for (const row of imported.categories) {
      await transaction.execute(
        `INSERT INTO categories
          (id, legacy_id, name, slug, is_active, revision, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          row.id,
          row.legacy_id,
          row.name,
          row.slug,
          row.is_active,
          row.revision,
          row.created_at,
          row.updated_at,
        ],
      );
    }
    for (const row of imported.products) {
      await transaction.execute(
        `INSERT INTO products
          (id, legacy_id, category_id, name, slug, description, base_price_minor_usd,
           lead_time_min_days, lead_time_max_days, lead_time_basis, lead_time_note,
           is_active, is_web_visible, web_available_quantity, revision, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          row.id,
          row.legacy_id,
          row.category_id,
          row.name,
          row.slug,
          row.description,
          row.base_price_minor_usd,
          row.lead_time_min_days,
          row.lead_time_max_days,
          row.lead_time_basis,
          row.lead_time_note,
          row.is_active,
          activate ? 1 : row.is_web_visible,
          row.web_available_quantity,
          row.revision,
          row.created_at,
          row.updated_at,
        ],
      );
    }
    for (const row of imported.variants) {
      await transaction.execute(
        `INSERT INTO product_variants
          (id, product_id, sort_order, name, price_minor_usd, measurements_text,
           acrylic_thickness_mm, acrylic_thickness_micrometers, acrylic_color, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          row.id,
          row.product_id,
          row.sort_order,
          row.name,
          row.price_minor_usd,
          row.measurements_text,
          row.acrylic_thickness_mm,
          row.acrylic_thickness_micrometers,
          row.acrylic_color,
          row.is_active,
        ],
      );
    }
    for (const row of imported.keywords) {
      await transaction.execute(
        `INSERT INTO product_keywords (product_id, sort_order, value, normalized_value)
         VALUES (?, ?, ?, ?)`,
        [row.product_id, row.sort_order, row.value, row.normalized_value],
      );
    }
    for (const row of imported.discounts) {
      await transaction.execute(
        `INSERT INTO quantity_discounts
          (id, product_id, sort_order, minimum_quantity, amount_off_minor_usd, is_active)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          row.id,
          row.product_id,
          row.sort_order,
          row.minimum_quantity,
          row.amount_off_minor_usd,
          row.is_active,
        ],
      );
    }
    for (const row of imported.media) {
      await transaction.execute(
        `INSERT INTO media_objects
          (id, r2_key, bucket_scope, mime_type, size_bytes, width, height,
           checksum_sha256, original_filename, status, created_by, created_at, updated_at, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          row.id,
          row.r2_key,
          row.bucket_scope,
          row.mime_type,
          row.size_bytes,
          row.width,
          row.height,
          row.checksum_sha256,
          row.original_filename,
          row.status,
          row.created_by,
          row.created_at,
          row.updated_at,
          row.deleted_at,
        ],
      );
    }
    for (const row of imported.product_media) {
      await transaction.execute(
        `INSERT INTO product_media (product_id, media_id, sort_order, is_cover, alt_text)
         VALUES (?, ?, ?, ?, ?)`,
        [row.product_id, row.media_id, row.sort_order, row.is_cover, row.alt_text],
      );
    }
    for (const row of imported.banners) {
      await transaction.execute(
        `INSERT INTO banners
          (id, title, subtitle, product_id, media_id, link_url, position, is_active,
           revision, created_at, updated_at, created_by, updated_by, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          row.id,
          row.title,
          row.subtitle,
          row.product_id,
          row.media_id,
          row.link_url,
          row.position,
          row.is_active,
          row.revision,
          row.created_at,
          row.updated_at,
          row.created_by,
          row.updated_by,
          row.deleted_at,
        ],
      );
    }
    const rate = imported.exchange_rate;
    await transaction.execute(
      `INSERT INTO exchange_rates
        (id, ves_minor_per_usd, source, effective_at, revision, created_at, created_by, is_current)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        rate.id,
        rate.ves_minor_per_usd,
        rate.source,
        rate.effective_at,
        rate.revision,
        rate.created_at,
        rate.created_by,
        rate.is_current,
      ],
    );
    return imported.counts;
  });
}

function usage() {
  return [
    "Uso:",
    "  node --experimental-strip-types apps/api-worker/scripts/import-catalog-staging.ts <catalog-import.json> [--apply --activate --r2-report <reporte.json>]",
    "",
    "Sin --apply solo valida migraciones, conflictos y el reporte R2; nunca escribe.",
    "El destino esta fijado a publiex-admin-staging-v2 y exige TURSO_DATABASE_URL/TURSO_AUTH_TOKEN.",
  ].join("\n");
}

async function main() {
  const { positional, flags } = parseArgs(process.argv.slice(2));
  if (hasFlag(flags, "help")) {
    console.log(usage());
    return;
  }
  const importPath = path.resolve(
    positional[0] ?? "migration-staging/snapshot-2026-09-08-live/catalog-import.json",
  );
  const imported = await readJson<ImportedCatalog>(importPath);
  const url = process.env.TURSO_DATABASE_URL;
  const token = process.env.TURSO_AUTH_TOKEN;
  if (!url || !token) throw new Error("Faltan TURSO_DATABASE_URL y TURSO_AUTH_TOKEN.");
  requireStagingTarget(url);
  const executor = createTursoExecutor(url, token);
  const migrations = await loadMigrations();
  const apply = hasFlag(flags, "apply");
  const activate = hasFlag(flags, "activate");
  const r2ReportPath = flag(flags, "r2-report");
  if (apply && !r2ReportPath) throw new Error("--apply exige --r2-report verificado.");
  if (r2ReportPath) assertR2Ready(imported, await readJson<R2Report>(path.resolve(r2ReportPath)));
  const migrationPlan = await planMigrations(executor, migrations);
  const existing = await conflicts(executor, imported);
  const conflictCount =
    existing.categories.length +
    existing.products.length +
    existing.media.length +
    existing.banners.length +
    existing.currentRates.length;
  const result = {
    target: TARGET,
    mode: apply ? "apply" : "plan",
    activate,
    migrations: migrationPlan,
    counts: imported.counts,
    conflicts: {
      categories: existing.categories.length,
      products: existing.products.length,
      media: existing.media.length,
      banners: existing.banners.length,
      current_rates: existing.currentRates.length,
    },
  };
  if (conflictCount > 0) {
    console.log(JSON.stringify(result, null, 2));
    throw new Error(
      "El destino contiene filas/keys en conflicto; no se modifica ni se reemplaza data existente.",
    );
  }
  if (apply) {
    const migrationResult = await applyMigrations(executor, migrations);
    await insertImportedCatalog(executor, imported, activate);
    console.log(
      JSON.stringify({ ...result, migrations: migrationResult, imported: true }, null, 2),
    );
    return;
  }
  console.log(JSON.stringify(result, null, 2));
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))
) {
  await main();
}
