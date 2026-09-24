import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { applyMigrations } from "./migrate";
import { ProductRepository } from "./product-repository";
import type { TursoExecutor } from "./turso";

function sqliteExecutor(
  shouldFail?: (sql: string, args: readonly unknown[]) => boolean,
): TursoExecutor {
  const db = new DatabaseSync(":memory:");
  const execute = async (sql: string, args: readonly unknown[] = []) => {
    if (shouldFail?.(sql, args)) throw new Error("forced keyword insert failure");
    if (sql.trimStart().toUpperCase().startsWith("SELECT")) {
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

function loadMigrations() {
  const dir = fileURLToPath(new URL("../turso/migrations", import.meta.url));
  return readdirSync(dir)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => ({
      version: name.split("_")[0] ?? "",
      sql: readFileSync(path.join(dir, name), "utf8"),
    }));
}

describe("ProductRepository", () => {
  async function repository(
    categoryId = "category-1",
    shouldFail?: (sql: string, args: readonly unknown[]) => boolean,
  ) {
    const executor = sqliteExecutor(shouldFail);
    await applyMigrations(executor, loadMigrations());
    await executor.execute(
      `INSERT INTO categories (id, legacy_id, name, slug, is_active, revision, created_at, updated_at)
       VALUES (?, NULL, ?, ?, 1, 1, ?, ?)`,
      [
        categoryId,
        "Carteleras",
        "carteleras",
        "2026-08-20T00:00:00.000Z",
        "2026-08-20T00:00:00.000Z",
      ],
    );
    let uuidCounter = 0;
    const repo = new ProductRepository(executor, {
      nowIso: () => "2026-08-20T00:00:00.000Z",
      uuid: () => `product-${++uuidCounter}`,
    });
    return { executor, repository: repo };
  }

  it("crea producto con variantes ordenadas y descuentos por cantidad", async () => {
    const { executor, repository: repo } = await repository();

    const created = await repo.create(
      {
        name: "  Cartelera 14 Bolsillos  ",
        category_id: "category-1",
        base_price_minor_usd: 8000,
        lead_time_min_days: 5,
        lead_time_max_days: 10,
        lead_time_basis: "calendar_days",
        web_available_quantity: 0,
        variants: [
          {
            sort_order: 1,
            name: "6 Bolsillos",
            price_minor_usd: 7000,
            measurements_text: "45 x 60 cm",
            acrylic_thickness_mm: 2.7,
            acrylic_color: "Transparente",
          },
          {
            sort_order: 2,
            name: "Pega",
            price_minor_usd: 0,
          },
        ],
        quantity_discounts: [
          { sort_order: 1, minimum_quantity: 10, amount_off_minor_usd: 20 },
          { sort_order: 2, minimum_quantity: 50, amount_off_minor_usd: 100 },
        ],
        keywords: [" Reparación ", "CUBOS   Acrílicos"],
      },
      "owner",
      "req-1",
    );

    expect(created.slug).toBe("cartelera-14-bolsillos");
    expect(created.base_price_minor_usd).toBe(8000);
    expect(created.web_available_quantity).toBe(0);
    expect(created.variants).toHaveLength(2);
    expect(created.variants.map((variant) => variant.sort_order)).toEqual([1, 2]);
    expect(created.variants.map((variant) => variant.price_minor_usd)).toEqual([7000, 0]);
    expect(created.variants[0]?.acrylic_thickness_mm).toBe(2.7);
    const storedThickness = await executor.execute(
      "SELECT acrylic_thickness_mm, acrylic_thickness_micrometers FROM product_variants WHERE id = ?",
      [created.variants[0]?.id],
    );
    expect(storedThickness.rows[0]).toMatchObject({
      acrylic_thickness_mm: null,
      acrylic_thickness_micrometers: 2700,
    });
    expect(created.quantity_discounts.map((discount) => discount.minimum_quantity)).toEqual([
      10, 50,
    ]);
    expect(created.keywords.map((keyword) => keyword.value)).toEqual([
      "Reparación",
      "CUBOS   Acrílicos",
    ]);
    expect(created.keywords.map((keyword) => keyword.normalized_value)).toEqual([
      "reparacion",
      "cubos acrilicos",
    ]);

    const audit = await executor.execute(
      "SELECT entity_type, entity_id, action FROM audit_log WHERE request_id = ?",
      ["req-1"],
    );
    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0]?.entity_type).toBe("products");
    expect(audit.rows[0]?.entity_id).toBe(created.id);
  });

  it("rechaza slugs duplicados y orden de variante duplicado", async () => {
    const { repository: repo } = await repository();
    const base = {
      name: "Reparacion Cubos",
      category_id: "category-1",
      base_price_minor_usd: 1000,
    };
    const first = await repo.create(base, "owner", "req-2");

    await expect(
      repo.create({ ...base, name: "Reparación Cubos Nueva", slug: first.slug }, "owner", "req-3"),
    ).rejects.toThrow("slug");
    await expect(
      repo.create(
        {
          ...base,
          slug: "reparacion-cubos-orden-duplicado",
          variants: [
            { sort_order: 1, name: "A", price_minor_usd: 100 },
            { sort_order: 1, name: "B", price_minor_usd: 200 },
          ],
        },
        "owner",
        "req-4",
      ),
    ).rejects.toThrow("mismo orden");
  });

  it("rechaza sort_order no entero, negativo o NaN directamente en el repositorio", async () => {
    const { repository: repo } = await repository();
    const base = {
      name: "Cartelera",
      category_id: "category-1",
      base_price_minor_usd: 1000,
    };

    await expect(
      repo.create(
        {
          ...base,
          slug: "cartelera-sort-nan",
          variants: [{ sort_order: Number.NaN, name: "A", price_minor_usd: 100 }],
        },
        "owner",
        "req-8",
      ),
    ).rejects.toThrow("datos validos");
    await expect(
      repo.create(
        {
          ...base,
          slug: "cartelera-sort-negativo",
          variants: [{ sort_order: -1, name: "A", price_minor_usd: 100 }],
        },
        "owner",
        "req-9",
      ),
    ).rejects.toThrow("datos validos");
    await expect(
      repo.create(
        {
          ...base,
          slug: "cartelera-sort-decimal",
          variants: [{ sort_order: 1.5, name: "A", price_minor_usd: 100 }],
        },
        "owner",
        "req-10",
      ),
    ).rejects.toThrow("datos validos");
    await expect(
      repo.create(
        {
          ...base,
          slug: "cartelera-oferta-nan",
          quantity_discounts: [
            { sort_order: Number.NaN, minimum_quantity: 10, amount_off_minor_usd: 20 },
          ],
        },
        "owner",
        "req-11",
      ),
    ).rejects.toThrow("datos validos");
  });

  it("permite reemplazar solo colecciones sin campos escalares", async () => {
    const { repository: repo } = await repository();
    const created = await repo.create(
      {
        name: "Hablador",
        category_id: "category-1",
        base_price_minor_usd: 500,
        variants: [{ sort_order: 1, name: "T", price_minor_usd: 400 }],
        quantity_discounts: [{ sort_order: 1, minimum_quantity: 10, amount_off_minor_usd: 20 }],
      },
      "owner",
      "req-12",
    );

    const updated = await repo.update(
      created.id,
      {
        variants: [{ sort_order: 1, name: "Nueva", price_minor_usd: 300 }],
      },
      1,
      "owner",
      "req-13",
    );

    expect(updated.revision).toBe(2);
    expect(updated.name).toBe("Hablador");
    expect(updated.variants).toHaveLength(1);
    expect(updated.variants[0]?.name).toBe("Nueva");
    expect(updated.quantity_discounts.map((discount) => discount.minimum_quantity)).toEqual([10]);

    const onlyDiscounts = await repo.update(
      created.id,
      {
        quantity_discounts: [{ sort_order: 1, minimum_quantity: 50, amount_off_minor_usd: 500 }],
      },
      2,
      "owner",
      "req-14",
    );
    expect(onlyDiscounts.revision).toBe(3);
    expect(onlyDiscounts.variants.map((variant) => variant.sort_order)).toEqual([1]);
    expect(onlyDiscounts.quantity_discounts.map((discount) => discount.minimum_quantity)).toEqual([
      50,
    ]);
  });

  it("actualiza producto y reemplaza variantes y descuentos con revision optimista", async () => {
    const { repository: repo } = await repository();
    const created = await repo.create(
      {
        name: "Hablador",
        category_id: "category-1",
        base_price_minor_usd: 500,
        variants: [{ sort_order: 1, name: "T", price_minor_usd: 400 }],
        quantity_discounts: [{ sort_order: 1, minimum_quantity: 10, amount_off_minor_usd: 20 }],
      },
      "owner",
      "req-5",
    );

    const updated = await repo.update(
      created.id,
      {
        name: "Hablador Nuevo",
        base_price_minor_usd: 600,
        is_active: false,
        variants: [
          { sort_order: 2, name: "V2", price_minor_usd: 0 },
          { sort_order: 1, name: "V1", price_minor_usd: 300 },
        ],
        quantity_discounts: [{ sort_order: 2, minimum_quantity: 50, amount_off_minor_usd: 500 }],
        keywords: ["Hablador nuevo", "Acrílico"],
      },
      1,
      "owner",
      "req-6",
    );

    expect(updated.revision).toBe(2);
    expect(updated.name).toBe("Hablador Nuevo");
    expect(updated.base_price_minor_usd).toBe(600);
    expect(updated.is_active).toBe(false);
    expect(updated.variants.map((variant) => variant.sort_order)).toEqual([1, 2]);
    expect(updated.variants.map((variant) => variant.price_minor_usd)).toEqual([300, 0]);
    expect(updated.quantity_discounts.map((discount) => discount.minimum_quantity)).toEqual([50]);
    expect(updated.keywords.map((keyword) => keyword.value)).toEqual([
      "Hablador nuevo",
      "Acrílico",
    ]);

    await expect(
      repo.update(created.id, { name: "Obsoleto" }, 1, "owner", "req-7"),
    ).rejects.toThrow("modificado");
  });

  it("retorna undefined para productos inexistentes", async () => {
    const { repository: repo } = await repository();
    await expect(repo.get("missing")).resolves.toBeUndefined();
  });

  it("lista resumen paginado con búsqueda y filtros e incluye la portada segura", async () => {
    const { repository: repo } = await repository();
    await repo.create(
      {
        name: "Cartelera Activa",
        category_id: "category-1",
        base_price_minor_usd: 0,
        variants: [{ sort_order: 1, name: "Pega", price_minor_usd: 0 }],
        is_web_visible: true,
      },
      "owner",
      "req-list-1",
    );
    await repo.create(
      {
        name: "Hablador Oculto",
        category_id: "category-1",
        base_price_minor_usd: 1200,
        is_active: false,
      },
      "owner",
      "req-list-2",
    );

    const page = await repo.list({ q: "cart", is_active: true, limit: 10, offset: 0 });
    expect(page).toMatchObject({ total: 1, limit: 10, offset: 0 });
    expect(page.products).toHaveLength(1);
    expect(page.products[0]).toMatchObject({
      name: "Cartelera Activa",
      base_price_minor_usd: 0,
      is_active: true,
      is_web_visible: true,
      variant_count: 1,
    });
    expect(page.products[0]).not.toHaveProperty("variants");

    const hidden = await repo.list({
      is_active: false,
      is_web_visible: false,
      limit: 10,
      offset: 0,
    });
    expect(hidden.products.map((product) => product.name)).toEqual(["Hablador Oculto"]);
  });

  it("cuenta solo variantes activas en el resumen de lista", async () => {
    const { repository: repo } = await repository();
    await repo.create(
      {
        name: "Producto con variantes mixtas",
        category_id: "category-1",
        base_price_minor_usd: 1000,
        variants: [
          { sort_order: 1, name: "Activa", price_minor_usd: 1000, is_active: true },
          { sort_order: 2, name: "Inactiva", price_minor_usd: 800, is_active: false },
          { sort_order: 3, name: "Otra activa", price_minor_usd: 900, is_active: true },
        ],
      },
      "owner",
      "req-variant-count",
    );

    const page = await repo.list({ q: "mixtas", limit: 10, offset: 0 });
    expect(page.products).toHaveLength(1);
    expect(page.products[0]?.variant_count).toBe(2);
  });

  it("elige la portada activa y no expone la clave interna de R2", async () => {
    const { executor, repository: repo } = await repository();
    const product = await repo.create(
      { name: "Producto con portada", category_id: "category-1", base_price_minor_usd: 100 },
      "owner",
      "req-cover",
    );
    await executor.execute(
      `INSERT INTO media_objects (
         id, r2_key, bucket_scope, mime_type, size_bytes, width, height,
         checksum_sha256, original_filename, status, created_by, created_at, updated_at, deleted_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ready', ?, ?, ?, NULL)`,
      [
        "media-cover",
        "products/private/secret.webp",
        "private",
        "image/webp",
        2048,
        1200,
        900,
        "a".repeat(64),
        "portada.webp",
        "owner",
        "2026-08-20T00:00:00.000Z",
        "2026-08-20T00:00:00.000Z",
      ],
    );
    await executor.execute(
      `INSERT INTO product_media (product_id, media_id, sort_order, is_cover, alt_text)
       VALUES (?, ?, 0, 1, ?)`,
      [product.id, "media-cover", "Portada del producto"],
    );

    const page = await repo.list({ limit: 10, offset: 0 });
    expect(page.products[0]?.cover_media).toEqual({
      media_id: "media-cover",
      alt_text: "Portada del producto",
      width: 1200,
      height: 900,
    });
    expect(JSON.stringify(page.products[0])).not.toContain("secret.webp");
    expect(JSON.stringify(page.products[0])).not.toContain("r2_key");
  });

  it("filtra por disponibilidad web made_to_order y available", async () => {
    const { repository: repo } = await repository();
    await repo.create(
      {
        name: "Sin Senal",
        category_id: "category-1",
        base_price_minor_usd: 500,
      },
      "owner",
      "req-avail-1",
    );
    await repo.create(
      {
        name: "Stock Cero",
        category_id: "category-1",
        base_price_minor_usd: 700,
        web_available_quantity: 0,
      },
      "owner",
      "req-avail-2",
    );
    await repo.create(
      {
        name: "Con Stock",
        category_id: "category-1",
        base_price_minor_usd: 900,
        web_available_quantity: 4,
      },
      "owner",
      "req-avail-3",
    );

    const madeToOrder = await repo.list({
      web_availability: "made_to_order",
      limit: 10,
      offset: 0,
    });
    expect(madeToOrder.total).toBe(2);
    expect(madeToOrder.products.map((product) => product.name)).toEqual([
      "Sin Senal",
      "Stock Cero",
    ]);
    expect(madeToOrder.products.map((product) => product.web_available_quantity)).toEqual([
      null,
      0,
    ]);

    const available = await repo.list({ web_availability: "available", limit: 10, offset: 0 });
    expect(available.total).toBe(1);
    expect(available.products.map((product) => product.name)).toEqual(["Con Stock"]);
    expect(available.products[0]?.web_available_quantity).toBe(4);
  });

  it("valida categoria existente y evita escrituras parciales", async () => {
    const { executor, repository: repo } = await repository();
    const base = {
      name: "Categoria Valida",
      category_id: "missing-category",
      base_price_minor_usd: 100,
    };
    await expect(repo.create(base, "owner", "req-category-create")).rejects.toThrow(
      "datos validos",
    );
    const afterCreate = await executor.execute("SELECT COUNT(*) AS total FROM products");
    expect(Number(afterCreate.rows[0]?.total)).toBe(0);

    const created = await repo.create(
      { ...base, category_id: "category-1", slug: "categoria-valida" },
      "owner",
      "req-category-valid",
    );
    await expect(
      repo.update(
        created.id,
        { category_id: "missing-category", name: "No debe persistir" },
        created.revision,
        "owner",
        "req-category-update",
      ),
    ).rejects.toThrow("datos validos");
    const unchanged = await repo.get(created.id);
    expect(unchanged).toMatchObject({
      category_id: "category-1",
      name: "Categoria Valida",
      revision: 1,
    });
  });

  it("rechaza minimum_quantity duplicado antes de insertar o reemplazar descuentos", async () => {
    const { executor, repository: repo } = await repository();
    const duplicate = [
      { sort_order: 1, minimum_quantity: 10, amount_off_minor_usd: 20 },
      { sort_order: 2, minimum_quantity: 10, amount_off_minor_usd: 30 },
    ];
    await expect(
      repo.create(
        {
          name: "Descuentos Invalidos",
          category_id: "category-1",
          base_price_minor_usd: 100,
          quantity_discounts: duplicate,
        },
        "owner",
        "req-discount-create",
      ),
    ).rejects.toThrow("datos validos");
    const afterCreate = await executor.execute("SELECT COUNT(*) AS total FROM products");
    expect(Number(afterCreate.rows[0]?.total)).toBe(0);

    const created = await repo.create(
      {
        name: "Descuentos Validos",
        category_id: "category-1",
        base_price_minor_usd: 100,
        quantity_discounts: [{ sort_order: 1, minimum_quantity: 10, amount_off_minor_usd: 20 }],
      },
      "owner",
      "req-discount-valid",
    );
    await expect(
      repo.update(
        created.id,
        { quantity_discounts: duplicate },
        created.revision,
        "owner",
        "req-discount-update",
      ),
    ).rejects.toThrow("datos validos");
    const unchanged = await repo.get(created.id);
    expect(unchanged?.quantity_discounts).toHaveLength(1);
    expect(unchanged?.quantity_discounts[0]?.amount_off_minor_usd).toBe(20);
  });

  it("distingue keywords omitidas de un arreglo vacío y rechaza duplicados normalizados", async () => {
    const { executor, repository: repo } = await repository();
    const created = await repo.create(
      {
        name: "Palabras clave",
        category_id: "category-1",
        base_price_minor_usd: 100,
        keywords: ["Reparación", "Cubos"],
      },
      "owner",
      "req-keywords-create",
    );

    const omitted = await repo.update(
      created.id,
      { name: "Palabras clave editadas" },
      created.revision,
      "owner",
      "req-keywords-omitted",
    );
    expect(omitted.keywords.map((keyword) => keyword.value)).toEqual(["Reparación", "Cubos"]);

    const emptied = await repo.update(
      created.id,
      { keywords: [] },
      omitted.revision,
      "owner",
      "req-keywords-empty",
    );
    expect(emptied.keywords).toEqual([]);

    await expect(
      repo.update(
        created.id,
        { keywords: ["Árbol", " arbol "] },
        emptied.revision,
        "owner",
        "req-keywords-duplicate",
      ),
    ).rejects.toThrow("datos validos");

    const unchanged = await repo.get(created.id);
    expect(unchanged?.keywords).toEqual([]);
    expect(unchanged?.revision).toBe(emptied.revision);
    const keywordRows = await executor.execute(
      "SELECT COUNT(*) AS total FROM product_keywords WHERE product_id = ?",
      [created.id],
    );
    expect(Number(keywordRows.rows[0]?.total)).toBe(0);
  });

  it("revierte producto, relaciones y revision si falla una insercion parcial de keywords", async () => {
    let failKeywordInsert = true;
    let keywordInsertCount = 0;
    const shouldFail = (sql: string) => {
      if (!sql.trimStart().toUpperCase().startsWith("INSERT INTO PRODUCT_KEYWORDS")) return false;
      keywordInsertCount += 1;
      return failKeywordInsert && keywordInsertCount === 2;
    };
    const { executor, repository: repo } = await repository("category-1", shouldFail);

    await expect(
      repo.create(
        {
          name: "Creacion parcial",
          category_id: "category-1",
          base_price_minor_usd: 100,
          variants: [{ sort_order: 1, name: "Variante", price_minor_usd: 50 }],
          keywords: ["Primera", "Segunda"],
        },
        "owner",
        "req-keywords-rollback-create",
      ),
    ).rejects.toThrow("forced keyword insert failure");

    const afterCreate = await executor.execute(
      `SELECT
         (SELECT COUNT(*) FROM products) AS products,
         (SELECT COUNT(*) FROM product_variants) AS variants,
         (SELECT COUNT(*) FROM product_keywords) AS keywords`,
    );
    expect(afterCreate.rows[0]).toMatchObject({ products: 0, variants: 0, keywords: 0 });

    failKeywordInsert = false;
    keywordInsertCount = 0;
    const created = await repo.create(
      {
        name: "Actualizacion parcial",
        category_id: "category-1",
        base_price_minor_usd: 100,
        variants: [{ sort_order: 1, name: "Anterior", price_minor_usd: 50 }],
        keywords: ["Anterior", "Original"],
      },
      "owner",
      "req-keywords-rollback-seed",
    );

    failKeywordInsert = true;
    keywordInsertCount = 0;
    await expect(
      repo.update(
        created.id,
        {
          name: "No debe persistir",
          variants: [{ sort_order: 1, name: "Nueva", price_minor_usd: 80 }],
          keywords: ["Nueva", "Otra"],
        },
        created.revision,
        "owner",
        "req-keywords-rollback-update",
      ),
    ).rejects.toThrow("forced keyword insert failure");

    const unchanged = await repo.get(created.id);
    expect(unchanged).toMatchObject({
      name: "Actualizacion parcial",
      revision: 1,
    });
    expect(unchanged?.variants.map((variant) => variant.name)).toEqual(["Anterior"]);
    expect(unchanged?.keywords.map((keyword) => keyword.value)).toEqual(["Anterior", "Original"]);
  });
});
