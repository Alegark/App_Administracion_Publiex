import {
  isProductMediaListResponse,
  productMediaCoverEndpoint,
  productMediaContentEndpoint,
  productMediaEndpoint,
  productMediaItemEndpoint,
  productMediaOrderEndpoint,
  isUpdateProductMediaRequest,
} from "@publiex/api-contract";
import type {
  ProductMedia,
  ReorderProductMediaRequest,
  UpdateProductMediaRequest,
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

export class ProductMediaUpdateError extends Error {
  readonly status: number;
  readonly code: string | undefined;

  constructor(status: number, code: string | undefined) {
    super("No se pudieron cargar o actualizar las imágenes del producto.");
    this.name = "ProductMediaUpdateError";
    this.status = status;
    this.code = code;
  }
}

async function readMediaList(response: Response): Promise<readonly ProductMedia[]> {
  const body = await readJson(response);
  if (!response.ok || !isProductMediaListResponse(body)) {
    throw new ProductMediaUpdateError(response.status, readErrorCode(body));
  }
  return body.media;
}

function mutationHeaders(): HeadersInit {
  return {
    accept: "application/json",
    "content-type": "application/json",
    "Idempotency-Key": crypto.randomUUID(),
  };
}

export async function listProductMedia(productId: string): Promise<readonly ProductMedia[]> {
  const response = await fetch(productMediaEndpoint(productId), {
    headers: { accept: "application/json" },
  });
  return readMediaList(response);
}

export function productMediaContentUrl(productId: string, mediaId: string): string {
  return productMediaContentEndpoint(productId, mediaId);
}

export async function uploadProductMedia(
  productId: string,
  file: File,
  altText?: string | null,
): Promise<readonly ProductMedia[]> {
  const form = new FormData();
  form.append("file", file, file.name);
  if (altText?.trim()) form.append("alt_text", altText.trim());
  const response = await fetchMutation(productMediaEndpoint(productId), {
    method: "POST",
    headers: {
      accept: "application/json",
      "Idempotency-Key": crypto.randomUUID(),
    },
    body: form,
  });
  return readMediaList(response);
}

export async function reorderProductMedia(
  productId: string,
  mediaIds: readonly string[],
): Promise<readonly ProductMedia[]> {
  const body: ReorderProductMediaRequest = { media_ids: [...mediaIds] };
  const response = await fetchMutation(productMediaOrderEndpoint(productId), {
    method: "PUT",
    headers: mutationHeaders(),
    body: JSON.stringify(body),
  });
  return readMediaList(response);
}

export async function setProductMediaCover(
  productId: string,
  mediaId: string,
): Promise<readonly ProductMedia[]> {
  const response = await fetchMutation(productMediaCoverEndpoint(productId, mediaId), {
    method: "PUT",
    headers: mutationHeaders(),
  });
  return readMediaList(response);
}

export async function updateProductMediaAltText(
  productId: string,
  mediaId: string,
  altText: string | null,
): Promise<readonly ProductMedia[]> {
  const body: UpdateProductMediaRequest = { alt_text: altText };
  if (!isUpdateProductMediaRequest(body)) {
    throw new ProductMediaUpdateError(400, "VALIDATION_ERROR");
  }
  const response = await fetchMutation(productMediaItemEndpoint(productId, mediaId), {
    method: "PATCH",
    headers: mutationHeaders(),
    body: JSON.stringify(body),
  });
  return readMediaList(response);
}

export async function deleteProductMedia(
  productId: string,
  mediaId: string,
): Promise<readonly ProductMedia[]> {
  const response = await fetchMutation(productMediaItemEndpoint(productId, mediaId), {
    method: "DELETE",
    headers: {
      accept: "application/json",
      "Idempotency-Key": crypto.randomUUID(),
    },
  });
  return readMediaList(response);
}
