import type { MediaObjectStore } from "./media-upload";

export const DOCUMENT_FILE_MAX_BYTES = 5 * 1024 * 1024;

export type DocumentFileUploadType = "quote" | "receipt";

export interface DocumentFileUploadInput {
  readonly document_type: DocumentFileUploadType;
  readonly document_id: string;
  readonly original_filename: string;
  readonly mime_type: string;
  readonly body: ArrayBuffer | Uint8Array;
}

export interface DocumentFileUploadMetadata {
  readonly mime_type: "application/pdf";
  readonly size_bytes: number;
  readonly checksum_sha256: string;
  readonly original_filename: string;
  readonly storage_filename: string;
}

export interface PreparedDocumentFileUpload {
  readonly file_id: string;
  readonly r2_key: string;
  readonly metadata: DocumentFileUploadMetadata;
  readonly body: Uint8Array;
}

export interface DocumentFileUploadClock {
  readonly uuid: () => string;
}

export class DocumentFileUploadValidationError extends Error {
  readonly code = "DOCUMENT_FILE_UPLOAD_INVALID" as const;

  constructor(message: string) {
    super(message);
    this.name = "DocumentFileUploadValidationError";
  }
}

export class DocumentFileUploadCompensationError extends Error {
  readonly code = "DOCUMENT_FILE_UPLOAD_COMPENSATION_FAILED" as const;
  readonly causeError: unknown;
  readonly cleanupError: unknown;

  constructor(causeError: unknown, cleanupError: unknown) {
    super("El PDF se subió, pero no se pudo completar ni revertir su metadata.");
    this.name = "DocumentFileUploadCompensationError";
    this.causeError = causeError;
    this.cleanupError = cleanupError;
  }
}

function asBytes(value: ArrayBuffer | Uint8Array): Uint8Array {
  return value instanceof Uint8Array ? value : new Uint8Array(value);
}

function hasControlCharacters(value: string): boolean {
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

function safeFilename(value: string): string {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 255 || hasControlCharacters(trimmed)) {
    throw new DocumentFileUploadValidationError("El nombre del PDF no es válido.");
  }
  const base = trimmed.replace(/\\/g, "/").split("/").at(-1) ?? "";
  const sanitized = base
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}._-]+/gu, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 180);
  if (!sanitized || sanitized === "." || sanitized === "..") {
    throw new DocumentFileUploadValidationError("El nombre del PDF no es válido.");
  }
  return sanitized;
}

function safeId(value: string, label: string): string {
  const normalized = value.trim();
  if (
    !normalized ||
    normalized.length > 200 ||
    normalized.includes("/") ||
    normalized.includes("\\") ||
    hasControlCharacters(normalized)
  ) {
    throw new DocumentFileUploadValidationError(`El identificador de ${label} no es válido.`);
  }
  return normalized;
}

function checksum(bytes: Uint8Array): Promise<string> {
  const owned = new Uint8Array(bytes.byteLength);
  owned.set(bytes);
  return crypto.subtle
    .digest("SHA-256", owned.buffer)
    .then((digest) =>
      [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join(""),
    );
}

function isPdf(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  );
}

export async function prepareDocumentFileUpload(
  input: DocumentFileUploadInput,
): Promise<DocumentFileUploadMetadata> {
  if (input.document_type !== "quote" && input.document_type !== "receipt") {
    throw new DocumentFileUploadValidationError("El tipo de documento no es válido.");
  }
  safeId(input.document_id, "documento");
  if (
    typeof input.original_filename !== "string" ||
    typeof input.mime_type !== "string" ||
    !input.body
  ) {
    throw new DocumentFileUploadValidationError("Los datos del PDF no son válidos.");
  }
  const bytes = asBytes(input.body);
  if (!bytes.length || bytes.length > DOCUMENT_FILE_MAX_BYTES) {
    throw new DocumentFileUploadValidationError("El PDF debe pesar entre 1 byte y 5 MiB.");
  }
  if (input.mime_type.trim().toLowerCase() !== "application/pdf") {
    throw new DocumentFileUploadValidationError("Solo se permiten archivos PDF.");
  }
  if (!isPdf(bytes)) {
    throw new DocumentFileUploadValidationError("El contenido no coincide con un PDF.");
  }
  return {
    mime_type: "application/pdf",
    size_bytes: bytes.byteLength,
    checksum_sha256: await checksum(bytes),
    original_filename: input.original_filename.trim(),
    storage_filename: safeFilename(input.original_filename),
  };
}

export function buildDocumentFileObjectKey(
  documentType: DocumentFileUploadType,
  documentId: string,
  fileId: string,
): string {
  if (documentType !== "quote" && documentType !== "receipt") {
    throw new DocumentFileUploadValidationError("El tipo de documento no es válido.");
  }
  return `documents/${documentType}/${safeId(documentId, "documento")}/${safeId(fileId, "archivo")}.pdf`;
}

export async function uploadAndPersistDocumentFile<T>(
  input: {
    readonly store: MediaObjectStore;
    readonly clock: DocumentFileUploadClock;
    readonly bucketScope: string;
    readonly persist: (upload: PreparedDocumentFileUpload) => Promise<T>;
  },
  uploadInput: DocumentFileUploadInput,
): Promise<T> {
  const bytes = asBytes(uploadInput.body);
  const metadata = await prepareDocumentFileUpload(uploadInput);
  const fileId = input.clock.uuid();
  const r2Key = buildDocumentFileObjectKey(
    uploadInput.document_type,
    uploadInput.document_id,
    fileId,
  );
  await input.store.put(r2Key, bytes, {
    httpMetadata: { contentType: metadata.mime_type },
    customMetadata: {
      checksum_sha256: metadata.checksum_sha256,
      document_type: uploadInput.document_type,
      document_id: uploadInput.document_id.trim(),
      bucket_scope: input.bucketScope.trim(),
    },
  });
  try {
    return await input.persist({ file_id: fileId, r2_key: r2Key, metadata, body: bytes });
  } catch (error) {
    try {
      await input.store.delete(r2Key);
    } catch (cleanupError) {
      throw new DocumentFileUploadCompensationError(error, cleanupError);
    }
    throw error;
  }
}
