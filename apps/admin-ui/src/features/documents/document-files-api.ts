import {
  documentFileContentEndpoint,
  documentFilesEndpoint,
  isDocumentFileListResponse,
  isDocumentFileResponse,
} from "@publiex/api-contract";
import type {
  DocumentFile,
  DocumentFileListResponse,
  DocumentFileType,
} from "@publiex/api-contract";

import { fetchMutation } from "../../app/mutation-guard";

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

function readErrorCode(body: unknown): string | undefined {
  if (!body || typeof body !== "object") return undefined;
  const error = (body as { error?: unknown }).error;
  if (!error || typeof error !== "object") return undefined;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code : undefined;
}

export class DocumentFileMutationError extends Error {
  readonly status: number;
  readonly code: string | undefined;

  constructor(status: number, code: string | undefined, message = "No se pudo guardar el PDF.") {
    super(message);
    this.name = "DocumentFileMutationError";
    this.status = status;
    this.code = code;
  }
}

function documentType(value: string): DocumentFileType {
  if (value === "quote" || value === "receipt") return value;
  throw new Error("El tipo de documento no es válido.");
}

async function readDocumentList(
  response: Response,
  message = "No se pudieron cargar los documentos guardados.",
): Promise<DocumentFileListResponse> {
  const body = await readJson(response);
  if (!response.ok || !isDocumentFileListResponse(body)) {
    throw new DocumentFileMutationError(response.status, readErrorCode(body), message);
  }
  return body;
}

export async function listDocumentFiles(
  type: string,
  documentId: string,
): Promise<readonly DocumentFile[]> {
  const response = await fetch(documentFilesEndpoint(documentType(type), documentId), {
    headers: { accept: "application/json" },
  });
  const body = await readDocumentList(response, "No se pudieron cargar los documentos guardados.");
  return [...body.files];
}

export async function uploadDocumentPdf(
  type: string,
  documentId: string,
  bytes: Uint8Array,
  filename: string,
): Promise<DocumentFile> {
  const form = new FormData();
  const owned = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(owned).set(bytes);
  form.set("file", new File([owned], filename, { type: "application/pdf" }));
  const response = await fetchMutation(documentFilesEndpoint(documentType(type), documentId), {
    method: "POST",
    headers: {
      accept: "application/json",
      "Idempotency-Key": crypto.randomUUID(),
    },
    body: form,
  });
  const body = await readJson(response);
  if (!response.ok || !isDocumentFileResponse(body)) {
    throw new DocumentFileMutationError(response.status, readErrorCode(body));
  }
  return body.file;
}

export async function deleteDocumentFile(
  type: string,
  documentId: string,
  fileId: string,
): Promise<readonly DocumentFile[]> {
  const response = await fetchMutation(
    `${documentFilesEndpoint(documentType(type), documentId)}/${encodeURIComponent(fileId)}`,
    {
      method: "DELETE",
      headers: {
        accept: "application/json",
        "Idempotency-Key": crypto.randomUUID(),
      },
    },
  );
  const body = await readDocumentList(response, "No se pudo eliminar el PDF guardado.");
  return [...body.files];
}

export function documentFileContentUrl(type: string, documentId: string, fileId: string): string {
  return documentFileContentEndpoint(documentType(type), documentId, fileId);
}
