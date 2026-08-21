import type {
  Banner,
  CreateBannerRequest,
  MediaObject,
  PatchBannerRequest,
  PatchMediaRequest,
} from "@publiex/api-contract";

import {
  inTransaction,
  RecordNotFoundError,
  RevisionConflictError,
  systemClock,
  TursoUnavailableError,
} from "./turso";
import type { SqlRow, TursoClock, TursoExecutor } from "./turso";

const MAX_ALT_TEXT = 500;

export class MediaValidationError extends Error {
  constructor(message = "El archivo multimedia no tiene datos validos.") {
    super(message);
    this.name = "MediaValidationError";
  }
}

export class BannerValidationError extends Error {
  constructor(message = "El banner no tiene datos validos.") {
    super(message);
    this.name = "BannerValidationError";
  }
}

function nullableString(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  return typeof value === "string" ? value : null;
}

function bool(value: unknown): boolean {
  return Number(value) === 1;
}

function rowToMedia(row: SqlRow, url: string): MediaObject {
  return {
    id: String(row.id),
    r2_key: String(row.r2_key),
    mime_type: String(row.mime_type),
    size_bytes: Number(row.size_bytes),
    width: row.width == null ? null : Number(row.width),
    height: row.height == null ? null : Number(row.height),
    checksum_sha256: String(row.checksum_sha256),
    original_filename: String(row.original_filename),
    status: String(row.status) as MediaObject["status"],
    alt_text: nullableString(row.alt_text),
    sort_order: Number(row.sort_order),
    is_cover: bool(row.is_cover),
    url,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function rowToBanner(row: SqlRow, media: readonly MediaObject[]): Banner {
  return {
    id: String(row.id),
    legacy_id: nullableString(row.legacy_id),
    title: String(row.title),
    product_id: nullableString(row.product_id),
    link_url: nullableString(row.link_url),
    position: Number(row.position),
    is_active: bool(row.is_active),
    revision: Number(row.revision),
    media,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function mediaSelect(relation: "product_media" | "banner_media"): string {
  return `SELECT m.id, m.r2_key, m.mime_type, m.size_bytes, m.width, m.height,
                 m.checksum_sha256, m.original_filename, m.status,
                 r.alt_text, r.sort_order, r.is_cover,
                 m.created_at, m.updated_at
          FROM ${relation} r JOIN media_objects m ON m.id = r.media_id`;
}

export interface NewMediaRecord {
  readonly id: string;
  readonly r2_key: string;
  readonly bucket_scope: "staging-private" | "production-private";
  readonly mime_type: string;
  readonly size_bytes: number;
  readonly width?: number | null;
  readonly height?: number | null;
  readonly checksum_sha256: string;
  readonly original_filename: string;
  readonly created_by: string;
  readonly relation: "product" | "banner";
  readonly entity_id: string;
  readonly alt_text?: string | null;
}

export class MediaRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock = systemClock,
  ) {}

  async listProduct(productId: string, urlFor: (id: string) => string): Promise<MediaObject[]> {
    const result = await this.executor.execute(
      `${mediaSelect("product_media")}
       WHERE r.product_id = ? AND m.status = 'ready' AND m.deleted_at IS NULL
       ORDER BY r.sort_order ASC`,
      [productId],
    );
    return result.rows.map((row) => rowToMedia(row, urlFor(String(row.id))));
  }

  async listBanner(bannerId: string, urlFor: (id: string) => string): Promise<MediaObject[]> {
    const result = await this.executor.execute(
      `${mediaSelect("banner_media")}
       WHERE r.banner_id = ? AND m.status = 'ready' AND m.deleted_at IS NULL
       ORDER BY r.sort_order ASC`,
      [bannerId],
    );
    return result.rows.map((row) => rowToMedia(row, urlFor(String(row.id))));
  }

  async get(id: string, urlFor: (id: string) => string): Promise<MediaObject | undefined> {
    const result = await this.executor.execute(
      `SELECT id, r2_key, mime_type, size_bytes, width, height, checksum_sha256,
              original_filename, status, created_at, updated_at
       FROM media_objects WHERE id = ?`,
      [id],
    );
    const row = result.rows[0];
    if (!row) return undefined;
    return {
      id: String(row.id),
      r2_key: String(row.r2_key),
      mime_type: String(row.mime_type),
      size_bytes: Number(row.size_bytes),
      width: row.width == null ? null : Number(row.width),
      height: row.height == null ? null : Number(row.height),
      checksum_sha256: String(row.checksum_sha256),
      original_filename: String(row.original_filename),
      status: String(row.status) as MediaObject["status"],
      alt_text: null,
      sort_order: 0,
      is_cover: false,
      url: urlFor(id),
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
    };
  }

  async attach(record: NewMediaRecord): Promise<void> {
    const now = this.clock.nowIso();
    const relation = record.relation === "product" ? "product_media" : "banner_media";
    const entityField = record.relation === "product" ? "product_id" : "banner_id";
    await inTransaction(this.executor, async (transaction) => {
      const entity = await transaction.execute(
        record.relation === "product"
          ? "SELECT id FROM products WHERE id = ?"
          : "SELECT id FROM banners WHERE id = ? AND deleted_at IS NULL",
        [record.entity_id],
      );
      if (!entity.rows[0]) throw new MediaValidationError("El registro asociado no existe.");
      const count = await transaction.execute(
        `SELECT COUNT(*) AS total FROM ${relation} WHERE ${entityField} = ?`,
        [record.entity_id],
      );
      const sortOrder = Number(count.rows[0]?.total ?? 0);
      await transaction.execute(
        `INSERT INTO media_objects
         (id, r2_key, bucket_scope, mime_type, size_bytes, width, height,
          checksum_sha256, original_filename, status, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ready', ?, ?, ?)`,
        [
          record.id,
          record.r2_key,
          record.bucket_scope,
          record.mime_type,
          record.size_bytes,
          record.width ?? null,
          record.height ?? null,
          record.checksum_sha256,
          record.original_filename,
          record.created_by,
          now,
          now,
        ],
      );
      await transaction.execute(
        `INSERT INTO ${relation}
         (${entityField}, media_id, sort_order, is_cover, alt_text, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          record.entity_id,
          record.id,
          sortOrder,
          sortOrder === 0 ? 1 : 0,
          record.alt_text ?? null,
          now,
          now,
        ],
      );
    });
  }

  async patchProduct(productId: string, mediaId: string, patch: PatchMediaRequest): Promise<void> {
    await this.patchRelation("product_media", "product_id", productId, mediaId, patch);
  }

  async patchBanner(bannerId: string, mediaId: string, patch: PatchMediaRequest): Promise<void> {
    await this.patchRelation("banner_media", "banner_id", bannerId, mediaId, patch);
  }

  private async patchRelation(
    relation: "product_media" | "banner_media",
    entityField: "product_id" | "banner_id",
    entityId: string,
    mediaId: string,
    patch: PatchMediaRequest,
  ): Promise<void> {
    if (
      patch.alt_text !== undefined &&
      patch.alt_text !== null &&
      patch.alt_text.length > MAX_ALT_TEXT
    ) {
      throw new MediaValidationError("El texto alternativo es demasiado largo.");
    }
    await inTransaction(this.executor, async (transaction) => {
      const current = await transaction.execute(
        `SELECT media_id, sort_order, is_cover FROM ${relation} WHERE ${entityField} = ? AND media_id = ?`,
        [entityId, mediaId],
      );
      if (!current.rows[0]) throw new RecordNotFoundError();
      const currentOrder = Number(current.rows[0].sort_order);
      if (patch.sort_order !== undefined && patch.sort_order !== currentOrder) {
        const rows = await transaction.execute(
          `SELECT media_id FROM ${relation} WHERE ${entityField} = ? ORDER BY sort_order ASC`,
          [entityId],
        );
        const ids = rows.rows.map((row) => String(row.media_id)).filter((id) => id !== mediaId);
        const target = Math.min(Math.max(0, patch.sort_order), ids.length);
        ids.splice(target, 0, mediaId);
        await transaction.execute(
          `UPDATE ${relation} SET sort_order = sort_order + 100000 WHERE ${entityField} = ?`,
          [entityId],
        );
        for (const [index, id] of ids.entries()) {
          await transaction.execute(
            `UPDATE ${relation} SET sort_order = ?, updated_at = ? WHERE ${entityField} = ? AND media_id = ?`,
            [index, this.clock.nowIso(), entityId, id],
          );
        }
      }
      if (patch.is_cover === true) {
        await transaction.execute(`UPDATE ${relation} SET is_cover = 0 WHERE ${entityField} = ?`, [
          entityId,
        ]);
      }
      const fields: string[] = [];
      const values: unknown[] = [];
      if (patch.alt_text !== undefined) {
        fields.push("alt_text = ?");
        values.push(patch.alt_text);
      }
      if (patch.is_cover !== undefined) {
        fields.push("is_cover = ?");
        values.push(patch.is_cover ? 1 : 0);
      }
      if (fields.length > 0) {
        fields.push("updated_at = ?");
        values.push(this.clock.nowIso(), entityId, mediaId);
        const result = await transaction.execute(
          `UPDATE ${relation} SET ${fields.join(", ")} WHERE ${entityField} = ? AND media_id = ?`,
          values,
        );
        if (result.rowsAffected !== 1) throw new TursoUnavailableError();
      }
    });
  }

  async softDelete(
    relation: "product_media" | "banner_media",
    entityField: "product_id" | "banner_id",
    entityId: string,
    mediaId: string,
  ): Promise<void> {
    await inTransaction(this.executor, async (transaction) => {
      const relationRow = await transaction.execute(
        `SELECT media_id FROM ${relation} WHERE ${entityField} = ? AND media_id = ?`,
        [entityId, mediaId],
      );
      if (!relationRow.rows[0]) throw new RecordNotFoundError();
      const now = this.clock.nowIso();
      await transaction.execute(
        `DELETE FROM ${relation} WHERE ${entityField} = ? AND media_id = ?`,
        [entityId, mediaId],
      );
      await transaction.execute(
        `UPDATE media_objects SET status = 'deleted', deleted_at = ?, updated_at = ? WHERE id = ?`,
        [now, now, mediaId],
      );
    });
  }

  async listBanners(urlFor: (id: string) => string): Promise<Banner[]> {
    const rows = await this.executor.execute(
      `SELECT id, legacy_id, title, product_id, link_url, position, is_active,
              revision, created_at, updated_at
       FROM banners WHERE deleted_at IS NULL ORDER BY position ASC, title COLLATE NOCASE ASC`,
    );
    const banners: Banner[] = [];
    for (const row of rows.rows) {
      banners.push(rowToBanner(row, await this.listBanner(String(row.id), urlFor)));
    }
    return banners;
  }

  async createBanner(input: CreateBannerRequest, actor: string): Promise<Banner> {
    const title = input.title.trim();
    if (!title) throw new BannerValidationError("El titulo es obligatorio.");
    const now = this.clock.nowIso();
    const id = this.clock.uuid();
    const position = input.position ?? 0;
    await inTransaction(this.executor, async (transaction) => {
      if (input.product_id) await this.assertProduct(transaction, input.product_id);
      await transaction.execute(
        `UPDATE banners SET position = position + 1 WHERE deleted_at IS NULL AND position >= ?`,
        [position],
      );
      await transaction.execute(
        `INSERT INTO banners (id, legacy_id, title, product_id, link_url, position, is_active, revision, created_at, updated_at)
         VALUES (?, NULL, ?, ?, ?, ?, ?, 1, ?, ?)`,
        [
          id,
          title,
          input.product_id ?? null,
          input.link_url ?? null,
          position,
          input.is_active === false ? 0 : 1,
          now,
          now,
        ],
      );
      await this.audit(transaction, actor, id, "create", now);
    });
    const created = await this.getBanner(
      id,
      (mediaId) => `/api/v1/media/${encodeURIComponent(mediaId)}`,
    );
    if (!created) throw new TursoUnavailableError();
    return created;
  }

  async getBanner(id: string, urlFor: (id: string) => string): Promise<Banner | undefined> {
    const result = await this.executor.execute(
      `SELECT id, legacy_id, title, product_id, link_url, position, is_active,
              revision, created_at, updated_at FROM banners WHERE id = ? AND deleted_at IS NULL`,
      [id],
    );
    const row = result.rows[0];
    return row ? rowToBanner(row, await this.listBanner(id, urlFor)) : undefined;
  }

  async updateBanner(
    id: string,
    patch: PatchBannerRequest,
    expectedRevision: number,
    actor: string,
  ): Promise<Banner> {
    return inTransaction(this.executor, async (transaction) => {
      const current = await transaction.execute(
        "SELECT * FROM banners WHERE id = ? AND deleted_at IS NULL",
        [id],
      );
      const row = current.rows[0];
      if (!row) throw new RecordNotFoundError();
      if (Number(row.revision) !== expectedRevision) throw new RevisionConflictError();
      if (patch.product_id) await this.assertProduct(transaction, patch.product_id);
      const fields: string[] = [];
      const values: unknown[] = [];
      for (const field of ["title", "product_id", "link_url", "position"] as const) {
        if (patch[field] !== undefined) {
          fields.push(`${field} = ?`);
          values.push(field === "title" ? String(patch[field]).trim() : patch[field]);
        }
      }
      if (patch.is_active !== undefined) {
        fields.push("is_active = ?");
        values.push(patch.is_active ? 1 : 0);
      }
      if (fields.length === 0) throw new BannerValidationError();
      const now = this.clock.nowIso();
      fields.push("revision = revision + 1", "updated_at = ?");
      values.push(now, id, expectedRevision);
      const updated = await transaction.execute(
        `UPDATE banners SET ${fields.join(", ")} WHERE id = ? AND revision = ?`,
        values,
      );
      if (updated.rowsAffected !== 1) throw new RevisionConflictError();
      await this.audit(transaction, actor, id, "update", now);
      const refreshed = await new MediaRepository(transaction, this.clock).getBanner(
        id,
        (mediaId) => `/api/v1/media/${encodeURIComponent(mediaId)}`,
      );
      if (!refreshed) throw new TursoUnavailableError();
      return refreshed;
    });
  }

  async softDeleteBanner(id: string, expectedRevision: number, actor: string): Promise<void> {
    await inTransaction(this.executor, async (transaction) => {
      const current = await transaction.execute(
        "SELECT revision FROM banners WHERE id = ? AND deleted_at IS NULL",
        [id],
      );
      if (!current.rows[0]) throw new RecordNotFoundError();
      if (Number(current.rows[0].revision) !== expectedRevision) throw new RevisionConflictError();
      const now = this.clock.nowIso();
      await transaction.execute(
        "UPDATE banners SET deleted_at = ?, is_active = 0, revision = revision + 1, updated_at = ? WHERE id = ? AND revision = ?",
        [now, now, id, expectedRevision],
      );
      await this.audit(transaction, actor, id, "delete", now);
    });
  }

  private async assertProduct(executor: TursoExecutor, productId: string): Promise<void> {
    const result = await executor.execute("SELECT id FROM products WHERE id = ?", [productId]);
    if (!result.rows[0]) throw new BannerValidationError("El producto asociado no existe.");
  }

  private async audit(
    executor: TursoExecutor,
    actor: string,
    id: string,
    action: string,
    now: string,
  ): Promise<void> {
    await executor.execute(
      `INSERT INTO audit_log (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [this.clock.uuid(), actor, "media", id, action, now, this.clock.uuid()],
    );
  }
}
