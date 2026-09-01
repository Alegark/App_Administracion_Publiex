import { describe, expect, it } from "vitest";

import {
  documentFileContentEndpoint,
  documentFileEndpoint,
  documentFilesEndpoint,
  isDocumentFile,
  isDocumentFileListResponse,
  isDocumentFileResponse,
} from "./index";

const file = {
  id: "file-1",
  document_type: "quote" as const,
  document_id: "quote-1",
  original_filename: "presupuesto-00001.pdf",
  mime_type: "application/pdf" as const,
  size_bytes: 128,
  checksum_sha256: "a".repeat(64),
  status: "ready" as const,
  created_by: "owner",
  created_at: "2026-08-31T12:00:00.000Z",
  updated_at: "2026-08-31T12:00:00.000Z",
  deleted_at: null,
};

describe("document file contract", () => {
  it("valida metadata publica sin exponer la clave R2", () => {
    expect(isDocumentFile(file)).toBe(true);
    expect(isDocumentFile({ ...file, r2_key: "documents/secret.pdf" })).toBe(false);
    expect(isDocumentFile({ ...file, status: "pending_delete", deleted_at: null })).toBe(false);
  });

  it("valida respuestas de lista y detalle", () => {
    expect(isDocumentFileListResponse({ files: [file], request_id: "req-1" })).toBe(true);
    expect(isDocumentFileResponse({ file, request_id: "req-2" })).toBe(true);
    expect(
      isDocumentFileListResponse({
        files: [{ ...file, mime_type: "image/png" }],
        request_id: "req-1",
      }),
    ).toBe(false);
  });

  it("codifica tipo, documento y archivo en las rutas", () => {
    expect(documentFilesEndpoint("quote", "quote / 1")).toBe(
      "/api/v1/documents/quote/quote%20%2F%201/files",
    );
    expect(documentFileEndpoint("receipt", "receipt-1", "file / 1")).toBe(
      "/api/v1/documents/receipt/receipt-1/files/file%20%2F%201",
    );
    expect(documentFileContentEndpoint("receipt", "receipt-1", "file-1")).toBe(
      "/api/v1/documents/receipt/receipt-1/files/file-1/content",
    );
  });
});
