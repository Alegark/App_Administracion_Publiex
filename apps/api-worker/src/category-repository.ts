import type { Category, CreateCategoryRequest, PatchCategoryRequest } from "@publiex/api-contract";
import { normalizeCategorySlug } from "@publiex/api-contract";

import {
  inTransaction,
  RecordNotFoundError,
  RevisionConflictError,
  systemClock,
  TursoUnavailableError,
} from "./turso";
import type { SqlRow, TursoClock, TursoExecutor } from "./turso";

export class CategorySlugConflictError extends Error {
  constructor() {
    super("El slug de la categoria ya esta en uso.");
    this.name = "CategorySlugConflictError";
  }
}

export class CategoryValidationError extends Error {
  constructor() {
    super("La categoria no tiene datos validos.");
    this.name = "CategoryValidationError";
  }
}

function normalizeName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function rowToCategory(row: SqlRow): Category {
  return {
    id: String(row.id),
    legacy_id: row.legacy_id === null || row.legacy_id === undefined ? null : Number(row.legacy_id),
    name: String(row.name),
    slug: String(row.slug),
    is_active: Number(row.is_active) === 1,
    revision: Number(row.revision),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export class CategoryRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock = systemClock,
  ) {}

  async list(): Promise<Category[]> {
    const result = await this.executor.execute(
      `SELECT id, legacy_id, name, slug, is_active, revision, created_at, updated_at
       FROM categories
       ORDER BY is_active DESC, name COLLATE NOCASE ASC`,
    );
    return result.rows.map(rowToCategory);
  }

  async get(id: string): Promise<Category | undefined> {
    const result = await this.executor.execute(
      `SELECT id, legacy_id, name, slug, is_active, revision, created_at, updated_at
       FROM categories WHERE id = ?`,
      [id],
    );
    const row = result.rows[0];
    return row ? rowToCategory(row) : undefined;
  }

  async create(input: CreateCategoryRequest, actor: string, requestId: string): Promise<Category> {
    const name = normalizeName(input.name);
    const slug = normalizeCategorySlug(input.slug ?? input.name);
    if (!name || !slug) throw new CategoryValidationError();
    const now = this.clock.nowIso();
    const id = this.clock.uuid();

    return inTransaction(this.executor, async (transaction) => {
      await this.assertSlugAvailable(transaction, slug);
      const insert = await transaction.execute(
        `INSERT INTO categories (
           id, legacy_id, name, slug, is_active, revision, created_at, updated_at
         ) VALUES (?, NULL, ?, ?, 1, 1, ?, ?)`,
        [id, name, slug, now, now],
      );
      if (insert.rowsAffected !== 1) throw new TursoUnavailableError();

      await this.audit(actor, id, "create", requestId, now, transaction);
      const created = await this.getWithExecutor(transaction, id);
      if (!created) throw new TursoUnavailableError();
      return created;
    });
  }

  async update(
    id: string,
    patch: PatchCategoryRequest,
    expectedRevision: number,
    actor: string,
    requestId: string,
  ): Promise<Category> {
    return inTransaction(this.executor, async (transaction) => {
      const current = await this.getWithExecutor(transaction, id);
      if (!current) throw new RecordNotFoundError();

      const assignments: string[] = [];
      const values: unknown[] = [];
      if (Object.prototype.hasOwnProperty.call(patch, "name")) {
        const name = normalizeName(patch.name);
        if (!name) throw new CategoryValidationError();
        assignments.push("name = ?");
        values.push(name);
      }
      if (Object.prototype.hasOwnProperty.call(patch, "slug")) {
        const slug = normalizeCategorySlug(patch.slug ?? "");
        if (!slug) throw new CategoryValidationError();
        await this.assertSlugAvailable(transaction, slug, id);
        assignments.push("slug = ?");
        values.push(slug);
      }
      if (Object.prototype.hasOwnProperty.call(patch, "is_active")) {
        assignments.push("is_active = ?");
        values.push(patch.is_active === true ? 1 : 0);
      }
      if (assignments.length === 0) throw new CategoryValidationError();

      const now = this.clock.nowIso();
      const result = await transaction.execute(
        `UPDATE categories SET ${assignments.join(", ")}, revision = revision + 1, updated_at = ?
         WHERE id = ? AND revision = ?`,
        [...values, now, id, expectedRevision],
      );
      if (result.rowsAffected !== 1) {
        const latest = await this.getWithExecutor(transaction, id);
        if (!latest) throw new RecordNotFoundError();
        throw new RevisionConflictError();
      }

      await this.audit(actor, id, "update", requestId, now, transaction);
      const updated = await this.getWithExecutor(transaction, id);
      if (!updated) throw new TursoUnavailableError();
      return updated;
    });
  }

  private async assertSlugAvailable(
    executor: TursoExecutor,
    slug: string,
    excludedId?: string,
  ): Promise<void> {
    const result = await executor.execute(
      excludedId
        ? "SELECT id FROM categories WHERE slug = ? AND id <> ?"
        : "SELECT id FROM categories WHERE slug = ?",
      excludedId ? [slug, excludedId] : [slug],
    );
    if (result.rows.length > 0) throw new CategorySlugConflictError();
  }

  private async getWithExecutor(
    executor: TursoExecutor,
    id: string,
  ): Promise<Category | undefined> {
    const result = await executor.execute(
      `SELECT id, legacy_id, name, slug, is_active, revision, created_at, updated_at
       FROM categories WHERE id = ?`,
      [id],
    );
    const row = result.rows[0];
    return row ? rowToCategory(row) : undefined;
  }

  private async audit(
    actor: string,
    entityId: string,
    action: "create" | "update",
    requestId: string,
    occurredAt: string,
    executor: TursoExecutor = this.executor,
  ): Promise<void> {
    await executor.execute(
      `INSERT INTO audit_log
       (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [this.clock.uuid(), actor, "categories", entityId, action, occurredAt, requestId],
    );
  }
}
