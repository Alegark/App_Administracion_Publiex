import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { applyMigrations } from "./migrate";
import { DocumentFileRepository } from "./document-file-repository";
import { RecordNotFoundError } from "./turso";
import type { TursoClock, TursoExecutor } from "./turso";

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
  const directory = fileURLToPath(new URL("../turso/migrations", import.meta.url));
  return readdirSync(directory)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => ({
      version: name.split("_")[0] ?? "",
      sql: readFileSync(path.join(directory, name), "utf8"),
    }));
}

async function setup() {
  const executor = sqliteExecutor();
  await applyMigrations(executor, loadMigrations());
  await executor.execute(
    `INSERT INTO quotes (
       id, document_number, status, customer_name_snapshot, contact_phone_snapshot,
       currency, business_date, items_subtotal_minor, general_discount_minor,
       tax_enabled, tax_rate_basis_points, tax_minor, total_minor, revision,
       created_by, updated_by, created_at, updated_at
     ) VALUES (?, ?, 'open', ?, ?, 'USD', ?, 100, 0, 0, 0, 0, 100, 1, ?, ?, ?, ?)`,
    [
      "quote-1",
      "00001",
      "Cliente",
      "+584121234567",
      "2026-08-31",
      "owner",
      "owner",
      "2026-08-31T00:00:00.000Z",
      "2026-08-31T00:00:00.000Z",
    ],
  );
  let sequence = 0;
  const clock: TursoClock = {
    nowIso: () => "2026-08-31T12:00:00.000Z",
    uuid: () => `doc-${++sequence}`,
  };
  return { executor, clock, repository: new DocumentFileRepository(executor, clock) };
}

const metadata = {
  document_type: "quote" as const,
  document_id: "quote-1",
  r2_key: "documents/quote/quote-1/file-1.pdf",
  bucket_scope: "private",
  mime_type: "application/pdf" as const,
  size_bytes: 8,
  checksum_sha256: "a".repeat(64),
  original_filename: "presupuesto-00001.pdf",
};

describe("DocumentFileRepository", () => {
  it("asocia PDFs a un documento y nunca expone la clave R2", async () => {
    const { repository } = await setup();
    const file = await repository.attach(metadata, "owner", "request-1", "file-1");

    expect(file).toMatchObject({
      id: "file-1",
      document_type: "quote",
      document_id: "quote-1",
      original_filename: "presupuesto-00001.pdf",
      status: "ready",
    });
    expect(file).not.toHaveProperty("r2_key");
    expect(await repository.list("quote", "quote-1")).toHaveLength(1);
  });

  it("marca el tombstone antes de borrar el objeto y rechaza referencias inexistentes", async () => {
    const { repository } = await setup();
    await repository.attach(metadata, "owner", "request-1", "file-1");

    const target = await repository.softDelete("quote", "quote-1", "file-1", "owner", "request-2");
    expect(target).toEqual({ file_id: "file-1", r2_key: metadata.r2_key });
    expect(await repository.list("quote", "quote-1")).toEqual([]);
    await expect(
      repository.softDelete("quote", "quote-1", "file-1", "owner", "request-3"),
    ).rejects.toBeInstanceOf(RecordNotFoundError);
  });

  it("no permite adjuntar a un documento que no existe", async () => {
    const { repository } = await setup();
    await expect(
      repository.attach({ ...metadata, document_id: "missing" }, "owner", "request-1", "file-1"),
    ).rejects.toBeInstanceOf(RecordNotFoundError);
  });
});
