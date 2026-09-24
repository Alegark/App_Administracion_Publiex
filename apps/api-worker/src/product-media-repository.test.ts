import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { applyMigrations } from "./migrate";
import {
  DuplicateMediaKeyError,
  ProductMediaAltTextError,
  ProductMediaOrderConflictError,
  ProductMediaRepository,
  ProductMediaValidationError,
} from "./product-media-repository";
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

describe("ProductMediaRepository", () => {
  async function repository() {
    const executor = sqliteExecutor();
    await applyMigrations(executor, loadMigrations());
    await executor.execute(
      `INSERT INTO categories (id, legacy_id, name, slug, is_active, revision, created_at, updated_at)
       VALUES (?, NULL, ?, ?, 1, 1, ?, ?)`,
      [
        "category-1",
        "Carteleras",
        "carteleras",
        "2026-08-20T00:00:00.000Z",
        "2026-08-20T00:00:00.000Z",
      ],
    );
    await executor.execute(
      `INSERT INTO products (id, category_id, name, slug, base_price_minor_usd, revision, created_at, updated_at)
       VALUES (?, ?, ?, ?, 100, 1, ?, ?)`,
      [
        "product-1",
        "category-1",
        "Uno",
        "uno",
        "2026-08-20T00:00:00.000Z",
        "2026-08-20T00:00:00.000Z",
      ],
    );
    await executor.execute(
      `INSERT INTO products (id, category_id, name, slug, base_price_minor_usd, revision, created_at, updated_at)
       VALUES (?, ?, ?, ?, 100, 1, ?, ?)`,
      [
        "product-2",
        "category-1",
        "Dos",
        "dos",
        "2026-08-20T00:00:00.000Z",
        "2026-08-20T00:00:00.000Z",
      ],
    );
    let uuidCounter = 0;
    const repo = new ProductMediaRepository(executor, {
      nowIso: () => "2026-08-20T00:00:00.000Z",
      uuid: () => `media-${++uuidCounter}`,
    });
    return { executor, repository: repo };
  }

  function executorFailingOn(
    predicate: (sql: string) => boolean,
    message: string,
    executor: TursoExecutor,
  ) {
    return {
      ...executor,
      async transaction<T>(callback: (executor: TursoExecutor) => Promise<T>) {
        return executor.transaction!(async (transaction) =>
          callback({
            ...transaction,
            async execute(sql, args) {
              if (predicate(sql)) throw new Error(message);
              return transaction.execute(sql, args);
            },
          }),
        );
      },
    } satisfies TursoExecutor;
  }

  const input = (r2Key: string, productId = "product-1") => ({
    product_id: productId,
    r2_key: r2Key,
    bucket_scope: "staging",
    mime_type: "image/webp",
    size_bytes: 1024,
    width: 800,
    height: 600,
    checksum_sha256: "a".repeat(64),
    original_filename: `${r2Key}.webp`,
    alt_text: "Cartelera",
  });

  it("attaches the first image as cover and the second after it", async () => {
    const { repository: repo } = await repository();

    const first = await repo.attach(input("products/product-1/media-1.webp"), "owner", "req-1");
    const second = await repo.attach(input("products/product-1/media-2.webp"), "owner", "req-2");

    expect(first.sort_order).toBe(0);
    expect(first.is_cover).toBe(true);
    expect(second.sort_order).toBe(1);
    expect(second.is_cover).toBe(false);
  });

  it("rejects duplicate keys and invalid checksums or dimensions", async () => {
    const { repository: repo } = await repository();
    await repo.attach(input("products/product-1/media-1.webp"), "owner", "req-3");

    await expect(
      repo.attach(input("products/product-1/media-1.webp"), "owner", "req-4"),
    ).rejects.toBeInstanceOf(DuplicateMediaKeyError);
    await expect(
      repo.attach(
        { ...input("products/product-1/media-3.webp"), checksum_sha256: "not-a-sha" },
        "owner",
        "req-5",
      ),
    ).rejects.toBeInstanceOf(ProductMediaValidationError);
    await expect(
      repo.attach({ ...input("products/product-1/media-4.webp"), width: 0 }, "owner", "req-6"),
    ).rejects.toBeInstanceOf(ProductMediaValidationError);
  });

  it("maps concurrent unique conflicts to domain errors and never exposes SQLite errors", async () => {
    const { executor } = await repository();
    const keyConflict = new ProductMediaRepository(
      executorFailingOn(
        (sql) => sql.includes("INSERT INTO media_objects"),
        "UNIQUE constraint failed: media_objects.r2_key",
        executor,
      ),
      { nowIso: () => "2026-08-20T00:00:00.000Z", uuid: () => "media-race-key" },
    );
    await expect(
      keyConflict.attach(input("products/product-1/race.webp"), "owner", "req-race-key"),
    ).rejects.toBeInstanceOf(DuplicateMediaKeyError);

    const orderConflict = new ProductMediaRepository(
      executorFailingOn(
        (sql) => sql.includes("INSERT INTO product_media"),
        "UNIQUE constraint failed: product_media.product_id, product_media.sort_order",
        executor,
      ),
      { nowIso: () => "2026-08-20T00:00:00.000Z", uuid: () => "media-race-order" },
    );
    await expect(
      orderConflict.attach(input("products/product-1/race-order.webp"), "owner", "req-race-order"),
    ).rejects.toBeInstanceOf(ProductMediaOrderConflictError);
  });

  it("enforces checksum, alt text and status invariants in SQLite", async () => {
    const { executor } = await repository();
    const insert = (id: string, checksum: string, status: string, deletedAt: string | null) =>
      executor.execute(
        `INSERT INTO media_objects (
           id, r2_key, bucket_scope, mime_type, size_bytes, width, height,
           checksum_sha256, original_filename, status, created_by, created_at,
           updated_at, deleted_at
         ) VALUES (?, ?, 'staging', 'image/webp', 1, 1, 1, ?, 'x.webp', ?, 'owner', ?, ?, ?)`,
        [id, checksum, status, "2026-08-20T00:00:00.000Z", "2026-08-20T00:00:00.000Z", deletedAt],
      );

    await expect(insert("invalid-uppercase", "A".repeat(64), "ready", null)).rejects.toThrow();
    await expect(insert("invalid-symbol", `${"a".repeat(63)}!`, "ready", null)).rejects.toThrow();
    await expect(
      insert("invalid-status-null", "a".repeat(64), "pending_delete", null),
    ).rejects.toThrow();
    await expect(
      insert("invalid-status-ready", "a".repeat(64), "ready", "2026-08-20T00:00:00.000Z"),
    ).rejects.toThrow();
    await expect(
      executor.execute(
        `INSERT INTO media_objects (
           id, r2_key, bucket_scope, mime_type, size_bytes, width, height,
           checksum_sha256, original_filename, status, created_by, created_at, updated_at, deleted_at
         ) VALUES ('invalid-alt', 'products/product-1/invalid-alt.webp', 'staging', 'image/webp', 1, 1, 1, ?, 'x.webp', 'ready', 'owner', ?, ?, NULL)`,
        ["a".repeat(64), "2026-08-20T00:00:00.000Z", "2026-08-20T00:00:00.000Z"],
      ),
    ).resolves.toMatchObject({ rowsAffected: 1 });
    await expect(
      executor.execute(
        "INSERT INTO product_media (product_id, media_id, sort_order, is_cover, alt_text) VALUES (?, ?, 0, 1, ?)",
        ["product-1", "invalid-alt", "x".repeat(1001)],
      ),
    ).rejects.toThrow();
  });

  it("lists active media in order and isolates products", async () => {
    const { repository: repo } = await repository();
    const first = await repo.attach(input("products/product-1/media-1.webp"), "owner", "req-7");
    const second = await repo.attach(input("products/product-1/media-2.webp"), "owner", "req-8");
    await repo.attach(input("products/product-2/media-3.webp", "product-2"), "owner", "req-9");

    const media = await repo.list("product-1");
    expect(media.map((item) => item.media_id)).toEqual([first.media_id, second.media_id]);
    expect(await repo.list("product-2")).toHaveLength(1);
  });

  it("reorders the complete set atomically and rejects partial or foreign sets", async () => {
    const { repository: repo } = await repository();
    const first = await repo.attach(input("products/product-1/media-1.webp"), "owner", "req-10");
    const second = await repo.attach(input("products/product-1/media-2.webp"), "owner", "req-11");

    await repo.reorder("product-1", [second.media_id, first.media_id], "owner", "req-12");
    expect((await repo.list("product-1")).map((item) => item.media_id)).toEqual([
      second.media_id,
      first.media_id,
    ]);

    await expect(repo.reorder("product-1", [second.media_id], "owner", "req-13")).rejects.toThrow(
      "conjunto",
    );
    await expect(
      repo.reorder("product-1", [second.media_id, "foreign"], "owner", "req-14"),
    ).rejects.toThrow("conjunto");
    expect((await repo.list("product-1")).map((item) => item.media_id)).toEqual([
      second.media_id,
      first.media_id,
    ]);
  });

  it("changes cover and promotes the first remaining image after soft delete", async () => {
    const { repository: repo, executor } = await repository();
    const first = await repo.attach(input("products/product-1/media-1.webp"), "owner", "req-15");
    await repo.attach(input("products/product-1/media-2.webp"), "owner", "req-16");
    const third = await repo.attach(input("products/product-1/media-3.webp"), "owner", "req-17");

    await repo.setCover("product-1", third.media_id, "owner", "req-18");
    expect((await repo.list("product-1")).find((item) => item.is_cover)?.media_id).toBe(
      third.media_id,
    );
    await repo.softDelete("product-1", third.media_id, "owner", "req-19");
    const remaining = await repo.list("product-1");
    expect(remaining.map((item) => item.sort_order)).toEqual([0, 1]);
    expect(remaining.find((item) => item.is_cover)?.media_id).toBe(first.media_id);

    const relation = await executor.execute(
      "SELECT COUNT(*) AS total FROM product_media WHERE media_id = ?",
      [third.media_id],
    );
    expect(Number(relation.rows[0]?.total)).toBe(0);
    const tombstone = await executor.execute(
      "SELECT status, deleted_at FROM media_objects WHERE id = ?",
      [third.media_id],
    );
    expect(tombstone.rows[0]).toMatchObject({ status: "pending_delete" });
    expect(tombstone.rows[0]?.deleted_at).toBeTruthy();
  });

  it("updates and clears alternative text without changing media order", async () => {
    const { repository: repo } = await repository();
    const first = await repo.attach(input("products/product-1/alt.webp"), "owner", "req-alt-1");

    const updated = await repo.updateAltText(
      "product-1",
      first.media_id,
      { alt_text: "  Vista frontal  " },
      "owner",
      "req-alt-2",
    );
    expect(updated.alt_text).toBe("Vista frontal");
    expect(updated.sort_order).toBe(0);
    expect(updated.is_cover).toBe(true);

    const cleared = await repo.updateAlt(
      "product-1",
      first.media_id,
      { alt_text: null },
      "owner",
      "req-alt-3",
    );
    expect(cleared.alt_text).toBeNull();
    await expect(
      repo.updateAltText(
        "product-1",
        first.media_id,
        { alt_text: "x".repeat(1001) },
        "owner",
        "req-alt-4",
      ),
    ).rejects.toBeInstanceOf(ProductMediaAltTextError);
  });

  it("preserves the existing cover when deleting a non-cover image", async () => {
    const { repository: repo } = await repository();
    const first = await repo.attach(input("products/product-1/media-1.webp"), "owner", "req-21");
    const second = await repo.attach(input("products/product-1/media-2.webp"), "owner", "req-22");
    await repo.softDelete("product-1", second.media_id, "owner", "req-23");

    const remaining = await repo.list("product-1");
    expect(remaining).toHaveLength(1);
    expect(remaining[0]?.is_cover).toBe(true);
    expect(remaining[0]?.media_id).toBe(first.media_id);
  });

  it("rolls back attach when audit fails", async () => {
    const { repository: repo, executor } = await repository();
    const failing: TursoExecutor = {
      ...executor,
      async transaction<T>(callback: (executor: TursoExecutor) => Promise<T>) {
        return executor.transaction!(async (transaction) => {
          const wrapped: TursoExecutor = {
            ...transaction,
            async execute(sql, args) {
              if (sql.includes("INSERT INTO audit_log")) throw new Error("audit failed");
              return transaction.execute(sql, args);
            },
          };
          return callback(wrapped);
        });
      },
    };
    const failingRepo = new ProductMediaRepository(failing, {
      nowIso: () => "2026-08-20T00:00:00.000Z",
      uuid: () => "media-failing",
    });

    await expect(
      failingRepo.attach(input("products/product-1/failing.webp"), "owner", "req-20"),
    ).rejects.toThrow("audit failed");
    expect(await repo.list("product-1")).toHaveLength(0);
  });

  it("rolls back reorder, cover changes and soft deletes when audit fails", async () => {
    const { executor, repository: repo } = await repository();
    const first = await repo.attach(input("products/product-1/rollback-1.webp"), "owner", "req-24");
    const second = await repo.attach(
      input("products/product-1/rollback-2.webp"),
      "owner",
      "req-25",
    );

    const failingExecutor = executorFailingOn(
      (sql) => sql.includes("INSERT INTO audit_log"),
      "audit failed",
      executor,
    );
    const failingRepo = new ProductMediaRepository(failingExecutor, {
      nowIso: () => "2026-08-20T00:00:00.000Z",
      uuid: () => "rollback-audit",
    });

    await expect(
      failingRepo.reorder("product-1", [second.media_id, first.media_id], "owner", "req-26"),
    ).rejects.toThrow("audit failed");
    expect((await repo.list("product-1")).map((item) => item.media_id)).toEqual([
      first.media_id,
      second.media_id,
    ]);

    await expect(
      failingRepo.setCover("product-1", second.media_id, "owner", "req-27"),
    ).rejects.toThrow("audit failed");
    expect((await repo.list("product-1")).find((item) => item.is_cover)?.media_id).toBe(
      first.media_id,
    );

    await expect(
      failingRepo.softDelete("product-1", second.media_id, "owner", "req-28"),
    ).rejects.toThrow("audit failed");
    expect(await repo.list("product-1")).toHaveLength(2);
  });
});
