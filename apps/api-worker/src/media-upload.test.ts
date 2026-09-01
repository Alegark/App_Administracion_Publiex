import { describe, expect, it } from "vitest";

import {
  MEDIA_UPLOAD_MAX_BYTES,
  MediaUploadCompensationError,
  MediaUploadValidationError,
  buildMediaObjectKey,
  detectMediaDimensions,
  prepareMediaUpload,
  toProductMediaMetadata,
  uploadAndPersistMedia,
  type MediaObjectStore,
} from "./media-upload";

function bytes(...values: number[]): Uint8Array {
  return new Uint8Array(values);
}

function text(value: string): number[] {
  return [...new TextEncoder().encode(value)];
}

function png(width = 320, height = 180): Uint8Array {
  return bytes(
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    0,
    0,
    0,
    13,
    ...text("IHDR"),
    (width >>> 24) & 0xff,
    (width >>> 16) & 0xff,
    (width >>> 8) & 0xff,
    width & 0xff,
    (height >>> 24) & 0xff,
    (height >>> 16) & 0xff,
    (height >>> 8) & 0xff,
    height & 0xff,
  );
}

function gif(width = 64, height = 48): Uint8Array {
  return bytes(
    ..."GIF89a".split("").map((character) => character.charCodeAt(0)),
    width & 0xff,
    width >> 8,
    height & 0xff,
    height >> 8,
  );
}

function jpeg(width = 640, height = 480): Uint8Array {
  return bytes(
    0xff,
    0xd8,
    0xff,
    0xc0,
    0,
    7,
    8,
    (height >>> 8) & 0xff,
    height & 0xff,
    (width >>> 8) & 0xff,
    width & 0xff,
    0xff,
  );
}

function webp(width = 128, height = 96): Uint8Array {
  return bytes(
    ...text("RIFF"),
    0,
    0,
    0,
    0,
    ...text("WEBP"),
    ...text("VP8X"),
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    (width - 1) & 0xff,
    ((width - 1) >> 8) & 0xff,
    ((width - 1) >> 16) & 0xff,
    (height - 1) & 0xff,
    ((height - 1) >> 8) & 0xff,
    ((height - 1) >> 16) & 0xff,
  );
}

function avif(width = 1920, height = 1080): Uint8Array {
  const value = new Uint8Array(40);
  value.set(bytes(0, 0, 0, 24), 0);
  value.set(bytes(...text("ftyp")), 4);
  value.set(bytes(...text("avif")), 8);
  value.set(bytes(...text("ispe")), 20);
  value.set(bytes(0, 0, 0, 0), 24);
  value.set(bytes(0, 0, 0, 0), 28);
  value.set(
    bytes((width >>> 24) & 0xff, (width >>> 16) & 0xff, (width >>> 8) & 0xff, width & 0xff),
    32,
  );
  value.set(
    bytes((height >>> 24) & 0xff, (height >>> 16) & 0xff, (height >>> 8) & 0xff, height & 0xff),
    36,
  );
  return value;
}

class FakeStore implements MediaObjectStore {
  readonly puts: Array<{ key: string; body: Uint8Array; contentType?: string }> = [];
  readonly deletes: string[] = [];
  failDelete = false;

  async put(
    key: string,
    value: ArrayBuffer | ArrayBufferView | ReadableStream,
    options?: { readonly httpMetadata?: { readonly contentType?: string } },
  ): Promise<void> {
    if (value instanceof ReadableStream) throw new Error("stream inesperado");
    const body =
      value instanceof ArrayBuffer
        ? new Uint8Array(value)
        : new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    this.puts.push({
      key,
      body: new Uint8Array(body),
      contentType: options?.httpMetadata?.contentType,
    });
  }

  async delete(key: string): Promise<void> {
    if (this.failDelete) throw new Error("delete failed");
    this.deletes.push(key);
  }
}

describe("media upload policy", () => {
  it.each([
    ["image/png", png(), { width: 320, height: 180 }],
    ["image/gif", gif(), { width: 64, height: 48 }],
    ["image/jpeg", jpeg(), { width: 640, height: 480 }],
    ["image/webp", webp(), { width: 128, height: 96 }],
    ["image/avif", avif(), { width: 1920, height: 1080 }],
  ] as const)("detecta dimensiones de %s", (mime, payload, expected) => {
    expect(detectMediaDimensions(mime, payload)).toEqual(expected);
  });

  it("valida contenido, MIME, nombre, tamaño y calcula checksum", async () => {
    const metadata = await prepareMediaUpload({
      entity: "products",
      entity_id: "product-1",
      original_filename: "../ cartelera 01.png",
      mime_type: "image/png",
      body: png(),
      alt_text: "  Cartelera de ejemplo  ",
    });

    expect(metadata).toMatchObject({
      mime_type: "image/png",
      size_bytes: png().byteLength,
      width: 320,
      height: 180,
      original_filename: "../ cartelera 01.png",
      storage_filename: "cartelera-01.png",
      alt_text: "Cartelera de ejemplo",
    });
    expect(metadata.checksum_sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it("rechaza MIME falso, formatos desconocidos y payloads fuera del límite", async () => {
    await expect(
      prepareMediaUpload({
        entity: "products",
        entity_id: "product-1",
        original_filename: "image.png",
        mime_type: "image/png",
        body: jpeg(),
      }),
    ).rejects.toBeInstanceOf(MediaUploadValidationError);
    await expect(
      prepareMediaUpload({
        entity: "products",
        entity_id: "product-1",
        original_filename: "image.svg",
        mime_type: "image/svg+xml",
        body: bytes(1, 2, 3),
      }),
    ).rejects.toBeInstanceOf(MediaUploadValidationError);
    await expect(
      prepareMediaUpload({
        entity: "products",
        entity_id: "product-1",
        original_filename: "large.png",
        mime_type: "image/png",
        body: new Uint8Array(MEDIA_UPLOAD_MAX_BYTES + 1),
      }),
    ).rejects.toBeInstanceOf(MediaUploadValidationError);
  });

  it("genera la clave del servidor y persiste metadata después de guardar el objeto", async () => {
    const store = new FakeStore();
    const result = await uploadAndPersistMedia(
      {
        store,
        clock: { uuid: () => "media-1" },
        persist: async (upload) => upload,
      },
      {
        entity: "products",
        entity_id: "product-1",
        original_filename: "foto.png",
        mime_type: "image/png",
        body: png(),
      },
    );

    expect(result.r2_key).toBe("products/product-1/media-1/foto.png");
    expect(store.puts[0]).toMatchObject({
      key: result.r2_key,
      contentType: "image/png",
    });
    expect(toProductMediaMetadata(result, "staging-private")).toMatchObject({
      product_id: "product-1",
      r2_key: result.r2_key,
      bucket_scope: "staging-private",
      checksum_sha256: result.metadata.checksum_sha256,
    });
  });

  it("compensa el objeto si falla la persistencia de metadata", async () => {
    const store = new FakeStore();
    const failure = new Error("turso unavailable");
    await expect(
      uploadAndPersistMedia(
        {
          store,
          clock: { uuid: () => "media-2" },
          persist: async () => {
            throw failure;
          },
        },
        {
          entity: "banners",
          entity_id: "banner-1",
          original_filename: "banner.gif",
          mime_type: "image/gif",
          body: gif(),
        },
      ),
    ).rejects.toBe(failure);
    expect(store.deletes).toEqual(["banners/banner-1/media-2/banner.gif"]);
  });

  it("expone una falla de compensación sin ocultar que el objeto pudo quedar huérfano", async () => {
    const store = new FakeStore();
    store.failDelete = true;
    await expect(
      uploadAndPersistMedia(
        {
          store,
          clock: { uuid: () => "media-3" },
          persist: async () => {
            throw new Error("metadata failed");
          },
        },
        {
          entity: "products",
          entity_id: "product-1",
          original_filename: "foto.webp",
          mime_type: "image/webp",
          body: webp(),
        },
      ),
    ).rejects.toBeInstanceOf(MediaUploadCompensationError);
  });

  it("no permite segmentos de ruta controlados por el nombre del recurso", () => {
    expect(() => buildMediaObjectKey("products", "product/1", "media-1", "image.png")).toThrow(
      MediaUploadValidationError,
    );
  });
});
