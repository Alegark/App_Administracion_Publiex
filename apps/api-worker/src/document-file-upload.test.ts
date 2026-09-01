import { describe, expect, it } from "vitest";

import {
  DOCUMENT_FILE_MAX_BYTES,
  DocumentFileUploadCompensationError,
  DocumentFileUploadValidationError,
  buildDocumentFileObjectKey,
  prepareDocumentFileUpload,
  uploadAndPersistDocumentFile,
} from "./document-file-upload";
import type { MediaObjectStore } from "./media-upload";

const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);

function input(body: Uint8Array = pdf) {
  return {
    document_type: "receipt" as const,
    document_id: "receipt-1",
    original_filename: "recibo/cliente final.pdf",
    mime_type: "application/pdf",
    body,
  };
}

describe("document file upload", () => {
  it("valida PDF, normaliza el nombre y calcula un checksum", async () => {
    const metadata = await prepareDocumentFileUpload(input());

    expect(metadata).toMatchObject({
      mime_type: "application/pdf",
      size_bytes: pdf.byteLength,
      original_filename: "recibo/cliente final.pdf",
      storage_filename: "cliente-final.pdf",
    });
    expect(metadata.checksum_sha256).toMatch(/^[a-f0-9]{64}$/u);
    expect(buildDocumentFileObjectKey("receipt", "receipt-1", "file-1")).toBe(
      "documents/receipt/receipt-1/file-1.pdf",
    );
  });

  it("rechaza MIME o contenido que no son PDF y archivos sobredimensionados", async () => {
    await expect(
      prepareDocumentFileUpload({ ...input(), mime_type: "application/octet-stream" }),
    ).rejects.toBeInstanceOf(DocumentFileUploadValidationError);
    await expect(
      prepareDocumentFileUpload({ ...input(), body: new Uint8Array([1, 2, 3]) }),
    ).rejects.toThrow("no coincide con un PDF");
    await expect(
      prepareDocumentFileUpload({
        ...input(),
        body: new Uint8Array(DOCUMENT_FILE_MAX_BYTES + 1),
      }),
    ).rejects.toThrow("entre 1 byte y 5 MiB");
  });

  it("elimina el objeto si falla la persistencia de metadata", async () => {
    const puts: string[] = [];
    const deletes: string[] = [];
    const store: MediaObjectStore = {
      async put(key) {
        puts.push(key);
      },
      async delete(key) {
        deletes.push(key);
      },
    };
    let sequence = 0;

    await expect(
      uploadAndPersistDocumentFile(
        {
          store,
          bucketScope: "private",
          clock: { uuid: () => `file-${++sequence}` },
          persist: async () => {
            throw new Error("metadata failure");
          },
        },
        input(),
      ),
    ).rejects.toThrow("metadata failure");
    expect(puts).toEqual(["documents/receipt/receipt-1/file-1.pdf"]);
    expect(deletes).toEqual(["documents/receipt/receipt-1/file-1.pdf"]);

    const failingStore: MediaObjectStore = {
      async put() {},
      async delete() {
        throw new Error("cleanup failure");
      },
    };
    await expect(
      uploadAndPersistDocumentFile(
        {
          store: failingStore,
          bucketScope: "private",
          clock: { uuid: () => "file-2" },
          persist: async () => {
            throw new Error("metadata failure");
          },
        },
        input(),
      ),
    ).rejects.toBeInstanceOf(DocumentFileUploadCompensationError);
  });
});
