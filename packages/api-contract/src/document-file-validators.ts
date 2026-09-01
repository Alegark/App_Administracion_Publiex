export type DocumentFileType = "quote" | "receipt";
export type DocumentFileStatus = "ready" | "pending_delete" | "delete_failed";

export interface DocumentFile {
  readonly id: string;
  readonly document_type: DocumentFileType;
  readonly document_id: string;
  readonly original_filename: string;
  readonly mime_type: "application/pdf";
  readonly size_bytes: number;
  readonly checksum_sha256: string;
  readonly status: DocumentFileStatus;
  readonly created_by: string;
  readonly created_at: string;
  readonly updated_at: string;
  readonly deleted_at: string | null;
}

export interface DocumentFileListResponse {
  readonly files: readonly DocumentFile[];
  readonly request_id: string;
}

export interface DocumentFileResponse {
  readonly file: DocumentFile;
  readonly request_id: string;
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).every((key) => keys.includes(key));
}

function isString(value: unknown, maxLength = 200): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= maxLength;
}

function isNullableString(value: unknown, maxLength = 200): value is string | null {
  return value === null || (typeof value === "string" && value.length <= maxLength);
}

function isDocumentFileType(value: unknown): value is DocumentFileType {
  return value === "quote" || value === "receipt";
}

function isDocumentFileStatus(value: unknown): value is DocumentFileStatus {
  return value === "ready" || value === "pending_delete" || value === "delete_failed";
}

function isChecksum(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
}

export function isDocumentFile(value: unknown): value is DocumentFile {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "id",
      "document_type",
      "document_id",
      "original_filename",
      "mime_type",
      "size_bytes",
      "checksum_sha256",
      "status",
      "created_by",
      "created_at",
      "updated_at",
      "deleted_at",
    ]) &&
    isString(candidate.id) &&
    isDocumentFileType(candidate.document_type) &&
    isString(candidate.document_id) &&
    isString(candidate.original_filename, 255) &&
    candidate.mime_type === "application/pdf" &&
    typeof candidate.size_bytes === "number" &&
    Number.isSafeInteger(candidate.size_bytes) &&
    candidate.size_bytes > 0 &&
    isChecksum(candidate.checksum_sha256) &&
    isDocumentFileStatus(candidate.status) &&
    isString(candidate.created_by) &&
    isString(candidate.created_at, 100) &&
    isString(candidate.updated_at, 100) &&
    isNullableString(candidate.deleted_at, 100) &&
    ((candidate.status === "ready" && candidate.deleted_at === null) ||
      (candidate.status !== "ready" && typeof candidate.deleted_at === "string"))
  );
}

export function isDocumentFileListResponse(value: unknown): value is DocumentFileListResponse {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["files", "request_id"]) &&
    isString(candidate.request_id) &&
    Array.isArray(candidate.files) &&
    candidate.files.every(isDocumentFile)
  );
}

export function isDocumentFileResponse(value: unknown): value is DocumentFileResponse {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["file", "request_id"]) &&
    isString(candidate.request_id) &&
    isDocumentFile(candidate.file)
  );
}
