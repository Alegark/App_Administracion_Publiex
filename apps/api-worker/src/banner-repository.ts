import {
  isCreateWebsiteBannerRequest,
  isPatchWebsiteBannerRequest,
  isReorderWebsiteBannersRequest,
  type CreateWebsiteBannerRequest,
  type PatchWebsiteBannerRequest,
  type ReorderWebsiteBannersRequest,
  type WebsiteBanner,
} from "@publiex/api-contract";

import {
  inTransaction,
  RecordNotFoundError,
  RevisionConflictError,
  systemClock,
  TursoUnavailableError,
} from "./turso";
import type { SqlRow, TursoClock, TursoExecutor } from "./turso";
import type { PreparedMediaUpload } from "./media-upload";
import type { MediaDeletionTarget } from "./media-cleanup";

export interface BannerMediaMutation {
  readonly banner: WebsiteBanner;
  readonly deletion: MediaDeletionTarget | null;
}

export class BannerValidationError extends Error {
  constructor(message = "El banner no tiene datos válidos.") {
    super(message);
    this.name = "BannerValidationError";
  }
}

export class BannerSetError extends Error {
  constructor() {
    super("El orden debe incluir todos los banners no eliminados una sola vez.");
    this.name = "BannerSetError";
  }
}

export class BannerMediaAlreadyAttachedError extends Error {
  constructor() {
    super("El banner ya tiene una imagen asociada.");
    this.name = "BannerMediaAlreadyAttachedError";
  }
}

export class BannerMediaKeyConflictError extends Error {
  constructor() {
    super("La clave R2 ya esta asociada a otro objeto.");
    this.name = "BannerMediaKeyConflictError";
  }
}

export interface BannerMediaContent {
  readonly media_id: string;
  readonly r2_key: string;
  readonly mime_type: string;
  readonly size_bytes: number;
}

const BANNER_SELECT = `
  SELECT b.id, b.title, b.subtitle, b.product_id,
         p.name AS product_name, b.media_id, b.link_url, b.position,
         b.is_active, b.revision, b.created_at, b.updated_at
    FROM banners b
    LEFT JOIN products p ON p.id = b.product_id`;

function rowText(row: SqlRow, field: string): string {
  const value = row[field];
  if (value === null || value === undefined) throw new TursoUnavailableError();
  return String(value);
}

function rowNullableText(row: SqlRow, field: string): string | null {
  const value = row[field];
  return value === null || value === undefined ? null : String(value);
}

function rowPositiveInteger(row: SqlRow, field: string): number {
  const value = row[field];
  const numberValue = typeof value === "bigint" ? Number(value) : Number(value);
  if (!Number.isSafeInteger(numberValue) || numberValue <= 0) {
    throw new TursoUnavailableError();
  }
  return numberValue;
}

function mapMediaConstraintError(error: unknown): never {
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes("media_objects.r2_key")) throw new BannerMediaKeyConflictError();
  throw error;
}

function rowToBanner(row: SqlRow): WebsiteBanner {
  const position = Number(row.position);
  const revision = Number(row.revision);
  if (
    !Number.isSafeInteger(position) ||
    position < 0 ||
    !Number.isSafeInteger(revision) ||
    revision < 1
  ) {
    throw new TursoUnavailableError();
  }
  return {
    id: rowText(row, "id"),
    title: rowText(row, "title"),
    subtitle: rowNullableText(row, "subtitle"),
    product_id: rowNullableText(row, "product_id"),
    product_name: rowNullableText(row, "product_name"),
    media_id: rowNullableText(row, "media_id"),
    link_url: rowNullableText(row, "link_url"),
    position,
    is_active: Number(row.is_active) === 1,
    revision,
    created_at: rowText(row, "created_at"),
    updated_at: rowText(row, "updated_at"),
  };
}

function normalizedOptionalText(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function validLink(value: string | null): boolean {
  if (!value) return true;
  if (value.startsWith("/") && !value.startsWith("//")) return true;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function normalizeCreate(input: CreateWebsiteBannerRequest): {
  title: string;
  subtitle: string | null;
  productId: string | null;
  mediaId: string | null;
  linkUrl: string | null;
  position: number | undefined;
  isActive: boolean;
} {
  if (!isCreateWebsiteBannerRequest(input)) throw new BannerValidationError();
  const title = input.title.trim();
  const subtitle = normalizedOptionalText(input.subtitle);
  const productId = normalizedOptionalText(input.product_id);
  const mediaId = normalizedOptionalText(input.media_id);
  const linkUrl = normalizedOptionalText(input.link_url);
  if (!title || !validLink(linkUrl)) throw new BannerValidationError();
  return {
    title,
    subtitle,
    productId,
    mediaId,
    linkUrl,
    position: input.position,
    isActive: input.is_active !== false,
  };
}

function normalizePatch(input: PatchWebsiteBannerRequest): Partial<{
  title: string;
  subtitle: string | null;
  productId: string | null;
  mediaId: string | null;
  linkUrl: string | null;
  position: number;
  isActive: boolean;
}> {
  if (!isPatchWebsiteBannerRequest(input)) throw new BannerValidationError();
  const result: Partial<{
    title: string;
    subtitle: string | null;
    productId: string | null;
    mediaId: string | null;
    linkUrl: string | null;
    position: number;
    isActive: boolean;
  }> = {};
  if (input.title !== undefined) {
    const title = input.title.trim();
    if (!title) throw new BannerValidationError();
    result.title = title;
  }
  if (input.subtitle !== undefined) result.subtitle = normalizedOptionalText(input.subtitle);
  if (input.product_id !== undefined) result.productId = normalizedOptionalText(input.product_id);
  if (input.media_id !== undefined) result.mediaId = normalizedOptionalText(input.media_id);
  if (input.link_url !== undefined) {
    result.linkUrl = normalizedOptionalText(input.link_url);
    if (!validLink(result.linkUrl)) throw new BannerValidationError();
  }
  if (input.position !== undefined) result.position = input.position;
  if (input.is_active !== undefined) result.isActive = input.is_active;
  if (Object.keys(result).length === 0) throw new BannerValidationError();
  return result;
}

export class BannerRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock = systemClock,
  ) {}

  async list(): Promise<WebsiteBanner[]> {
    const result = await this.executor.execute(
      `${BANNER_SELECT}
       WHERE b.deleted_at IS NULL
       ORDER BY b.position ASC, b.id ASC`,
    );
    return result.rows.map(rowToBanner);
  }

  async get(id: string): Promise<WebsiteBanner | undefined> {
    const result = await this.executor.execute(
      `${BANNER_SELECT}
       WHERE b.id = ? AND b.deleted_at IS NULL`,
      [id],
    );
    const row = result.rows[0];
    return row ? rowToBanner(row) : undefined;
  }

  async getActiveMedia(bannerId: string, mediaId: string): Promise<BannerMediaContent | undefined> {
    const result = await this.executor.execute(
      `SELECT mo.id AS media_id, mo.r2_key, mo.mime_type, mo.size_bytes
         FROM banners b
         JOIN media_objects mo ON mo.id = b.media_id
        WHERE b.id = ? AND b.media_id = ? AND b.deleted_at IS NULL
          AND mo.status = 'ready' AND mo.deleted_at IS NULL`,
      [bannerId, mediaId],
    );
    const row = result.rows[0];
    if (!row) return undefined;
    const media = rowNullableText(row, "media_id");
    const r2Key = rowNullableText(row, "r2_key");
    const mimeType = rowNullableText(row, "mime_type");
    if (!media || !r2Key || !mimeType) throw new TursoUnavailableError();
    return {
      media_id: media,
      r2_key: r2Key,
      mime_type: mimeType,
      size_bytes: rowPositiveInteger(row, "size_bytes"),
    };
  }

  private async getMediaDeletionTarget(
    executor: TursoExecutor,
    mediaId: string | null,
  ): Promise<MediaDeletionTarget | null> {
    if (!mediaId) return null;
    const result = await executor.execute(
      `SELECT id AS media_id, r2_key
         FROM media_objects
        WHERE id = ? AND status = 'ready' AND deleted_at IS NULL`,
      [mediaId],
    );
    const row = result.rows[0];
    if (!row) return null;
    const id = rowNullableText(row, "media_id");
    const r2Key = rowNullableText(row, "r2_key");
    if (!id || !r2Key) throw new TursoUnavailableError();
    return { media_id: id, r2_key: r2Key };
  }

  private async markMediaPendingDelete(
    transaction: TursoExecutor,
    target: MediaDeletionTarget,
    now: string,
  ): Promise<void> {
    await transaction.execute(
      `UPDATE media_objects
          SET status = 'pending_delete', deleted_at = ?, updated_at = ?
        WHERE id = ? AND status = 'ready' AND deleted_at IS NULL`,
      [now, now, target.media_id],
    );
  }

  /** Persists banner media metadata inside the caller-owned upload transaction. */
  async attachMediaInTransaction(
    transaction: TursoExecutor,
    bannerId: string,
    upload: PreparedMediaUpload,
    actor: string,
    requestId: string,
    bucketScope: string,
  ): Promise<WebsiteBanner> {
    const current = await this.getWithExecutor(transaction, bannerId);
    if (!current) throw new RecordNotFoundError();
    if (current.media_id) throw new BannerMediaAlreadyAttachedError();

    const now = this.clock.nowIso();
    try {
      const inserted = await transaction.execute(
        `INSERT INTO media_objects (
           id, r2_key, bucket_scope, mime_type, size_bytes, width, height,
           checksum_sha256, original_filename, status, created_by, created_at,
           updated_at, deleted_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ready', ?, ?, ?, NULL)`,
        [
          upload.media_id,
          upload.r2_key,
          bucketScope.trim(),
          upload.metadata.mime_type,
          upload.metadata.size_bytes,
          upload.metadata.width,
          upload.metadata.height,
          upload.metadata.checksum_sha256,
          upload.metadata.original_filename,
          actor,
          now,
          now,
        ],
      );
      if (inserted.rowsAffected !== 1) throw new TursoUnavailableError();
    } catch (error) {
      mapMediaConstraintError(error);
    }

    const updated = await transaction.execute(
      `UPDATE banners
          SET media_id = ?, revision = revision + 1, updated_at = ?, updated_by = ?
        WHERE id = ? AND deleted_at IS NULL AND media_id IS NULL`,
      [upload.media_id, now, actor, bannerId],
    );
    if (updated.rowsAffected !== 1) throw new BannerMediaAlreadyAttachedError();
    await this.audit(transaction, actor, bannerId, "update", requestId, now);
    const result = await this.getWithExecutor(transaction, bannerId);
    if (!result) throw new TursoUnavailableError();
    return result;
  }

  /**
   * Replaces an existing banner image atomically in Turso. The old object is
   * tombstoned in the same transaction and is returned to the Worker for an
   * idempotent R2 cleanup after commit.
   */
  async replaceMediaInTransaction(
    transaction: TursoExecutor,
    bannerId: string,
    upload: PreparedMediaUpload,
    expectedRevision: number,
    actor: string,
    requestId: string,
    bucketScope: string,
  ): Promise<BannerMediaMutation> {
    const current = await this.getWithExecutor(transaction, bannerId);
    if (!current) throw new RecordNotFoundError();
    if (current.revision !== expectedRevision) throw new RevisionConflictError();

    const oldMedia = await this.getMediaDeletionTarget(transaction, current.media_id);
    const now = this.clock.nowIso();
    try {
      const inserted = await transaction.execute(
        `INSERT INTO media_objects (
           id, r2_key, bucket_scope, mime_type, size_bytes, width, height,
           checksum_sha256, original_filename, status, created_by, created_at,
           updated_at, deleted_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ready', ?, ?, ?, NULL)`,
        [
          upload.media_id,
          upload.r2_key,
          bucketScope.trim(),
          upload.metadata.mime_type,
          upload.metadata.size_bytes,
          upload.metadata.width,
          upload.metadata.height,
          upload.metadata.checksum_sha256,
          upload.metadata.original_filename,
          actor,
          now,
          now,
        ],
      );
      if (inserted.rowsAffected !== 1) throw new TursoUnavailableError();
    } catch (error) {
      mapMediaConstraintError(error);
    }

    const updated = await transaction.execute(
      `UPDATE banners
          SET media_id = ?, revision = revision + 1, updated_at = ?, updated_by = ?
        WHERE id = ? AND deleted_at IS NULL AND revision = ?`,
      [upload.media_id, now, actor, bannerId, expectedRevision],
    );
    if (updated.rowsAffected !== 1) throw new RevisionConflictError();
    if (oldMedia) await this.markMediaPendingDelete(transaction, oldMedia, now);
    await this.audit(transaction, actor, bannerId, "update", requestId, now);
    if (oldMedia) await this.audit(transaction, actor, oldMedia.media_id, "delete", requestId, now);
    const result = await this.getWithExecutor(transaction, bannerId);
    if (!result) throw new TursoUnavailableError();
    return { banner: result, deletion: oldMedia };
  }

  /** Detaches a banner image and returns its tombstone for post-commit R2 cleanup. */
  async detachMediaInTransaction(
    transaction: TursoExecutor,
    bannerId: string,
    mediaId: string,
    expectedRevision: number,
    actor: string,
    requestId: string,
  ): Promise<BannerMediaMutation> {
    const current = await this.getWithExecutor(transaction, bannerId);
    if (!current) throw new RecordNotFoundError();
    if (current.revision !== expectedRevision) throw new RevisionConflictError();
    if (!current.media_id || current.media_id !== mediaId) throw new RecordNotFoundError();

    const target = await this.getMediaDeletionTarget(transaction, mediaId);
    const now = this.clock.nowIso();
    const updated = await transaction.execute(
      `UPDATE banners
          SET media_id = NULL, revision = revision + 1, updated_at = ?, updated_by = ?
        WHERE id = ? AND deleted_at IS NULL AND media_id = ? AND revision = ?`,
      [now, actor, bannerId, mediaId, expectedRevision],
    );
    if (updated.rowsAffected !== 1) throw new RevisionConflictError();
    if (target) await this.markMediaPendingDelete(transaction, target, now);
    await this.audit(transaction, actor, bannerId, "update", requestId, now);
    if (target) await this.audit(transaction, actor, target.media_id, "delete", requestId, now);
    const result = await this.getWithExecutor(transaction, bannerId);
    if (!result) throw new TursoUnavailableError();
    return { banner: result, deletion: target };
  }

  async create(
    input: CreateWebsiteBannerRequest,
    actor: string,
    requestId: string,
  ): Promise<WebsiteBanner> {
    const normalized = normalizeCreate(input);
    return inTransaction(this.executor, async (transaction) => {
      await this.assertReferences(transaction, normalized.productId, normalized.mediaId);
      const id = this.clock.uuid();
      const now = this.clock.nowIso();
      const nextPosition = normalized.position ?? (await this.nextPosition(transaction));
      const inserted = await transaction.execute(
        `INSERT INTO banners (
           id, title, subtitle, product_id, media_id, link_url, position,
           is_active, revision, created_at, updated_at, created_by, updated_by, deleted_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, NULL)`,
        [
          id,
          normalized.title,
          normalized.subtitle,
          normalized.productId,
          normalized.mediaId,
          normalized.linkUrl,
          nextPosition,
          normalized.isActive ? 1 : 0,
          now,
          now,
          actor,
          actor,
        ],
      );
      if (inserted.rowsAffected !== 1) throw new TursoUnavailableError();
      await this.audit(transaction, actor, id, "create", requestId, now);
      const created = await this.getWithExecutor(transaction, id);
      if (!created) throw new TursoUnavailableError();
      return created;
    });
  }

  async update(
    id: string,
    input: PatchWebsiteBannerRequest,
    expectedRevision: number,
    actor: string,
    requestId: string,
  ): Promise<WebsiteBanner> {
    const patch = normalizePatch(input);
    return inTransaction(this.executor, async (transaction) => {
      const current = await this.getWithExecutor(transaction, id);
      if (!current) throw new RecordNotFoundError();
      await this.assertReferences(
        transaction,
        patch.productId === undefined ? current.product_id : patch.productId,
        patch.mediaId === undefined ? current.media_id : patch.mediaId,
      );

      const assignments: string[] = [];
      const values: unknown[] = [];
      const entries: Array<[keyof typeof patch, string]> = [
        ["title", "title"],
        ["subtitle", "subtitle"],
        ["productId", "product_id"],
        ["mediaId", "media_id"],
        ["linkUrl", "link_url"],
        ["position", "position"],
      ];
      for (const [key, column] of entries) {
        if (patch[key] !== undefined) {
          assignments.push(`${column} = ?`);
          values.push(patch[key]);
        }
      }
      if (patch.isActive !== undefined) {
        assignments.push("is_active = ?");
        values.push(patch.isActive ? 1 : 0);
      }
      if (assignments.length === 0) throw new BannerValidationError();

      const now = this.clock.nowIso();
      const result = await transaction.execute(
        `UPDATE banners
            SET ${assignments.join(", ")}, revision = revision + 1, updated_at = ?, updated_by = ?
          WHERE id = ? AND deleted_at IS NULL AND revision = ?`,
        [...values, now, actor, id, expectedRevision],
      );
      if (result.rowsAffected !== 1) {
        const latest = await this.getWithExecutor(transaction, id);
        if (!latest) throw new RecordNotFoundError();
        throw new RevisionConflictError();
      }
      await this.audit(transaction, actor, id, "update", requestId, now);
      const updated = await this.getWithExecutor(transaction, id);
      if (!updated) throw new TursoUnavailableError();
      return updated;
    });
  }

  async remove(
    id: string,
    expectedRevision: number,
    actor: string,
    requestId: string,
  ): Promise<MediaDeletionTarget | null> {
    return inTransaction(this.executor, async (transaction) => {
      const current = await this.getWithExecutor(transaction, id);
      if (!current) throw new RecordNotFoundError();
      if (current.revision !== expectedRevision) throw new RevisionConflictError();
      const target = await this.getMediaDeletionTarget(transaction, current.media_id);
      const now = this.clock.nowIso();
      const result = await transaction.execute(
        `UPDATE banners
            SET is_active = 0, deleted_at = ?, updated_at = ?, updated_by = ?, revision = revision + 1
          WHERE id = ? AND deleted_at IS NULL AND revision = ?`,
        [now, now, actor, id, expectedRevision],
      );
      if (result.rowsAffected !== 1) {
        const latest = await this.getWithExecutor(transaction, id);
        if (!latest) throw new RecordNotFoundError();
        throw new RevisionConflictError();
      }
      if (target) await this.markMediaPendingDelete(transaction, target, now);
      await this.audit(transaction, actor, id, "delete", requestId, now);
      if (target) await this.audit(transaction, actor, target.media_id, "delete", requestId, now);
      return target;
    });
  }

  async reorder(
    input: ReorderWebsiteBannersRequest,
    actor: string,
    requestId: string,
  ): Promise<WebsiteBanner[]> {
    if (!isReorderWebsiteBannersRequest(input)) throw new BannerSetError();
    return inTransaction(this.executor, async (transaction) => {
      const current = await this.allRows(transaction);
      if (
        current.length !== input.banner_ids.length ||
        current.some((banner) => !input.banner_ids.includes(banner.id))
      ) {
        throw new BannerSetError();
      }
      const now = this.clock.nowIso();
      const offset = input.banner_ids.length + 1;
      await transaction.execute(
        "UPDATE banners SET position = position + ? WHERE deleted_at IS NULL",
        [offset],
      );
      for (const [position, id] of input.banner_ids.entries()) {
        await transaction.execute(
          "UPDATE banners SET position = ?, updated_at = ?, updated_by = ? WHERE id = ? AND deleted_at IS NULL",
          [position, now, actor, id],
        );
      }
      await this.audit(transaction, actor, "order", "reorder", requestId, now);
      const ordered = await this.listWithExecutor(transaction);
      return ordered;
    });
  }

  private async nextPosition(executor: TursoExecutor): Promise<number> {
    const result = await executor.execute(
      "SELECT COALESCE(MAX(position), -1) + 1 AS next_position FROM banners WHERE deleted_at IS NULL",
    );
    const value = Number(result.rows[0]?.next_position ?? 0);
    return Number.isSafeInteger(value) && value >= 0 ? value : 0;
  }

  private async assertReferences(
    executor: TursoExecutor,
    productId: string | null,
    mediaId: string | null,
  ): Promise<void> {
    if (productId) {
      const product = await executor.execute("SELECT id FROM products WHERE id = ?", [productId]);
      if (product.rows.length === 0) throw new RecordNotFoundError();
    }
    if (mediaId) {
      const media = await executor.execute(
        "SELECT id FROM media_objects WHERE id = ? AND status = 'ready' AND deleted_at IS NULL",
        [mediaId],
      );
      if (media.rows.length === 0) throw new RecordNotFoundError();
    }
  }

  private async getWithExecutor(
    executor: TursoExecutor,
    id: string,
  ): Promise<WebsiteBanner | undefined> {
    const result = await executor.execute(
      `${BANNER_SELECT}
       WHERE b.id = ? AND b.deleted_at IS NULL`,
      [id],
    );
    const row = result.rows[0];
    return row ? rowToBanner(row) : undefined;
  }

  private async listWithExecutor(executor: TursoExecutor): Promise<WebsiteBanner[]> {
    const result = await executor.execute(
      `${BANNER_SELECT}
       WHERE b.deleted_at IS NULL
       ORDER BY b.position ASC, b.id ASC`,
    );
    return result.rows.map(rowToBanner);
  }

  private async allRows(executor: TursoExecutor): Promise<WebsiteBanner[]> {
    const result = await executor.execute(
      `${BANNER_SELECT}
       WHERE b.deleted_at IS NULL
       ORDER BY b.position ASC, b.id ASC`,
    );
    return result.rows.map(rowToBanner);
  }

  private async audit(
    executor: TursoExecutor,
    actor: string,
    entityId: string,
    action: "create" | "update" | "delete" | "reorder",
    requestId: string,
    occurredAt: string,
  ): Promise<void> {
    await executor.execute(
      `INSERT INTO audit_log
       (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [this.clock.uuid(), actor, "banners", entityId, action, occurredAt, requestId],
    );
  }
}
