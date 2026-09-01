import { afterEach, describe, expect, it, vi } from "vitest";

import {
  deleteDocumentFile,
  documentFileContentUrl,
  listDocumentFiles,
  uploadDocumentPdf,
} from "./document-files-api";

const file = {
  id: "file-1",
  document_type: "receipt" as const,
  document_id: "receipt-1",
  original_filename: "recibo.pdf",
  mime_type: "application/pdf" as const,
  size_bytes: 6,
  checksum_sha256: "a".repeat(64),
  status: "ready" as const,
  created_by: "owner",
  created_at: "2026-08-31T12:00:00.000Z",
  updated_at: "2026-08-31T12:00:00.000Z",
  deleted_at: null,
};

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

afterEach(() => vi.unstubAllGlobals());

describe("document-files-api", () => {
  it("lista los PDFs asociados sin exponer claves de almacenamiento", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({ files: [file], request_id: "r1" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(listDocumentFiles("receipt", "receipt-1")).resolves.toEqual([file]);
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/documents/receipt/receipt-1/files", {
      headers: { accept: "application/json" },
    });
  });

  it("envía el PDF como multipart con idempotencia", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({ file, request_id: "r2" }, 201));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("crypto", { randomUUID: () => "11111111-1111-4111-8111-111111111111" });

    await expect(
      uploadDocumentPdf("receipt", "receipt-1", new Uint8Array([1, 2, 3]), "recibo.pdf"),
    ).resolves.toEqual(file);
    const [endpoint, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(endpoint).toBe("/api/v1/documents/receipt/receipt-1/files");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>)["Idempotency-Key"]).toBe(
      "11111111-1111-4111-8111-111111111111",
    );
    expect(init.body).toBeInstanceOf(FormData);
    expect((init.body as FormData).get("file")).toBeInstanceOf(File);
  });

  it("elimina por la ruta del archivo y construye la URL de contenido", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({ files: [], request_id: "r3" }));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("crypto", { randomUUID: () => "22222222-2222-4222-8222-222222222222" });

    await expect(deleteDocumentFile("receipt", "receipt-1", "file-1")).resolves.toEqual([]);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/documents/receipt/receipt-1/files/file-1");
    expect(documentFileContentUrl("receipt", "receipt-1", "file-1")).toBe(
      "/api/v1/documents/receipt/receipt-1/files/file-1/content",
    );
  });
});
