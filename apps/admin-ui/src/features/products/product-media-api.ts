import { productMediaEndpoint, productMediaItemEndpoint } from "@publiex/api-contract";
import type { MediaObject, PatchMediaRequest } from "@publiex/api-contract";

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

function message(body: unknown, fallback: string): string {
  if (body && typeof body === "object") {
    const error = (body as { error?: { message?: unknown } }).error;
    if (typeof error?.message === "string" && error.message.trim()) return error.message;
  }
  return fallback;
}

function mediaList(body: unknown): MediaObject[] | null {
  if (!body || typeof body !== "object") return null;
  const media = (body as { media?: unknown }).media;
  return Array.isArray(media) ? (media as MediaObject[]) : null;
}

export async function listProductMedia(productId: string): Promise<MediaObject[]> {
  const response = await fetch(productMediaEndpoint(productId), {
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  const media = mediaList(body);
  if (!response.ok || !media) throw new Error(message(body, "No se pudieron cargar las imágenes."));
  return media;
}

export async function uploadProductMedia(
  productId: string,
  file: File,
  altText?: string,
): Promise<MediaObject> {
  const form = new FormData();
  form.set("file", file);
  if (altText?.trim()) form.set("alt_text", altText.trim());
  const response = await fetch(productMediaEndpoint(productId), {
    method: "POST",
    body: form,
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  const media = body && typeof body === "object" ? (body as { media?: unknown }).media : undefined;
  if (!response.ok || !media || typeof media !== "object")
    throw new Error(message(body, "No se pudo subir la imagen."));
  return media as MediaObject;
}

export async function patchProductMedia(
  productId: string,
  mediaId: string,
  patch: PatchMediaRequest,
): Promise<MediaObject[]> {
  const response = await fetch(productMediaItemEndpoint(productId, mediaId), {
    method: "PATCH",
    headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify(patch),
  });
  const body = await readJson(response);
  const media = mediaList(body);
  if (!response.ok || !media) throw new Error(message(body, "No se pudo actualizar la imagen."));
  return media;
}

export async function deleteProductMedia(productId: string, mediaId: string): Promise<void> {
  const response = await fetch(productMediaItemEndpoint(productId, mediaId), {
    method: "DELETE",
    headers: { accept: "application/json" },
  });
  if (!response.ok)
    throw new Error(message(await readJson(response), "No se pudo eliminar la imagen."));
}
