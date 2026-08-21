import {
  BANNERS_ENDPOINT,
  bannerEndpoint,
  bannerMediaEndpoint,
  bannerMediaItemEndpoint,
} from "@publiex/api-contract";
import type {
  Banner,
  CreateBannerRequest,
  MediaObject,
  PatchBannerRequest,
  PatchMediaRequest,
} from "@publiex/api-contract";

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

function errorMessage(body: unknown, fallback: string): string {
  if (body && typeof body === "object") {
    const error = (body as { error?: { message?: unknown } }).error;
    if (typeof error?.message === "string" && error.message.trim()) return error.message;
  }
  return fallback;
}

function bannerList(body: unknown): Banner[] | null {
  if (!body || typeof body !== "object") return null;
  const banners = (body as { banners?: unknown }).banners;
  return Array.isArray(banners) ? (banners as Banner[]) : null;
}

function bannerBody(body: unknown): Banner | null {
  if (!body || typeof body !== "object") return null;
  const banner = (body as { banner?: unknown }).banner;
  return banner && typeof banner === "object" ? (banner as Banner) : null;
}

function mediaList(body: unknown): MediaObject[] | null {
  if (!body || typeof body !== "object") return null;
  const media = (body as { media?: unknown }).media;
  return Array.isArray(media) ? (media as MediaObject[]) : null;
}

export async function listBanners(): Promise<Banner[]> {
  const response = await fetch(BANNERS_ENDPOINT, { headers: { accept: "application/json" } });
  const body = await readJson(response);
  const banners = bannerList(body);
  if (!response.ok || !banners) {
    throw new Error(errorMessage(body, "No se pudieron cargar los banners."));
  }
  return banners;
}

export async function createBanner(input: CreateBannerRequest): Promise<Banner> {
  const response = await fetch(BANNERS_ENDPOINT, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "Idempotency-Key": crypto.randomUUID(),
    },
    body: JSON.stringify(input),
  });
  const body = await readJson(response);
  const banner = bannerBody(body);
  if (!response.ok || !banner) {
    throw new Error(errorMessage(body, "No se pudo guardar el banner."));
  }
  return banner;
}

export async function updateBanner(
  id: string,
  revision: number,
  patch: PatchBannerRequest,
): Promise<Banner> {
  const response = await fetch(bannerEndpoint(id), {
    method: "PATCH",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "Idempotency-Key": crypto.randomUUID(),
      "If-Match": `"${revision}"`,
    },
    body: JSON.stringify(patch),
  });
  const body = await readJson(response);
  const banner = bannerBody(body);
  if (!response.ok || !banner) {
    throw new Error(errorMessage(body, "No se pudo actualizar el banner."));
  }
  return banner;
}

export async function deleteBanner(id: string, revision: number): Promise<void> {
  const response = await fetch(bannerEndpoint(id), {
    method: "DELETE",
    headers: { accept: "application/json", "If-Match": `"${revision}"` },
  });
  if (!response.ok) {
    throw new Error(errorMessage(await readJson(response), "No se pudo eliminar el banner."));
  }
}

export async function uploadBannerMedia(
  bannerId: string,
  file: File,
  altText?: string,
): Promise<MediaObject> {
  const form = new FormData();
  form.set("file", file);
  if (altText?.trim()) form.set("alt_text", altText.trim());
  const response = await fetch(bannerMediaEndpoint(bannerId), {
    method: "POST",
    headers: { accept: "application/json" },
    body: form,
  });
  const body = await readJson(response);
  const media = body && typeof body === "object" ? (body as { media?: unknown }).media : undefined;
  if (!response.ok || !media || typeof media !== "object") {
    throw new Error(errorMessage(body, "No se pudo subir la imagen del banner."));
  }
  return media as MediaObject;
}

export async function patchBannerMedia(
  bannerId: string,
  mediaId: string,
  patch: PatchMediaRequest,
): Promise<MediaObject[]> {
  const response = await fetch(bannerMediaItemEndpoint(bannerId, mediaId), {
    method: "PATCH",
    headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify(patch),
  });
  const body = await readJson(response);
  const media = mediaList(body);
  if (!response.ok || !media) {
    throw new Error(errorMessage(body, "No se pudo actualizar la imagen del banner."));
  }
  return media;
}

export async function deleteBannerMedia(bannerId: string, mediaId: string): Promise<void> {
  const response = await fetch(bannerMediaItemEndpoint(bannerId, mediaId), {
    method: "DELETE",
    headers: { accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(
      errorMessage(await readJson(response), "No se pudo eliminar la imagen del banner."),
    );
  }
}
