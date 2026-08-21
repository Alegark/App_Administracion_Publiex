import {
  BANNERS_ENDPOINT,
  MEDIA_ENDPOINT,
  PRODUCTS_ENDPOINT,
  isCreateBannerRequest,
  isPatchBannerRequest,
  isPatchMediaRequest,
  mediaEndpoint,
} from "@publiex/api-contract";
import type { CreateBannerRequest, PatchBannerRequest } from "@publiex/api-contract";

import { BannerValidationError, MediaRepository, MediaValidationError } from "./media-repository";
import { RecordNotFoundError, RevisionConflictError } from "./turso";
import type { TursoClock, TursoExecutor } from "./turso";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"]);

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
} as const;

function json(body: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  for (const [name, value] of Object.entries(JSON_HEADERS)) headers.set(name, value);
  return Response.json(body, { ...init, headers });
}

function errorResponse(
  code:
    | "VALIDATION_ERROR"
    | "PRECONDITION_REQUIRED"
    | "REVISION_CONFLICT"
    | "NOT_FOUND"
    | "METHOD_NOT_ALLOWED"
    | "SERVICE_UNAVAILABLE"
    | "INTERNAL",
  message: string,
  requestId: string,
  status: number,
): Response {
  return json({ error: { code, message, request_id: requestId } }, { status });
}

function decodeSegment(value: string): string | undefined {
  try {
    const decoded = decodeURIComponent(value);
    return decoded.length > 0 && decoded.length <= 200 ? decoded : undefined;
  } catch {
    return undefined;
  }
}

function parseIfMatch(value: string | null): number | undefined {
  if (!value) return undefined;
  const match = /^"([1-9]\d*)"$/.exec(value);
  if (!match) return undefined;
  const revision = Number(match[1]);
  return Number.isSafeInteger(revision) ? revision : undefined;
}

function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  return crypto.subtle.digest("SHA-256", buffer).then((digest) =>
    Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join(""),
  );
}

function sniffMime(bytes: Uint8Array): string | undefined {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  )
    return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return "image/jpeg";
  if (bytes.length >= 6 && new TextDecoder().decode(bytes.slice(0, 6)).startsWith("GIF8"))
    return "image/gif";
  if (
    bytes.length >= 12 &&
    new TextDecoder().decode(bytes.slice(0, 12)).startsWith("RIFF") &&
    new TextDecoder().decode(bytes.slice(8, 12)).startsWith("WEBP")
  )
    return "image/webp";
  if (bytes.length >= 12 && new TextDecoder().decode(bytes.slice(4, 12)).includes("ftyp"))
    return "image/avif";
  return undefined;
}

function safeFilename(name: string, mime: string): string {
  const base =
    name
      .normalize("NFKC")
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "imagen";
  const extension = mime.split("/")[1]?.replace("jpeg", "jpg") ?? "bin";
  const withoutExtension = base.replace(/\.[a-z0-9]+$/i, "");
  return `${withoutExtension}.${extension}`;
}

function isMultipart(request: Request): boolean {
  return (
    request.headers.get("content-type")?.toLowerCase().startsWith("multipart/form-data") === true
  );
}

async function upload(
  request: Request,
  bucket: R2Bucket,
  repository: MediaRepository,
  relation: "product" | "banner",
  entityId: string,
  actor: string,
  clock: TursoClock,
  requestId: string,
): Promise<Response> {
  if (!isMultipart(request))
    return errorResponse(
      "VALIDATION_ERROR",
      "La carga requiere multipart/form-data.",
      requestId,
      400,
    );
  const form = await request.formData();
  const value = form.get("file");
  if (!(value instanceof File))
    return errorResponse("VALIDATION_ERROR", "Falta el archivo de imagen.", requestId, 400);
  if (value.size <= 0 || value.size > MAX_IMAGE_BYTES)
    return errorResponse(
      "VALIDATION_ERROR",
      "La imagen debe pesar entre 1 B y 5 MiB.",
      requestId,
      400,
    );
  const declaredMime = value.type.toLowerCase();
  if (!ALLOWED_MIME.has(declaredMime))
    return errorResponse("VALIDATION_ERROR", "Formato de imagen no permitido.", requestId, 400);
  const buffer = await value.arrayBuffer();
  const detectedMime = sniffMime(new Uint8Array(buffer));
  if (detectedMime && detectedMime !== declaredMime)
    return errorResponse(
      "VALIDATION_ERROR",
      "El contenido no coincide con el tipo de imagen.",
      requestId,
      400,
    );
  const id = clock.uuid();
  const filename = safeFilename(value.name, declaredMime);
  const prefix = relation === "product" ? "products" : "banners";
  const key = `${prefix}/${entityId}/${id}/${filename}`;
  const checksum = await sha256Hex(buffer);
  try {
    await bucket.put(key, buffer, {
      httpMetadata: {
        contentType: declaredMime,
        cacheControl: "private, max-age=31536000, immutable",
      },
      customMetadata: { checksum_sha256: checksum, uploaded_by: actor, request_id: requestId },
      sha256: checksum,
    });
    const altValue = form.get("alt_text");
    await repository.attach({
      id,
      r2_key: key,
      bucket_scope: "staging-private",
      mime_type: declaredMime,
      size_bytes: value.size,
      checksum_sha256: checksum,
      original_filename: value.name.slice(0, 255),
      created_by: actor,
      relation,
      entity_id: entityId,
      alt_text: typeof altValue === "string" ? altValue : null,
    });
    const media = await repository.get(id, (mediaId) => mediaEndpoint(mediaId));
    return json({ media, request_id: requestId }, { status: 201 });
  } catch (error) {
    await bucket.delete(key).catch(() => undefined);
    if (error instanceof MediaValidationError || error instanceof BannerValidationError)
      return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
    return errorResponse("SERVICE_UNAVAILABLE", "No se pudo registrar la imagen.", requestId, 503);
  }
}

async function parseJson(request: Request): Promise<unknown | undefined> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}

export interface MediaRouteEnv {
  readonly MEDIA_BUCKET?: R2Bucket;
}

export async function handleMediaRoutes(
  request: Request,
  env: MediaRouteEnv,
  executor: TursoExecutor | undefined,
  actor: string,
  requestId: string,
  clock: TursoClock,
): Promise<Response | undefined> {
  const url = new URL(request.url);
  const path = url.pathname;
  const isProductMedia = path.startsWith(`${PRODUCTS_ENDPOINT}/`) && path.includes("/media");
  const isBannerRoute = path === BANNERS_ENDPOINT || path.startsWith(`${BANNERS_ENDPOINT}/`);
  const isMediaObject = path.startsWith(`${MEDIA_ENDPOINT}/`);
  if (!isProductMedia && !isBannerRoute && !isMediaObject) return undefined;
  if (!executor)
    return errorResponse(
      "SERVICE_UNAVAILABLE",
      "La base de datos no esta configurada.",
      requestId,
      503,
    );
  const repository = new MediaRepository(executor, clock);

  if (isMediaObject) {
    const id = decodeSegment(path.slice(MEDIA_ENDPOINT.length + 1));
    if (!id)
      return errorResponse("VALIDATION_ERROR", "El identificador no es valido.", requestId, 400);
    if (request.method !== "GET")
      return errorResponse(
        "METHOD_NOT_ALLOWED",
        "Metodo no permitido para esta ruta.",
        requestId,
        405,
      );
    if (!env.MEDIA_BUCKET)
      return errorResponse(
        "SERVICE_UNAVAILABLE",
        "El almacenamiento R2 no esta configurado.",
        requestId,
        503,
      );
    const media = await repository.get(id, (mediaId) => mediaEndpoint(mediaId));
    if (!media || media.status !== "ready")
      return errorResponse("NOT_FOUND", "La imagen no existe.", requestId, 404);
    const object = await env.MEDIA_BUCKET.get(media.r2_key);
    if (!object) return errorResponse("NOT_FOUND", "La imagen no esta disponible.", requestId, 404);
    const headers = new Headers({
      "content-type": object.httpMetadata?.contentType ?? media.mime_type,
      "cache-control": "private, max-age=300",
      etag: object.httpEtag,
    });
    return new Response(object.body, { status: 200, headers });
  }

  if (isProductMedia) {
    const segments = path.slice(PRODUCTS_ENDPOINT.length + 1).split("/");
    if (segments.length < 2 || segments[1] !== "media" || segments.length > 3)
      return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
    const productId = decodeSegment(segments[0] ?? "");
    const mediaId = segments[2] ? decodeSegment(segments[2]) : undefined;
    if (!productId || (segments[2] && !mediaId))
      return errorResponse("VALIDATION_ERROR", "El identificador no es valido.", requestId, 400);
    if (!mediaId) {
      if (request.method === "GET")
        return json({
          media: await repository.listProduct(productId, (id) => mediaEndpoint(id)),
          request_id: requestId,
        });
      if (request.method === "POST") {
        if (!env.MEDIA_BUCKET)
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "El almacenamiento R2 no esta configurado.",
            requestId,
            503,
          );
        return upload(
          request,
          env.MEDIA_BUCKET,
          repository,
          "product",
          productId,
          actor,
          clock,
          requestId,
        );
      }
      return errorResponse(
        "METHOD_NOT_ALLOWED",
        "Metodo no permitido para esta ruta.",
        requestId,
        405,
      );
    }
    if (request.method === "PATCH") {
      const body = await parseJson(request);
      if (!isPatchMediaRequest(body))
        return errorResponse(
          "VALIDATION_ERROR",
          "La actualizacion de imagen no es valida.",
          requestId,
          400,
        );
      try {
        await repository.patchProduct(productId, mediaId, body);
        return json({
          media: await repository.listProduct(productId, (id) => mediaEndpoint(id)),
          request_id: requestId,
        });
      } catch (error) {
        return errorResponse(
          error instanceof RecordNotFoundError ? "NOT_FOUND" : "SERVICE_UNAVAILABLE",
          error instanceof RecordNotFoundError
            ? "La imagen no existe."
            : "No se pudo actualizar la imagen.",
          requestId,
          error instanceof RecordNotFoundError ? 404 : 503,
        );
      }
    }
    if (request.method === "DELETE") {
      try {
        await repository.softDelete("product_media", "product_id", productId, mediaId);
        return new Response(null, { status: 204 });
      } catch (error) {
        return errorResponse(
          error instanceof RecordNotFoundError ? "NOT_FOUND" : "SERVICE_UNAVAILABLE",
          error instanceof RecordNotFoundError
            ? "La imagen no existe."
            : "No se pudo eliminar la imagen.",
          requestId,
          error instanceof RecordNotFoundError ? 404 : 503,
        );
      }
    }
    return errorResponse(
      "METHOD_NOT_ALLOWED",
      "Metodo no permitido para esta ruta.",
      requestId,
      405,
    );
  }

  const segments = path
    .slice(BANNERS_ENDPOINT.length)
    .replace(/^\//, "")
    .split("/")
    .filter(Boolean);
  if (segments.length === 0) {
    if (request.method === "GET")
      return json({
        banners: await repository.listBanners((id) => mediaEndpoint(id)),
        request_id: requestId,
      });
    if (request.method === "POST") {
      const body = await parseJson(request);
      if (!isCreateBannerRequest(body))
        return errorResponse("VALIDATION_ERROR", "El banner no es valido.", requestId, 400);
      try {
        return json(
          {
            banner: await repository.createBanner(body as CreateBannerRequest, actor),
            request_id: requestId,
          },
          { status: 201 },
        );
      } catch (error) {
        return errorResponse(
          error instanceof BannerValidationError ? "VALIDATION_ERROR" : "SERVICE_UNAVAILABLE",
          error instanceof Error ? error.message : "No se pudo guardar el banner.",
          requestId,
          error instanceof BannerValidationError ? 400 : 503,
        );
      }
    }
    return errorResponse(
      "METHOD_NOT_ALLOWED",
      "Metodo no permitido para esta ruta.",
      requestId,
      405,
    );
  }
  const bannerId = decodeSegment(segments[0] ?? "");
  if (!bannerId)
    return errorResponse("VALIDATION_ERROR", "El identificador no es valido.", requestId, 400);
  if (segments[1] === "media") {
    const mediaId = segments[2] ? decodeSegment(segments[2]) : undefined;
    if (!mediaId) {
      if (request.method === "GET")
        return json({
          media: await repository.listBanner(bannerId, (id) => mediaEndpoint(id)),
          request_id: requestId,
        });
      if (request.method === "POST") {
        if (!env.MEDIA_BUCKET)
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "El almacenamiento R2 no esta configurado.",
            requestId,
            503,
          );
        return upload(
          request,
          env.MEDIA_BUCKET,
          repository,
          "banner",
          bannerId,
          actor,
          clock,
          requestId,
        );
      }
      return errorResponse(
        "METHOD_NOT_ALLOWED",
        "Metodo no permitido para esta ruta.",
        requestId,
        405,
      );
    }
    if (request.method === "PATCH") {
      const body = await parseJson(request);
      if (!isPatchMediaRequest(body))
        return errorResponse(
          "VALIDATION_ERROR",
          "La actualizacion de imagen no es valida.",
          requestId,
          400,
        );
      try {
        await repository.patchBanner(bannerId, mediaId, body);
        return json({
          media: await repository.listBanner(bannerId, (id) => mediaEndpoint(id)),
          request_id: requestId,
        });
      } catch (error) {
        return errorResponse(
          error instanceof RecordNotFoundError ? "NOT_FOUND" : "SERVICE_UNAVAILABLE",
          error instanceof RecordNotFoundError
            ? "La imagen no existe."
            : "No se pudo actualizar la imagen.",
          requestId,
          error instanceof RecordNotFoundError ? 404 : 503,
        );
      }
    }
    if (request.method === "DELETE") {
      try {
        await repository.softDelete("banner_media", "banner_id", bannerId, mediaId);
        return new Response(null, { status: 204 });
      } catch (error) {
        return errorResponse(
          error instanceof RecordNotFoundError ? "NOT_FOUND" : "SERVICE_UNAVAILABLE",
          error instanceof RecordNotFoundError
            ? "La imagen no existe."
            : "No se pudo eliminar la imagen.",
          requestId,
          error instanceof RecordNotFoundError ? 404 : 503,
        );
      }
    }
    return errorResponse(
      "METHOD_NOT_ALLOWED",
      "Metodo no permitido para esta ruta.",
      requestId,
      405,
    );
  }
  if (segments.length > 1)
    return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
  if (request.method === "GET") {
    const banner = await repository.getBanner(bannerId, (id) => mediaEndpoint(id));
    return banner
      ? json({ banner, request_id: requestId })
      : errorResponse("NOT_FOUND", "El banner no existe.", requestId, 404);
  }
  const expectedRevision = parseIfMatch(request.headers.get("If-Match"));
  if (expectedRevision === undefined)
    return errorResponse("PRECONDITION_REQUIRED", "Falta If-Match.", requestId, 428);
  try {
    if (request.method === "PATCH") {
      const body = await parseJson(request);
      if (!isPatchBannerRequest(body))
        return errorResponse("VALIDATION_ERROR", "El banner no es valido.", requestId, 400);
      return json({
        banner: await repository.updateBanner(
          bannerId,
          body as PatchBannerRequest,
          expectedRevision,
          actor,
        ),
        request_id: requestId,
      });
    }
    if (request.method === "DELETE") {
      await repository.softDeleteBanner(bannerId, expectedRevision, actor);
      return new Response(null, { status: 204 });
    }
  } catch (error) {
    if (error instanceof RecordNotFoundError)
      return errorResponse("NOT_FOUND", "El banner no existe.", requestId, 404);
    if (error instanceof RevisionConflictError)
      return errorResponse(
        "REVISION_CONFLICT",
        "El banner cambio antes de guardar.",
        requestId,
        409,
      );
    if (error instanceof BannerValidationError)
      return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
    return errorResponse("SERVICE_UNAVAILABLE", "No se pudo actualizar el banner.", requestId, 503);
  }
  return errorResponse("METHOD_NOT_ALLOWED", "Metodo no permitido para esta ruta.", requestId, 405);
}
