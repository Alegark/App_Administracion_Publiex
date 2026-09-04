import { afterEach, describe, expect, it, vi } from "vitest";

import {
  WEBSITE_BANNERS_ENDPOINT,
  WEBSITE_ANALYTICS_ENDPOINT,
  WEBSITE_ENDPOINT,
  WEBSITE_PUBLICATION_ENDPOINT,
  WEBSITE_RATE_ENDPOINT,
} from "@publiex/api-contract";
import {
  getWebsiteOverview,
  getWebsiteAnalytics,
  getWebsiteBanners,
  getWebsitePublication,
  getWebsiteRate,
  deleteWebsiteBannerMedia,
  putWebsitePublication,
  putWebsiteRate,
  replaceWebsiteBannerMedia,
  uploadWebsiteBannerMedia,
  websiteBannerMediaContentUrl,
  WebsiteApiError,
} from "./web-api";

const rate = {
  id: "rate-1",
  ves_minor_per_usd: 10050,
  source: "manual",
  effective_at: "2026-08-27T12:00:00.000Z",
  revision: 1,
  created_at: "2026-08-27T12:00:00.000Z",
} as const;

const publication = {
  status: "offline" as const,
  automatic_publish: false,
  products_total: 2,
  products_visible: 1,
  images_total: 3,
  pending_changes: 0,
  error_count: 0,
  last_published_at: null,
  last_error: null,
  revision: 1,
  updated_at: "2026-08-27T12:00:00.000Z",
} as const;

const overview = { rate, publication, request_id: "overview-1" } as const;
const rateResponse = { current: rate, history: [rate], request_id: "rate-1" } as const;
const publicationResponse = { publication, request_id: "publication-1" } as const;
const bannersResponse = { banners: [], request_id: "banners-1" } as const;
const analyticsResponse = {
  range: { from: "2026-08-29", to: "2026-09-04", days: 7 },
  traffic: { visitors: null, pageviews: null, daily: [], status: "not_configured" as const },
  commerce: {
    add_to_cart_events: 0,
    units_added: 0,
    whatsapp_intents: 0,
    potential_value_usd_minor: 0,
    daily: [],
    top_products: [],
    sources: [],
  },
  warnings: ["Cloudflare Web Analytics no configurado."],
  request_id: "analytics-1",
} as const;

afterEach(() => vi.restoreAllMocks());

describe("website api client", () => {
  it("carga resumen, tasa y publicación con sus contratos", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify(overview), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(rateResponse), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(publicationResponse), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(bannersResponse), { status: 200 }));

    await expect(getWebsiteOverview()).resolves.toEqual(overview);
    await expect(getWebsiteRate()).resolves.toEqual(rateResponse);
    await expect(getWebsitePublication()).resolves.toEqual(publicationResponse);
    await expect(getWebsiteBanners()).resolves.toEqual(bannersResponse);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(WEBSITE_ENDPOINT);
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe(WEBSITE_RATE_ENDPOINT);
    expect(String(fetchMock.mock.calls[2]?.[0])).toBe(WEBSITE_PUBLICATION_ENDPOINT);
    expect(String(fetchMock.mock.calls[3]?.[0])).toBe(WEBSITE_BANNERS_ENDPOINT);
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      headers: { accept: "application/json" },
    });
  });

  it("carga analíticas con periodo explícito y contrato estricto", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify(analyticsResponse), { status: 200 }));

    await expect(getWebsiteAnalytics(31)).resolves.toEqual(analyticsResponse);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(`${WEBSITE_ANALYTICS_ENDPOINT}?days=31`);
  });

  it("guarda la tasa y el control de publicación con cuerpos estrictos", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify(rateResponse), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(publicationResponse), { status: 200 }));

    await expect(
      putWebsiteRate({ ves_minor_per_usd: 10050, source: "manual", expected_revision: 1 }),
    ).resolves.toEqual(rateResponse);
    await expect(putWebsitePublication({ automatic_publish: true, revision: 1 })).resolves.toEqual(
      publicationResponse,
    );
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "PUT",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({ ves_minor_per_usd: 10050, source: "manual", expected_revision: 1 }),
    });
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({
      method: "PUT",
      body: JSON.stringify({ automatic_publish: true, revision: 1 }),
    });
  });

  it("expone conflictos y rechaza entradas inválidas antes de hacer fetch", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        new Response(JSON.stringify({ error: { code: "REVISION_CONFLICT" } }), { status: 409 }),
      );

    await expect(
      putWebsiteRate({ ves_minor_per_usd: 10050, source: "manual", expected_revision: 1 }),
    ).rejects.toMatchObject({ status: 409, code: "REVISION_CONFLICT" });
    await expect(
      putWebsiteRate({ ves_minor_per_usd: 0, source: "manual", expected_revision: null }),
    ).rejects.toBeInstanceOf(WebsiteApiError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rechaza respuestas con forma incorrecta", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ ...rateResponse, history: [{ ...rate, extra: true }] }), {
        status: 200,
      }),
    );

    await expect(getWebsiteRate()).rejects.toThrow(/cargar/i);
  });

  it("sube la imagen del banner como multipart sin forzar content-type JSON", async () => {
    const banner = {
      id: "banner-1",
      title: "Hero",
      subtitle: null,
      product_id: null,
      product_name: null,
      media_id: "media-1",
      link_url: "/productos",
      position: 0,
      is_active: true,
      revision: 2,
      created_at: "2026-08-27T12:00:00.000Z",
      updated_at: "2026-08-27T12:01:00.000Z",
    } as const;
    const responseBody = { banner, request_id: "upload-1" } as const;
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify(responseBody), { status: 200 }));
    const file = new File([new Uint8Array([1, 2, 3])], "hero.png", { type: "image/png" });

    await expect(uploadWebsiteBannerMedia("banner-1", file)).resolves.toEqual(responseBody);
    const [input, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(input)).toBe(`${WEBSITE_BANNERS_ENDPOINT}/banner-1/media`);
    expect(init).toMatchObject({
      method: "POST",
      headers: { accept: "application/json" },
    });
    expect((init?.headers as Record<string, string>)?.["content-type"]).toBeUndefined();
    expect(init?.body).toBeInstanceOf(FormData);
    expect((init?.body as FormData).get("file")).toMatchObject({
      name: "hero.png",
      type: "image/png",
    });
    expect(websiteBannerMediaContentUrl("banner / 1", "media / 1")).toBe(
      "/api/v1/web/banners/banner%20%2F%201/media/media%20%2F%201/content",
    );
  });

  it("reemplaza y retira la imagen del banner con revisión e idempotencia", async () => {
    const banner = {
      id: "banner-1",
      title: "Hero",
      subtitle: null,
      product_id: null,
      product_name: null,
      media_id: null,
      link_url: "/productos",
      position: 0,
      is_active: true,
      revision: 3,
      created_at: "2026-08-27T12:00:00.000Z",
      updated_at: "2026-08-27T12:01:00.000Z",
    } as const;
    const responseBody = { banner, request_id: "media-1" } as const;
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify(responseBody), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(responseBody), { status: 200 }));
    const file = new File([new Uint8Array([1, 2, 3])], "hero.webp", { type: "image/webp" });

    await expect(replaceWebsiteBannerMedia("banner-1", file, 2)).resolves.toEqual(responseBody);
    await expect(deleteWebsiteBannerMedia("banner-1", "media-1", 3)).resolves.toEqual(responseBody);

    const [, replaceInit] = fetchMock.mock.calls[0] ?? [];
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(`${WEBSITE_BANNERS_ENDPOINT}/banner-1/media`);
    expect(replaceInit).toMatchObject({ method: "PUT" });
    expect((replaceInit?.headers as Record<string, string>)?.["If-Match"]).toBe('"2"');
    expect(replaceInit?.body).toBeInstanceOf(FormData);
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe(
      `${WEBSITE_BANNERS_ENDPOINT}/banner-1/media/media-1`,
    );
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({
      method: "DELETE",
      headers: { "If-Match": '"3"' },
    });
  });
});
