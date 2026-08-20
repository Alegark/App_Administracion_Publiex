import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { applyMigrations } from "./migrate";
import { CategoryRepository } from "./category-repository";
import { ProductRepository } from "./product-repository";
import type { TursoExecutor } from "./turso";

function sqliteExecutor(): TursoExecutor {
  const db = new DatabaseSync(":memory:");
  const execute = async (sql: string, args: readonly unknown[] = []) => {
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
  it("persiste el producto completo y conserva cero como Gratis", async () => {
    const executor = sqliteExecutor();
    await applyMigrations(executor, loadMigrations());
    let uuidCounter = 0;
    const clock = {
      nowIso: () => "2026-08-20T00:00:00.000Z",
      uuid: () => `product-${++uuidCounter}`,
    };
    const categories = new CategoryRepository(executor, clock);
    const category = await categories.create({ name: "Habladores" }, "owner", "category-request");
    const repository = new ProductRepository(executor, clock);

    const created = await repository.create(
      {
        category_id: category.id,
        name: " Hablador de Pared ",
        base_price_minor_usd: 400,
        description: "Fabricado bajo pedido",
        lead_time_min_days: 2,
        lead_time_max_days: 5,
        lead_time_basis: "calendar_days",
        is_web_visible: true,
        web_available_quantity: 0,
        variants: [
          {
            name: "Reparación",
            price_minor_usd: 0,
            measurements_text: "A medida",
            is_active: true,
          },
        ],
        keywords: ["Hablador", "Pared"],
        quantity_discounts: [{ minimum_quantity: 10, amount_off_minor_usd: 25, is_active: true }],
      },
      "owner",
      "product-request",
    );

    expect(created.slug).toBe("hablador-de-pared");
    expect(created.base_price_minor_usd).toBe(400);
    expect(created.web_available_quantity).toBe(0);
    expect(created.variants[0]).toMatchObject({ name: "Reparación", price_minor_usd: 0 });
    expect(created.keywords.map((keyword) => keyword.normalized_value)).toEqual([
      "hablador",
      "pared",
    ]);
    expect(created.quantity_discounts[0]).toMatchObject({
      minimum_quantity: 10,
      amount_off_minor_usd: 25,
    });

    const list = await repository.list({
      visibility: "web",
      availability: "encargo",
      limit: 50,
      offset: 0,
    });
    expect(list.total).toBe(1);
    expect(list.products[0]?.variant_count).toBe(1);
  });

  it("actualiza campos y colecciones con revision optimista", async () => {
    const executor = sqliteExecutor();
    await applyMigrations(executor, loadMigrations());
    const clock = {
      nowIso: () => "2026-08-20T00:00:00.000Z",
      uuid: (() => {
        let counter = 0;
        return () => `id-${++counter}`;
      })(),
    };
    const category = await new CategoryRepository(executor, clock).create(
      { name: "Carteleras" },
      "owner",
      "category-request",
    );
    const repository = new ProductRepository(executor, clock);
    const created = await repository.create(
      {
        category_id: category.id,
        name: "Cartelera",
        base_price_minor_usd: 8000,
        variants: [{ name: "Base", price_minor_usd: 8000 }],
      },
      "owner",
      "create-request",
    );
    const variant = created.variants[0];
    expect(variant).toBeDefined();

    const updated = await repository.update(
      created.id,
      {
        name: "Cartelera grande",
        variants: [
          { id: variant?.id, name: "Base", price_minor_usd: 9000, is_active: true },
          { name: "Premium", price_minor_usd: 12000, acrylic_color: "Azul" },
        ],
        keywords: ["Cartelera", "Grande"],
        quantity_discounts: [{ minimum_quantity: 5, amount_off_minor_usd: 100 }],
      },
      created.revision,
      "owner",
      "update-request",
    );

    expect(updated.revision).toBe(2);
    expect(updated.name).toBe("Cartelera grande");
    expect(updated.variants.map((item) => item.name)).toEqual(["Base", "Premium"]);
    expect(updated.variants[0]?.id).toBe(variant?.id);
    expect(updated.quantity_discounts).toHaveLength(1);
    await expect(
      repository.update(
        created.id,
        { is_active: false },
        created.revision,
        "owner",
        "stale-request",
      ),
    ).rejects.toThrow("modificado");
  });
});
