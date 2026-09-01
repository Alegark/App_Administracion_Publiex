import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { describe, expect, it } from "vitest";

import { applyMigrations } from "./migrate";
import { CatalogRepository } from "./catalog-repository";
import type { TursoExecutor } from "./turso";

function sqliteExecutor(): TursoExecutor {
  const db = new DatabaseSync(":memory:");
  const execute = async (sql: string, args: readonly unknown[] = []) => {
    const trimmed = sql.trimStart().toUpperCase();
    if (trimmed.startsWith("SELECT") || trimmed.startsWith("WITH")) {
      const rows = db.prepare(sql).all(...(args as SQLInputValue[])) as unknown as Record<
        string,
        unknown
      >[];
      return { rows, rowsAffected: rows.length };
    }
    const result = db.prepare(sql).run(...(args as SQLInputValue[]));
    return { rows: [], rowsAffected: Number(result.changes) };
  };
  const transactionExecutor: TursoExecutor = {
    execute,
    async transaction<T>(callback: (executor: TursoExecutor) => Promise<T>) {
      return callback(transactionExecutor);
    },
  };
  return {
    execute,
    async transaction<T>(callback: (executor: TursoExecutor) => Promise<T>) {
      db.exec("BEGIN");
      try {
        const result = await callback(transactionExecutor);
        db.exec("COMMIT");
        return result;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

async function loadMigrations(executor: TursoExecutor): Promise<void> {
  const { readdirSync, readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const path = await import("node:path");
  const directory = fileURLToPath(new URL("../turso/migrations", import.meta.url));
  const migrations = readdirSync(directory)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => ({
      version: name.split("_")[0] ?? "",
      sql: readFileSync(path.join(directory, name), "utf8"),
    }));
  await applyMigrations(executor, migrations);
}

describe("CatalogRepository", () => {
  async function setup() {
    const executor = sqliteExecutor();
    await loadMigrations(executor);
    await executor.execute(
      `INSERT INTO categories (id, name, slug, is_active, revision, created_at, updated_at)
       VALUES ('category-visible', 'Carteleras', 'carteleras', 1, 1, '2026-08-28T00:00:00.000Z', '2026-08-28T00:00:00.000Z'),
              ('category-hidden', 'Oculta', 'oculta', 0, 1, '2026-08-28T00:00:00.000Z', '2026-08-28T00:00:00.000Z')`,
    );
    await executor.execute(
      `INSERT INTO products (
         id, category_id, name, slug, description, base_price_minor_usd,
         lead_time_min_days, lead_time_max_days, lead_time_basis, lead_time_note,
         is_active, is_web_visible, web_available_quantity, revision, created_at, updated_at
       ) VALUES
         ('product-visible', 'category-visible', 'Hablador', 'hablador', 'Descripcion', 1500, 2, 4, 'calendar_days', 'Entrega', 1, 1, 4, 1, '2026-08-28T00:00:00.000Z', '2026-08-28T00:00:00.000Z'),
         ('product-hidden', 'category-visible', 'Interno', 'interno', NULL, 500, NULL, NULL, 'unspecified', NULL, 1, 0, NULL, 1, '2026-08-28T00:00:00.000Z', '2026-08-28T00:00:00.000Z'),
         ('product-inactive', 'category-visible', 'Inactivo', 'inactivo', NULL, 500, NULL, NULL, 'unspecified', NULL, 0, 1, NULL, 1, '2026-08-28T00:00:00.000Z', '2026-08-28T00:00:00.000Z'),
         ('product-hidden-category', 'category-hidden', 'Categoria oculta', 'categoria-oculta', NULL, 500, NULL, NULL, 'unspecified', NULL, 1, 1, NULL, 1, '2026-08-28T00:00:00.000Z', '2026-08-28T00:00:00.000Z')`,
    );
    await executor.execute(
      `INSERT INTO product_variants (id, product_id, sort_order, name, price_minor_usd, measurements_text, acrylic_thickness_mm, acrylic_color, is_active)
       VALUES ('variant-active', 'product-visible', 0, 'Estandar', 1500, '20 x 30 cm', 3, 'Transparente', 1),
              ('variant-inactive', 'product-visible', 1, 'Antigua', 1200, NULL, NULL, NULL, 0)`,
    );
    await executor.execute(
      `INSERT INTO quantity_discounts (id, product_id, sort_order, minimum_quantity, amount_off_minor_usd, is_active)
       VALUES ('discount-active', 'product-visible', 0, 10, 50, 1),
              ('discount-inactive', 'product-visible', 1, 20, 100, 0)`,
    );
    await executor.execute(
      `INSERT INTO banners (
         id, title, subtitle, product_id, media_id, link_url, position,
         is_active, revision, created_at, updated_at, created_by, updated_by, deleted_at
       ) VALUES
         ('banner-product', 'Producto destacado', 'Consulta disponibilidad', 'product-visible', NULL, '/catalog/producto/hablador', 0, 1, 1, '2026-08-28T00:00:00.000Z', '2026-08-28T00:00:00.000Z', 'owner', 'owner', NULL),
         ('banner-generic', 'Promoción general', NULL, NULL, NULL, 'https://publiex.example/promocion', 1, 1, 1, '2026-08-28T00:00:00.000Z', '2026-08-28T00:00:00.000Z', 'owner', 'owner', NULL),
         ('banner-hidden-product', 'No publicar', NULL, 'product-hidden', NULL, NULL, 2, 1, 1, '2026-08-28T00:00:00.000Z', '2026-08-28T00:00:00.000Z', 'owner', 'owner', NULL),
         ('banner-inactive', 'Inactivo', NULL, NULL, NULL, NULL, 3, 0, 1, '2026-08-28T00:00:00.000Z', '2026-08-28T00:00:00.000Z', 'owner', 'owner', NULL),
         ('banner-deleted', 'Eliminado', NULL, NULL, NULL, NULL, 4, 1, 1, '2026-08-28T00:00:00.000Z', '2026-08-28T00:00:00.000Z', 'owner', 'owner', '2026-08-28T01:00:00.000Z')`,
    );
    await executor.execute(
      `INSERT INTO media_objects (
         id, r2_key, bucket_scope, mime_type, size_bytes, width, height,
         checksum_sha256, original_filename, status, created_by, created_at, updated_at, deleted_at
       ) VALUES ('media-visible', 'products/product-visible/media-visible.webp', 'staging', 'image/webp', 10, 100, 100,
                 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'cover.webp', 'ready', 'owner',
                 '2026-08-28T00:00:00.000Z', '2026-08-28T00:00:00.000Z', NULL)`,
    );
    await executor.execute(
      `INSERT INTO product_media (product_id, media_id, sort_order, is_cover, alt_text)
       VALUES ('product-visible', 'media-visible', 0, 1, 'Hablador frontal')`,
    );
    await executor.execute(
      `INSERT INTO exchange_rates (id, ves_minor_per_usd, source, effective_at, revision, created_at, created_by, is_current)
       VALUES ('rate-1', 10050, 'BCV', '2026-08-28T00:00:00.000Z', 1, '2026-08-28T00:00:00.000Z', 'owner', 1)`,
    );
    return { executor, repository: new CatalogRepository(executor) };
  }

  it("lista solo categorias y productos publicados", async () => {
    const { repository } = await setup();

    await expect(repository.listCategories()).resolves.toEqual([
      { id: "category-visible", name: "Carteleras", slug: "carteleras" },
    ]);
    await expect(repository.listProducts({ limit: 24, offset: 0 })).resolves.toMatchObject({
      total: 1,
      products: [
        {
          id: "product-visible",
          category_name: "Carteleras",
          category_slug: "carteleras",
          variant_count: 1,
          cover_image_url: null,
        },
      ],
    });
  });

  it("lista únicamente banners activos con productos publicados", async () => {
    const { repository } = await setup();

    await expect(repository.listBanners()).resolves.toEqual([
      {
        id: "banner-product",
        title: "Producto destacado",
        subtitle: "Consulta disponibilidad",
        product_slug: "hablador",
        product_name: "Hablador",
        link_url: "/catalog/producto/hablador",
        position: 0,
        image_url: null,
      },
      {
        id: "banner-generic",
        title: "Promoción general",
        subtitle: null,
        product_slug: null,
        product_name: null,
        link_url: "https://publiex.example/promocion",
        position: 1,
        image_url: null,
      },
    ]);
  });

  it("filtra por slug/categoria y busca keywords sin exponer productos privados", async () => {
    const { executor, repository } = await setup();
    await executor.execute(
      `INSERT INTO product_keywords (product_id, sort_order, value, normalized_value)
       VALUES ('product-visible', 0, 'Habladores', 'habladores')`,
    );

    await expect(
      repository.listProducts({ q: "habladores", category: "carteleras", limit: 24, offset: 0 }),
    ).resolves.toMatchObject({
      total: 1,
      products: [{ slug: "hablador" }],
    });
    await expect(
      repository.listProducts({ category: "oculta", limit: 24, offset: 0 }),
    ).resolves.toMatchObject({
      total: 0,
      products: [],
    });
  });

  it("devuelve detalle público con solo variantes, descuentos e imágenes activos", async () => {
    const { repository } = await setup();
    const product = await repository.getProductBySlug("hablador");

    expect(product).toMatchObject({
      id: "product-visible",
      category_name: "Carteleras",
      variants: [{ id: "variant-active", name: "Estandar" }],
      quantity_discounts: [{ id: "discount-active", minimum_quantity: 10 }],
      images: [
        {
          id: "media-visible",
          alt_text: "Hablador frontal",
          position: 0,
          is_cover: true,
          url: null,
        },
      ],
    });
    expect(product).not.toHaveProperty("revision");
    await expect(repository.getProductBySlug("no-existe")).resolves.toBeUndefined();
  });

  it("lee la tasa actual sin exponer fuente o identificadores internos", async () => {
    const { repository } = await setup();
    await expect(repository.getCurrentRate()).resolves.toEqual({
      ves_minor_per_usd: 10050,
      effective_at: "2026-08-28T00:00:00.000Z",
    });
  });
});
