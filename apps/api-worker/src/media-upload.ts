/** Maximum payload accepted by the first, mediated upload cut. */
export const MEDIA_UPLOAD_MAX_BYTES = 5 * 1024 * 1024;

export const MEDIA_UPLOAD_MIME_TYPES = [
  "image/avif",
  "image/gif",
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type MediaUploadMimeType = (typeof MEDIA_UPLOAD_MIME_TYPES)[number];
export type MediaUploadEntity = "products" | "banners";

export interface MediaUploadClock {
  readonly uuid: () => string;
}

export interface MediaUploadInput {
  readonly entity: MediaUploadEntity;
  readonly entity_id: string;
  readonly original_filename: string;
  readonly mime_type: string;
  readonly body: ArrayBuffer | Uint8Array;
  readonly alt_text?: string | null;
}

export interface MediaUploadMetadata {
  readonly mime_type: MediaUploadMimeType;
  readonly size_bytes: number;
  readonly width: number;
  readonly height: number;
  readonly checksum_sha256: string;
  readonly original_filename: string;
  readonly storage_filename: string;
  readonly alt_text: string | null;
}

export interface PreparedMediaUpload {
  readonly media_id: string;
  readonly r2_key: string;
  readonly metadata: MediaUploadMetadata;
  readonly body: Uint8Array;
}

export interface MediaObjectStore {
  put(
    key: string,
    value: ArrayBuffer | ArrayBufferView | ReadableStream,
    options?: {
      readonly httpMetadata?: { readonly contentType?: string };
      readonly customMetadata?: Readonly<Record<string, string>>;
    },
  ): Promise<unknown>;
  delete(key: string): Promise<void>;
}

export interface StoredMediaObject {
  readonly body: BodyInit;
  readonly etag?: string;
}

export interface MediaObjectReader {
  get(key: string): Promise<StoredMediaObject | null>;
}

export interface MediaUploadPersistence<T> {
  readonly store: MediaObjectStore;
  readonly clock: MediaUploadClock;
  readonly persist: (upload: PreparedMediaUpload) => Promise<T>;
}

export class MediaUploadValidationError extends Error {
  readonly code = "MEDIA_UPLOAD_INVALID" as const;
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "MediaUploadValidationError";
    this.status = status;
  }
}

export class MediaUploadCompensationError extends Error {
  readonly code = "MEDIA_UPLOAD_COMPENSATION_FAILED" as const;
  readonly causeError: unknown;
  readonly cleanupError: unknown;

  constructor(causeError: unknown, cleanupError: unknown) {
    super("El archivo se subió, pero no se pudo completar ni revertir su metadata.");
    this.name = "MediaUploadCompensationError";
    this.causeError = causeError;
    this.cleanupError = cleanupError;
  }
}

function asBytes(value: ArrayBuffer | Uint8Array): Uint8Array {
  return value instanceof Uint8Array ? value : new Uint8Array(value);
}

function ascii(bytes: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...bytes.subarray(start, start + length));
}

function readUint16BE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] ?? 0) * 256 + (bytes[offset + 1] ?? 0);
}

function readUint16LE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] ?? 0) + (bytes[offset + 1] ?? 0) * 256;
}

function readUint24LE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] ?? 0) + (bytes[offset + 1] ?? 0) * 256 + (bytes[offset + 2] ?? 0) * 65_536;
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] ?? 0) * 16_777_216 +
    (bytes[offset + 1] ?? 0) * 65_536 +
    (bytes[offset + 2] ?? 0) * 256 +
    (bytes[offset + 3] ?? 0)
  );
}

function isPng(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    ascii(bytes, 1, 3) === "PNG" &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  );
}

function isGif(bytes: Uint8Array): boolean {
  return bytes.length >= 6 && (ascii(bytes, 0, 6) === "GIF87a" || ascii(bytes, 0, 6) === "GIF89a");
}

function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8;
}

function isWebp(bytes: Uint8Array): boolean {
  return bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP";
}

function isAvif(bytes: Uint8Array): boolean {
  if (bytes.length < 16 || ascii(bytes, 4, 4) !== "ftyp") return false;
  const brands = [ascii(bytes, 8, 4)];
  for (let offset = 16; offset + 4 <= Math.min(bytes.length, 64); offset += 4) {
    brands.push(ascii(bytes, offset, 4));
  }
  return brands.some((brand) => brand === "avif" || brand === "avis");
}

function detectMime(bytes: Uint8Array): MediaUploadMimeType | null {
  if (isPng(bytes)) return "image/png";
  if (isGif(bytes)) return "image/gif";
  if (isJpeg(bytes)) return "image/jpeg";
  if (isWebp(bytes)) return "image/webp";
  if (isAvif(bytes)) return "image/avif";
  return null;
}

function dimensionsFromPng(bytes: Uint8Array): [number, number] | null {
  if (!isPng(bytes) || ascii(bytes, 12, 4) !== "IHDR" || bytes.length < 24) return null;
  return [readUint32BE(bytes, 16), readUint32BE(bytes, 20)];
}

function dimensionsFromGif(bytes: Uint8Array): [number, number] | null {
  if (!isGif(bytes) || bytes.length < 10) return null;
  return [readUint16LE(bytes, 6), readUint16LE(bytes, 8)];
}

function dimensionsFromJpeg(bytes: Uint8Array): [number, number] | null {
  if (!isJpeg(bytes)) return null;
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    while (offset < bytes.length && bytes[offset] === 0xff) offset += 1;
    const marker = bytes[offset++] ?? 0;
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01) continue;
    if (offset + 2 > bytes.length) return null;
    const segmentLength = readUint16BE(bytes, offset);
    if (segmentLength < 2 || offset + segmentLength > bytes.length) return null;
    const isStartOfFrame =
      marker >= 0xc0 && marker <= 0xc3 && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isStartOfFrame && segmentLength >= 7) {
      return [readUint16BE(bytes, offset + 5), readUint16BE(bytes, offset + 3)];
    }
    offset += segmentLength;
  }
  return null;
}

function dimensionsFromWebp(bytes: Uint8Array): [number, number] | null {
  if (!isWebp(bytes) || bytes.length < 12) return null;
  const chunk = ascii(bytes, 12, 4);
  if (chunk === "VP8X") {
    return [1 + readUint24LE(bytes, 24), 1 + readUint24LE(bytes, 27)];
  }
  if (chunk === "VP8L" && bytes.length >= 25) {
    const width = 1 + ((bytes[21] ?? 0) | (((bytes[22] ?? 0) & 0x3f) << 8));
    const height =
      1 + (((bytes[22] ?? 0) >> 6) | ((bytes[23] ?? 0) << 2) | (((bytes[24] ?? 0) & 0x0f) << 10));
    return [width, height];
  }
  if (chunk === "VP8 " && bytes.length >= 30) {
    for (let offset = 20; offset + 10 <= bytes.length; offset += 1) {
      if (bytes[offset] === 0x9d && bytes[offset + 1] === 0x01 && bytes[offset + 2] === 0x2a) {
        return [readUint16LE(bytes, offset + 3) & 0x3fff, readUint16LE(bytes, offset + 5) & 0x3fff];
      }
    }
  }
  return null;
}

function dimensionsFromAvif(bytes: Uint8Array): [number, number] | null {
  if (!isAvif(bytes)) return null;
  const marker = new TextEncoder().encode("ispe");
  for (let offset = 0; offset + marker.length + 16 <= bytes.length; offset += 1) {
    if (!marker.every((value, index) => bytes[offset + index] === value)) continue;
    const width = readUint32BE(bytes, offset + 12);
    const height = readUint32BE(bytes, offset + 16);
    if (width > 0 && height > 0) return [width, height];
  }
  return null;
}

export function detectMediaDimensions(
  mimeType: MediaUploadMimeType,
  bytes: Uint8Array,
): { readonly width: number; readonly height: number } {
  const dimensions =
    mimeType === "image/png"
      ? dimensionsFromPng(bytes)
      : mimeType === "image/gif"
        ? dimensionsFromGif(bytes)
        : mimeType === "image/jpeg"
          ? dimensionsFromJpeg(bytes)
          : mimeType === "image/webp"
            ? dimensionsFromWebp(bytes)
            : dimensionsFromAvif(bytes);
  if (!dimensions || dimensions.some((value) => !Number.isSafeInteger(value) || value <= 0)) {
    throw new MediaUploadValidationError("No se pudieron leer las dimensiones de la imagen.");
  }
  return { width: dimensions[0], height: dimensions[1] };
}

function safeFilename(filename: string): string {
  const trimmed = filename.trim();
  if (!trimmed || trimmed.length > 255 || hasControlCharacters(trimmed)) {
    throw new MediaUploadValidationError("El nombre del archivo no es válido.");
  }
  const base = trimmed.replace(/\\/g, "/").split("/").at(-1) ?? "";
  const sanitized = base
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}._-]+/gu, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 180);
  if (!sanitized || sanitized === "." || sanitized === "..") {
    throw new MediaUploadValidationError("El nombre del archivo no es válido.");
  }
  return sanitized;
}

function validateEntityId(value: string): string {
  const normalized = value.trim();
  if (
    !normalized ||
    normalized.length > 200 ||
    normalized.includes("\\") ||
    normalized.includes("/") ||
    hasControlCharacters(normalized)
  ) {
    throw new MediaUploadValidationError("El identificador del recurso no es válido.");
  }
  return normalized;
}

function validateAltText(value: string | null | undefined): string | null {
  if (value === null || value === undefined || !value.trim()) return null;
  const normalized = value.trim();
  if (normalized.length > 1000 || hasControlCharacters(normalized)) {
    throw new MediaUploadValidationError("El texto alternativo no es válido.");
  }
  return normalized;
}

function hasControlCharacters(value: string): boolean {
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

function toChecksum(bytes: Uint8Array): Promise<string> {
  const ownedBytes = new Uint8Array(bytes.byteLength);
  ownedBytes.set(bytes);
  return crypto.subtle
    .digest("SHA-256", ownedBytes.buffer)
    .then((digest) =>
      [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join(""),
    );
}

export async function prepareMediaUpload(input: MediaUploadInput): Promise<MediaUploadMetadata> {
  if (input.entity !== "products" && input.entity !== "banners") {
    throw new MediaUploadValidationError("El tipo de recurso no es válido.");
  }
  if (
    typeof input.entity_id !== "string" ||
    typeof input.original_filename !== "string" ||
    typeof input.mime_type !== "string"
  ) {
    throw new MediaUploadValidationError("Los datos de la imagen no son válidos.");
  }
  const bytes = asBytes(input.body);
  if (!bytes.length || bytes.length > MEDIA_UPLOAD_MAX_BYTES) {
    throw new MediaUploadValidationError("La imagen debe pesar entre 1 byte y 5 MiB.");
  }
  const declaredMime = input.mime_type.trim().toLowerCase();
  if (!(MEDIA_UPLOAD_MIME_TYPES as readonly string[]).includes(declaredMime)) {
    throw new MediaUploadValidationError("El formato de imagen no está permitido.");
  }
  const detectedMime = detectMime(bytes);
  if (detectedMime !== declaredMime) {
    throw new MediaUploadValidationError("El contenido no coincide con el MIME declarado.");
  }
  const filename = safeFilename(input.original_filename);
  const dimensions = detectMediaDimensions(detectedMime, bytes);
  return {
    mime_type: detectedMime,
    size_bytes: bytes.byteLength,
    ...dimensions,
    checksum_sha256: await toChecksum(bytes),
    original_filename: input.original_filename.trim(),
    storage_filename: filename,
    alt_text: validateAltText(input.alt_text),
  };
}

export function buildMediaObjectKey(
  entity: MediaUploadEntity,
  entityId: string,
  mediaId: string,
  filename: string,
): string {
  return `${entity}/${validateEntityId(entityId)}/${validateEntityId(mediaId)}/${safeFilename(filename)}`;
}

export async function uploadAndPersistMedia<T>(
  { store, clock, persist }: MediaUploadPersistence<T>,
  input: MediaUploadInput,
): Promise<T> {
  const bytes = asBytes(input.body);
  const metadata = await prepareMediaUpload(input);
  const mediaId = clock.uuid();
  const r2Key = buildMediaObjectKey(
    input.entity,
    input.entity_id,
    mediaId,
    metadata.storage_filename,
  );
  await store.put(r2Key, bytes, {
    httpMetadata: { contentType: metadata.mime_type },
    customMetadata: {
      checksum_sha256: metadata.checksum_sha256,
      entity_type: input.entity,
      entity_id: input.entity_id.trim(),
    },
  });
  const upload: PreparedMediaUpload = {
    media_id: mediaId,
    r2_key: r2Key,
    metadata,
    body: bytes,
  };
  try {
    return await persist(upload);
  } catch (error) {
    try {
      await store.delete(r2Key);
    } catch (cleanupError) {
      throw new MediaUploadCompensationError(error, cleanupError);
    }
    throw error;
  }
}

/** Structural adapter for the native Cloudflare binding; no credentials enter the browser. */
export function createR2MediaObjectStore(bucket: MediaObjectStore): MediaObjectStore {
  return bucket;
}

/** Maps a prepared upload to the existing product-media metadata contract. */
export function toProductMediaMetadata(
  upload: PreparedMediaUpload,
  bucketScope: string,
): {
  readonly product_id: string;
  readonly r2_key: string;
  readonly bucket_scope: string;
  readonly mime_type: MediaUploadMimeType;
  readonly size_bytes: number;
  readonly width: number;
  readonly height: number;
  readonly checksum_sha256: string;
  readonly original_filename: string;
  readonly alt_text: string | null;
} {
  const [entity, productId] = upload.r2_key.split("/");
  if (entity !== "products" || !productId) {
    throw new MediaUploadValidationError("La carga no corresponde a un producto.");
  }
  return {
    product_id: productId,
    r2_key: upload.r2_key,
    bucket_scope: bucketScope.trim(),
    mime_type: upload.metadata.mime_type,
    size_bytes: upload.metadata.size_bytes,
    width: upload.metadata.width,
    height: upload.metadata.height,
    checksum_sha256: upload.metadata.checksum_sha256,
    original_filename: upload.metadata.original_filename,
    alt_text: upload.metadata.alt_text,
  };
}
