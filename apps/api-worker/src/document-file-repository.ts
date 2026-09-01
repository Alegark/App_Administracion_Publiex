import type { DocumentFile, DocumentFileStatus, DocumentFileType } from "@publiex/api-contract";

import { inTransaction, RecordNotFoundError, systemClock, TursoUnavailableError } from "./turso";
import type { SqlRow, TursoClock, TursoExecutor } from "./turso";

export interface DocumentFileMetadataInput {
  readonly document_type: DocumentFileType;
  readonly document_id: string;
  readonly r2_key: string;
  readonly bucket_scope: string;
  readonly mime_type: "application/pdf";
  readonly size_bytes: number;
  readonly checksum_sha256: string;
  readonly original_filename: string;
}

export interface DocumentFileDeletionTarget {
  readonly file_id: string;
  readonly r2_key: string;
}

/**
 * Internal-only record used when the Worker needs to stream an object from R2.
 * The storage key is deliberately kept out of the public API contract.
 */
export interface DocumentFileStorageRecord {
  readonly file: DocumentFile;
  readonly r2_key: string;
}

export class DocumentFileValidationError extends Error {
  constructor(message = "Los metadatos del documento no son válidos.") {
    super(message);
    this.name = "DocumentFileValidationError";
  }
}

export class DocumentFileKeyConflictError extends Error {
  constructor() {
    super("La clave R2 ya está asociada a otro documento.");
    this.name = "DocumentFileKeyConflictError";
  }
}

const FILE_COLUMNS = `
  id, document_type, document_id, r2_key, bucket_scope, mime_type, size_bytes,
  checksum_sha256, original_filename, status, created_by, created_at,
  updated_at, deleted_at`;

function text(row: SqlRow, key: string, maxLength = 255): string {
  const value = row[key];
  if (value === null || value === undefined) throw new TursoUnavailableError();
  const result = String(value);
  if (!result || result.length > maxLength) throw new TursoUnavailableError();
  return result;
}

function nullableText(row: SqlRow, key: string, maxLength = 255): string | null {
  const value = row[key];
  if (value === null || value === undefined) return null;
  const result = String(value);
  if (result.length > maxLength) throw new TursoUnavailableError();
  return result;
}

function safeInteger(row: SqlRow, key: string): number {
  const value = row[key];
  const numberValue = typeof value === "bigint" ? Number(value) : Number(value);
  if (!Number.isSafeInteger(numberValue) || numberValue <= 0) {
    throw new TursoUnavailableError();
  }
  return numberValue;
}

function documentType(value: unknown): DocumentFileType {
  if (value === "quote" || value === "receipt") return value;
  throw new TursoUnavailableError();
}

function fileStatus(value: unknown): DocumentFileStatus {
  if (value === "ready" || value === "pending_delete" || value === "delete_failed") return value;
  throw new TursoUnavailableError();
}

function rowToFile(row: SqlRow): DocumentFile {
  const status = fileStatus(row.status);
  const deletedAt = nullableText(row, "deleted_at", 100);
  if ((status === "ready" && deletedAt !== null) || (status !== "ready" && deletedAt === null)) {
    throw new TursoUnavailableError();
  }
  const checksum = text(row, "checksum_sha256", 64);
  if (!/^[a-f0-9]{64}$/.test(checksum)) throw new TursoUnavailableError();
  if (text(row, "mime_type", 50) !== "application/pdf") throw new TursoUnavailableError();
  return {
    id: text(row, "id"),
    document_type: documentType(row.document_type),
    document_id: text(row, "document_id"),
    original_filename: text(row, "original_filename"),
    mime_type: "application/pdf",
    size_bytes: safeInteger(row, "size_bytes"),
    checksum_sha256: checksum,
    status,
    created_by: text(row, "created_by"),
    created_at: text(row, "created_at", 100),
    updated_at: text(row, "updated_at", 100),
    deleted_at: deletedAt,
  };
}

function validText(value: unknown, maxLength = 255): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= maxLength;
}

function validateInput(input: DocumentFileMetadataInput): void {
  if (input.document_type !== "quote" && input.document_type !== "receipt") {
    throw new DocumentFileValidationError("El tipo de documento no es válido.");
  }
  if (!validText(input.document_id, 200)) {
    throw new DocumentFileValidationError("El documento no es válido.");
  }
  if (
    !validText(input.r2_key, 512) ||
    !input.r2_key.startsWith(`documents/${input.document_type}/`)
  ) {
    throw new DocumentFileValidationError("La referencia del PDF no es válida.");
  }
  if (!validText(input.bucket_scope, 120)) {
    throw new DocumentFileValidationError("El alcance del archivo no es válido.");
  }
  if (input.mime_type !== "application/pdf") {
    throw new DocumentFileValidationError("Solo se permiten archivos PDF.");
  }
  if (!Number.isSafeInteger(input.size_bytes) || input.size_bytes <= 0) {
    throw new DocumentFileValidationError("El tamaño del PDF no es válido.");
  }
  if (!/^[a-f0-9]{64}$/.test(input.checksum_sha256)) {
    throw new DocumentFileValidationError("El checksum del PDF no es válido.");
  }
  if (!validText(input.original_filename, 255)) {
    throw new DocumentFileValidationError("El nombre del PDF no es válido.");
  }
}

function mapConstraintError(error: unknown): never {
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes("document_files.r2_key")) throw new DocumentFileKeyConflictError();
  throw error;
}

export class DocumentFileRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock = systemClock,
  ) {}

  async list(documentType: DocumentFileType, documentId: string): Promise<readonly DocumentFile[]> {
    this.assertTypeAndId(documentType, documentId);
    const result = await this.executor.execute(
      `SELECT ${FILE_COLUMNS}
       FROM document_files
       WHERE document_type = ? AND document_id = ? AND status = 'ready' AND deleted_at IS NULL
       ORDER BY created_at DESC, id DESC`,
      [documentType, documentId.trim()],
    );
    return result.rows.map(rowToFile);
  }

  async getActive(
    documentType: DocumentFileType,
    documentId: string,
    fileId: string,
  ): Promise<DocumentFile | undefined> {
    const record = await this.getActiveWithStorage(documentType, documentId, fileId);
    return record?.file;
  }

  async getActiveWithStorage(
    documentType: DocumentFileType,
    documentId: string,
    fileId: string,
  ): Promise<DocumentFileStorageRecord | undefined> {
    this.assertTypeAndId(documentType, documentId);
    if (!validText(fileId, 200)) throw new DocumentFileValidationError("El archivo no es válido.");
    const result = await this.executor.execute(
      `SELECT ${FILE_COLUMNS}
       FROM document_files
       WHERE document_type = ? AND document_id = ? AND id = ?
         AND status = 'ready' AND deleted_at IS NULL`,
      [documentType, documentId.trim(), fileId.trim()],
    );
    const row = result.rows[0];
    if (!row) return undefined;
    return {
      file: rowToFile(row),
      r2_key: text(row, "r2_key", 512),
    };
  }

  async attach(
    input: DocumentFileMetadataInput,
    actor: string,
    requestId: string,
    fileId = this.clock.uuid(),
  ): Promise<DocumentFile> {
    validateInput(input);
    if (!validText(actor, 200) || !validText(requestId, 200) || !validText(fileId, 200)) {
      throw new DocumentFileValidationError();
    }
    return inTransaction(this.executor, (transaction) =>
      this.attachInTransaction(transaction, input, actor, requestId, fileId),
    );
  }

  async attachInTransaction(
    transaction: TursoExecutor,
    input: DocumentFileMetadataInput,
    actor: string,
    requestId: string,
    fileId = this.clock.uuid(),
  ): Promise<DocumentFile> {
    validateInput(input);
    if (!validText(actor, 200) || !validText(requestId, 200) || !validText(fileId, 200)) {
      throw new DocumentFileValidationError();
    }
    await this.assertDocument(transaction, input.document_type, input.document_id.trim());
    const now = this.clock.nowIso();
    let inserted;
    try {
      inserted = await transaction.execute(
        `INSERT INTO document_files (
           id, document_type, document_id, r2_key, bucket_scope, mime_type,
           size_bytes, checksum_sha256, original_filename, status, created_by,
           created_at, updated_at, deleted_at
         ) VALUES (?, ?, ?, ?, ?, 'application/pdf', ?, ?, ?, 'ready', ?, ?, ?, NULL)`,
        [
          fileId.trim(),
          input.document_type,
          input.document_id.trim(),
          input.r2_key.trim(),
          input.bucket_scope.trim(),
          input.size_bytes,
          input.checksum_sha256,
          input.original_filename.trim(),
          actor.trim(),
          now,
          now,
        ],
      );
    } catch (error) {
      mapConstraintError(error);
    }
    if (inserted.rowsAffected !== 1) throw new TursoUnavailableError();
    await transaction.execute(
      `INSERT INTO audit_log
       (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id)
       VALUES (?, ?, 'document_file', ?, 'create', ?, ?)`,
      [this.clock.uuid(), actor.trim(), fileId.trim(), now, requestId.trim()],
    );
    const result = await this.getActiveFrom(
      transaction,
      input.document_type,
      input.document_id,
      fileId,
    );
    if (!result) throw new TursoUnavailableError();
    return result;
  }

  async softDelete(
    documentType: DocumentFileType,
    documentId: string,
    fileId: string,
    actor: string,
    requestId: string,
  ): Promise<DocumentFileDeletionTarget> {
    this.assertTypeAndId(documentType, documentId);
    if (!validText(fileId, 200) || !validText(actor, 200) || !validText(requestId, 200)) {
      throw new DocumentFileValidationError();
    }
    return inTransaction(this.executor, (transaction) =>
      this.softDeleteInTransaction(transaction, documentType, documentId, fileId, actor, requestId),
    );
  }

  async softDeleteInTransaction(
    transaction: TursoExecutor,
    documentType: DocumentFileType,
    documentId: string,
    fileId: string,
    actor: string,
    requestId: string,
  ): Promise<DocumentFileDeletionTarget> {
    this.assertTypeAndId(documentType, documentId);
    if (!validText(fileId, 200) || !validText(actor, 200) || !validText(requestId, 200)) {
      throw new DocumentFileValidationError();
    }
    const target = await this.getActiveFrom(transaction, documentType, documentId, fileId);
    if (!target) throw new RecordNotFoundError();
    const now = this.clock.nowIso();
    const update = await transaction.execute(
      `UPDATE document_files
       SET status = 'pending_delete', deleted_at = ?, updated_at = ?
       WHERE id = ? AND document_type = ? AND document_id = ? AND status = 'ready'`,
      [now, now, fileId.trim(), documentType, documentId.trim()],
    );
    if (update.rowsAffected !== 1) throw new TursoUnavailableError();
    await transaction.execute(
      `INSERT INTO audit_log
       (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id)
       VALUES (?, ?, 'document_file', ?, 'delete', ?, ?)`,
      [this.clock.uuid(), actor.trim(), fileId.trim(), now, requestId.trim()],
    );
    return { file_id: target.id, r2_key: await this.r2Key(transaction, target.id) };
  }

  private async r2Key(transaction: TursoExecutor, fileId: string): Promise<string> {
    const result = await transaction.execute("SELECT r2_key FROM document_files WHERE id = ?", [
      fileId,
    ]);
    const value = result.rows[0]?.r2_key;
    if (!validText(value, 512)) throw new TursoUnavailableError();
    return value;
  }

  private async assertDocument(
    transaction: TursoExecutor,
    documentType: DocumentFileType,
    documentId: string,
  ): Promise<void> {
    const table = documentType === "quote" ? "quotes" : "receipts";
    const result = await transaction.execute(`SELECT id FROM ${table} WHERE id = ?`, [documentId]);
    if (result.rows.length === 0) throw new RecordNotFoundError();
  }

  private assertTypeAndId(documentType: DocumentFileType, documentId: string): void {
    if (documentType !== "quote" && documentType !== "receipt") {
      throw new DocumentFileValidationError("El tipo de documento no es válido.");
    }
    if (!validText(documentId, 200)) {
      throw new DocumentFileValidationError("El documento no es válido.");
    }
  }

  private async getActiveFrom(
    executor: TursoExecutor,
    documentType: DocumentFileType,
    documentId: string,
    fileId: string,
  ): Promise<DocumentFile | undefined> {
    const result = await executor.execute(
      `SELECT ${FILE_COLUMNS}
       FROM document_files
       WHERE document_type = ? AND document_id = ? AND id = ?
         AND status = 'ready' AND deleted_at IS NULL`,
      [documentType, documentId.trim(), fileId.trim()],
    );
    const row = result.rows[0];
    return row ? rowToFile(row) : undefined;
  }
}
