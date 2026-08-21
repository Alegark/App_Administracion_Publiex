import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { applyMigrations } from "./migrate";
import { CategoryRepository } from "./category-repository";
import { MediaRepository } from "./media-repository";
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
    async transaction<T>(callback: (executor: TursoExecutor) => Promise<T>): Promise<T> {
      return callback(transactionExecutor);
    },
  };
  return {
    execute,
    async transaction<T>(callback: (executor: TursoExecutor) => Promise<T>): Promise<T> {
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

function migrations() {
  const dir = fileURLToPath(new URL("../turso/migrations", import.meta.url));
  return readdirSync(dir)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => ({
      version: name.split("_")[0] ?? "",
      sql: readFileSync(path.join(dir, name), "utf8"),
    }));
}

describe("MediaRepository", () => {
  it("guarda metadatos, ordena, cambia portada y conserva borrado recuperable", async () => {
    const executor = sqliteExecutor();
    await applyMigrations(executor, migrations());
    let sequence = 0;
    const clock = { nowIso: () => "2026-08-20T00:00:00.000Z", uuid: () => `id-${++sequence}` };
    const category = await new CategoryRepository(executor, clock).create(
      { name: "Catálogo" },
      "owner",
      "req-cat",
    );
    await executor.execute(
      `INSERT INTO products (id, category_id, name, slug, base_price_minor_usd, revision, created_at, updated_at)
       VALUES (?, ?, ?, ?, 0, 1, ?, ?)`,
      [
        "product-1",
        category.id,
        "Producto",
        "producto",
        "2026-08-20T00:00:00.000Z",
        "2026-08-20T00:00:00.000Z",
      ],
    );
    const repository = new MediaRepository(executor, clock);
    await repository.attach({
      id: "media-1",
      r2_key: "products/product-1/media-1/a.png",
      bucket_scope: "staging-private",
      mime_type: "image/png",
      size_bytes: 12,
      checksum_sha256: "a".repeat(64),
      original_filename: "a.png",
      created_by: "owner",
      relation: "product",
      entity_id: "product-1",
      alt_text: "Portada",
    });
    await repository.attach({
      id: "media-2",
      r2_key: "products/product-1/media-2/b.png",
      bucket_scope: "staging-private",
      mime_type: "image/png",
      size_bytes: 13,
      checksum_sha256: "b".repeat(64),
      original_filename: "b.png",
      created_by: "owner",
      relation: "product",
      entity_id: "product-1",
    });
    expect(await repository.listProduct("product-1", (id) => `/media/${id}`)).toMatchObject([
      { id: "media-1", sort_order: 0, is_cover: true },
      { id: "media-2", sort_order: 1, is_cover: false },
    ]);
    await repository.patchProduct("product-1", "media-2", {
      sort_order: 0,
      is_cover: true,
      alt_text: "Nueva portada",
    });
    expect(await repository.listProduct("product-1", (id) => `/media/${id}`)).toMatchObject([
      { id: "media-2", sort_order: 0, is_cover: true, alt_text: "Nueva portada" },
      { id: "media-1", sort_order: 1, is_cover: false },
    ]);
    await repository.softDelete("product_media", "product_id", "product-1", "media-1");
    expect(await repository.listProduct("product-1", (id) => `/media/${id}`)).toHaveLength(1);
    expect(
      await executor.execute("SELECT status FROM media_objects WHERE id = ?", ["media-1"]),
    ).toMatchObject({ rows: [{ status: "deleted" }] });
  });
});
