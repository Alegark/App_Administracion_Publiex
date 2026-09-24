import {
  isAttachProductMediaRequest,
  isUpdateProductMediaRequest,
  type AttachProductMediaRequest,
  type UpdateProductMediaRequest,
  type MediaObject,
  type ProductMedia,
  type ProductMediaStatus,
} from "@publiex/api-contract";

import { inTransaction, RecordNotFoundError, systemClock, TursoUnavailableError } from "./turso";
import type { SqlRow, TursoClock, TursoExecutor } from "./turso";
import type { MediaDeletionTarget } from "./media-cleanup";

export class ProductMediaValidationError extends Error {
  constructor() {
    super("Los metadatos de imagen no son validos.");
    this.name = "ProductMediaValidationError";
  }
}

export class DuplicateMediaKeyError extends Error {
  constructor() {
    super("La clave R2 ya esta asociada a otro objeto.");
    this.name = "DuplicateMediaKeyError";
  }
}

export class ProductMediaOrderConflictError extends Error {
  constructor() {
    super("La posicion de la imagen fue ocupada por otra operacion; reintenta.");
    this.name = "ProductMediaOrderConflictError";
  }
}

export class ProductMediaSetError extends Error {
  constructor() {
    super("El reordenamiento debe incluir el conjunto activo completo.");
    this.name = "ProductMediaSetError";
  }
}

export class ProductMediaAltTextError extends Error {
  constructor() {
    super("El texto alternativo de la imagen no es valido.");
    this.name = "ProductMediaAltTextError";
  }
}

function rowToMedia(row: SqlRow): MediaObject {
  return {
    id: String(row.media_id),
    r2_key: String(row.r2_key),
    bucket_scope: String(row.bucket_scope),
    mime_type: String(row.mime_type),
    size_bytes: Number(row.size_bytes),
    width: Number(row.width),
    height: Number(row.height),
    checksum_sha256: String(row.checksum_sha256),
    original_filename: String(row.original_filename),
    status: String(row.status) as ProductMediaStatus,
    created_by: String(row.created_by),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    deleted_at:
      row.deleted_at === null || row.deleted_at === undefined ? null : String(row.deleted_at),
  };
}

function rowToProductMedia(row: SqlRow): ProductMedia {
  return {
    product_id: String(row.product_id),
    media_id: String(row.media_id),
    sort_order: Number(row.sort_order),
    is_cover: Number(row.is_cover) === 1,
    alt_text: row.alt_text === null || row.alt_text === undefined ? null : String(row.alt_text),
    media: rowToMedia(row),
  };
}

function validText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function mapConstraintError(error: unknown): never {
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes("media_objects.r2_key")) throw new DuplicateMediaKeyError();
  if (message.includes("product_media.product_id, product_media.sort_order")) {
    throw new ProductMediaOrderConflictError();
  }
  throw error;
}

function validateAttach(input: AttachProductMediaRequest): void {
  if (!isAttachProductMediaRequest(input)) {
    throw new ProductMediaValidationError();
  }
}

function validateAltText(input: UpdateProductMediaRequest): void {
  if (!isUpdateProductMediaRequest(input)) {
    throw new ProductMediaAltTextError();
  }
}

const MEDIA_SELECT = `
  SELECT pm.product_id, pm.media_id, pm.sort_order, pm.is_cover, pm.alt_text,
         mo.id AS media_id, mo.r2_key, mo.bucket_scope, mo.mime_type,
         mo.size_bytes, mo.width, mo.height, mo.checksum_sha256,
         mo.original_filename, mo.status, mo.created_by, mo.created_at,
         mo.updated_at, mo.deleted_at
    FROM product_media pm
    JOIN media_objects mo ON mo.id = pm.media_id`;

export class ProductMediaRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock = systemClock,
  ) {}

  async attach(
    input: AttachProductMediaRequest,
    actor: string,
    requestId: string,
    mediaId?: string,
  ): Promise<ProductMedia> {
    validateAttach(input);
    return inTransaction(this.executor, (transaction) =>
      this.attachInTransaction(transaction, input, actor, requestId, mediaId),
    );
  }

  /** Persists metadata inside a transaction owned by a caller such as an upload/idempotency flow. */
  async attachInTransaction(
    transaction: TursoExecutor,
    input: AttachProductMediaRequest,
    actor: string,
    requestId: string,
    mediaId = this.clock.uuid(),
  ): Promise<ProductMedia> {
    validateAttach(input);
    return (async () => {
      await this.assertProduct(transaction, input.product_id.trim());
      const duplicate = await transaction.execute("SELECT id FROM media_objects WHERE r2_key = ?", [
        input.r2_key.trim(),
      ]);
      if (duplicate.rows.length > 0) throw new DuplicateMediaKeyError();
      const order = await transaction.execute(
        `SELECT COALESCE(MAX(pm.sort_order), -1) + 1 AS next_order
           FROM product_media pm
           JOIN media_objects mo ON mo.id = pm.media_id
          WHERE pm.product_id = ? AND mo.deleted_at IS NULL AND mo.status = 'ready'`,
        [input.product_id.trim()],
      );
      const sortOrder = Number(order.rows[0]?.next_order ?? 0);
      const first = sortOrder === 0;
      const now = this.clock.nowIso();
      let mediaInsert;
      try {
        mediaInsert = await transaction.execute(
          `INSERT INTO media_objects (
             id, r2_key, bucket_scope, mime_type, size_bytes, width, height,
             checksum_sha256, original_filename, status, created_by, created_at,
             updated_at, deleted_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ready', ?, ?, ?, NULL)`,
          [
            mediaId,
            input.r2_key.trim(),
            input.bucket_scope.trim(),
            input.mime_type.trim(),
            input.size_bytes,
            input.width,
            input.height,
            input.checksum_sha256,
            input.original_filename.trim(),
            actor,
            now,
            now,
          ],
        );
      } catch (error) {
        mapConstraintError(error);
      }
      if (mediaInsert.rowsAffected !== 1) throw new TursoUnavailableError();
      let relationInsert;
      try {
        relationInsert = await transaction.execute(
          `INSERT INTO product_media (product_id, media_id, sort_order, is_cover, alt_text)
           VALUES (?, ?, ?, ?, ?)`,
          [
            input.product_id.trim(),
            mediaId,
            sortOrder,
            first ? 1 : 0,
            input.alt_text?.trim() || null,
          ],
        );
      } catch (error) {
        mapConstraintError(error);
      }
      if (relationInsert.rowsAffected !== 1) throw new TursoUnavailableError();
      await this.audit(actor, mediaId, "create", requestId, now, transaction);
      const result = await this.getActiveById(transaction, input.product_id.trim(), mediaId);
      if (!result) throw new TursoUnavailableError();
      return result;
    })();
  }

  async attachMetadata(
    input: AttachProductMediaRequest,
    actor: string,
    requestId: string,
  ): Promise<ProductMedia> {
    return this.attach(input, actor, requestId);
  }

  async list(productId: string): Promise<readonly ProductMedia[]> {
    const result = await this.executor.execute(
      `${MEDIA_SELECT}
       WHERE pm.product_id = ? AND mo.deleted_at IS NULL AND mo.status = 'ready'
       ORDER BY pm.sort_order ASC, pm.media_id ASC`,
      [productId],
    );
    return result.rows.map(rowToProductMedia);
  }

  async listActive(productId: string): Promise<readonly ProductMedia[]> {
    return this.list(productId);
  }

  async getActive(productId: string, mediaId: string): Promise<ProductMedia | undefined> {
    return this.getActiveById(this.executor, productId, mediaId);
  }

  async reorder(
    productId: string,
    mediaIds: readonly string[],
    actor: string,
    requestId: string,
  ): Promise<void> {
    if (
      !Array.isArray(mediaIds) ||
      mediaIds.some((id) => !validText(id)) ||
      new Set(mediaIds).size !== mediaIds.length
    ) {
      throw new ProductMediaSetError();
    }
    await inTransaction(this.executor, async (transaction) => {
      const current = await this.activeRows(transaction, productId);
      if (
        current.length !== mediaIds.length ||
        current.some((item) => !mediaIds.includes(item.media_id))
      ) {
        throw new ProductMediaSetError();
      }
      const now = this.clock.nowIso();
      const offset = current.length + 1;
      await transaction.execute(
        "UPDATE product_media SET sort_order = sort_order + ? WHERE product_id = ?",
        [offset, productId],
      );
      for (const [index, mediaId] of mediaIds.entries()) {
        await transaction.execute(
          "UPDATE product_media SET sort_order = ? WHERE product_id = ? AND media_id = ?",
          [index, productId, mediaId],
        );
      }
      await this.audit(actor, productId, "update", requestId, now, transaction);
    });
  }

  async reorderAll(
    productId: string,
    mediaIds: readonly string[],
    actor: string,
    requestId: string,
  ): Promise<void> {
    return this.reorder(productId, mediaIds, actor, requestId);
  }

  async setCover(
    productId: string,
    mediaId: string,
    actor: string,
    requestId: string,
  ): Promise<ProductMedia> {
    return inTransaction(this.executor, async (transaction) => {
      const target = await this.getActiveById(transaction, productId, mediaId);
      if (!target) throw new RecordNotFoundError();
      const now = this.clock.nowIso();
      await transaction.execute("UPDATE product_media SET is_cover = 0 WHERE product_id = ?", [
        productId,
      ]);
      const update = await transaction.execute(
        "UPDATE product_media SET is_cover = 1 WHERE product_id = ? AND media_id = ?",
        [productId, mediaId],
      );
      if (update.rowsAffected !== 1) throw new TursoUnavailableError();
      await this.audit(actor, mediaId, "update", requestId, now, transaction);
      const result = await this.getActiveById(transaction, productId, mediaId);
      if (!result) throw new TursoUnavailableError();
      return result;
    });
  }

  async changeCover(
    productId: string,
    mediaId: string,
    actor: string,
    requestId: string,
  ): Promise<ProductMedia> {
    return this.setCover(productId, mediaId, actor, requestId);
  }

  async updateAltText(
    productId: string,
    mediaId: string,
    input: UpdateProductMediaRequest,
    actor: string,
    requestId: string,
  ): Promise<ProductMedia> {
    validateAltText(input);
    return inTransaction(this.executor, async (transaction) => {
      const target = await this.getActiveById(transaction, productId, mediaId);
      if (!target) throw new RecordNotFoundError();
      const now = this.clock.nowIso();
      const updated = await transaction.execute(
        "UPDATE product_media SET alt_text = ? WHERE product_id = ? AND media_id = ?",
        [input.alt_text === null ? null : input.alt_text.trim(), productId, mediaId],
      );
      if (updated.rowsAffected !== 1) throw new TursoUnavailableError();
      await this.audit(actor, mediaId, "update", requestId, now, transaction);
      const result = await this.getActiveById(transaction, productId, mediaId);
      if (!result) throw new TursoUnavailableError();
      return result;
    });
  }

  async updateAlt(
    productId: string,
    mediaId: string,
    input: UpdateProductMediaRequest,
    actor: string,
    requestId: string,
  ): Promise<ProductMedia> {
    return this.updateAltText(productId, mediaId, input, actor, requestId);
  }

  async softDelete(
    productId: string,
    mediaId: string,
    actor: string,
    requestId: string,
  ): Promise<MediaDeletionTarget> {
    return inTransaction(this.executor, async (transaction) => {
      const target = await this.getActiveById(transaction, productId, mediaId);
      if (!target) throw new RecordNotFoundError();
      const remaining = (await this.activeRows(transaction, productId)).filter(
        (item) => item.media_id !== mediaId,
      );
      const coverId = target.is_cover
        ? remaining[0]?.media_id
        : remaining.find((item) => item.is_cover)?.media_id;
      const now = this.clock.nowIso();
      await transaction.execute("UPDATE product_media SET is_cover = 0 WHERE product_id = ?", [
        productId,
      ]);
      const deleted = await transaction.execute(
        "UPDATE media_objects SET status = 'pending_delete', deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL",
        [now, now, mediaId],
      );
      if (deleted.rowsAffected !== 1) throw new TursoUnavailableError();
      const detached = await transaction.execute(
        "DELETE FROM product_media WHERE product_id = ? AND media_id = ?",
        [productId, mediaId],
      );
      if (detached.rowsAffected !== 1) throw new TursoUnavailableError();
      if (remaining.length > 0) {
        await transaction.execute(
          "UPDATE product_media SET sort_order = sort_order + ? WHERE product_id = ?",
          [remaining.length + 1, productId],
        );
        for (const [index, item] of remaining.entries()) {
          await transaction.execute(
            "UPDATE product_media SET sort_order = ?, is_cover = ? WHERE product_id = ? AND media_id = ?",
            [index, item.media_id === coverId ? 1 : 0, productId, item.media_id],
          );
        }
      }
      await this.audit(actor, mediaId, "delete", requestId, now, transaction);
      return { media_id: target.media_id, r2_key: target.media.r2_key };
    });
  }

  async delete(
    productId: string,
    mediaId: string,
    actor: string,
    requestId: string,
  ): Promise<MediaDeletionTarget> {
    return this.softDelete(productId, mediaId, actor, requestId);
  }

  private async assertProduct(executor: TursoExecutor, productId: string): Promise<void> {
    const result = await executor.execute("SELECT id FROM products WHERE id = ?", [productId]);
    if (result.rows.length === 0) throw new RecordNotFoundError();
  }

  private async activeRows(executor: TursoExecutor, productId: string): Promise<ProductMedia[]> {
    const result = await executor.execute(
      `${MEDIA_SELECT}
       WHERE pm.product_id = ? AND mo.deleted_at IS NULL AND mo.status = 'ready'
       ORDER BY pm.sort_order ASC, pm.media_id ASC`,
      [productId],
    );
    return result.rows.map(rowToProductMedia);
  }

  private async getActiveById(
    executor: TursoExecutor,
    productId: string,
    mediaId: string,
  ): Promise<ProductMedia | undefined> {
    const result = await executor.execute(
      `${MEDIA_SELECT}
       WHERE pm.product_id = ? AND pm.media_id = ? AND mo.deleted_at IS NULL AND mo.status = 'ready'`,
      [productId, mediaId],
    );
    const row = result.rows[0];
    return row ? rowToProductMedia(row) : undefined;
  }

  private async audit(
    actor: string,
    entityId: string,
    action: "create" | "update" | "delete",
    requestId: string,
    occurredAt: string,
    executor: TursoExecutor,
  ): Promise<void> {
    await executor.execute(
      `INSERT INTO audit_log
       (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [this.clock.uuid(), actor, "product_media", entityId, action, occurredAt, requestId],
    );
  }
}
