import { describe, expect, it } from "vitest";

import {
  isCreateWebsiteBannerRequest,
  isPatchWebsiteBannerRequest,
  isReorderWebsiteBannersRequest,
  isWebsiteBannerListResponse,
} from "./banner-validators";

describe("website banner validators", () => {
  it("acepta metadata opcional y enlaces internos o HTTPS", () => {
    expect(
      isCreateWebsiteBannerRequest({
        title: "Oferta",
        subtitle: null,
        product_id: null,
        media_id: null,
        link_url: "/productos/oferta",
        position: 0,
        is_active: true,
      }),
    ).toBe(true);
    expect(
      isCreateWebsiteBannerRequest({ title: "Oferta", link_url: "https://publiex.test" }),
    ).toBe(true);
  });

  it("rechaza esquemas inseguros, extras y órdenes duplicados", () => {
    expect(isCreateWebsiteBannerRequest({ title: "Oferta", link_url: "javascript:alert(1)" })).toBe(
      false,
    );
    expect(isCreateWebsiteBannerRequest({ title: "Oferta", unknown: true })).toBe(false);
    expect(isPatchWebsiteBannerRequest({})).toBe(false);
    expect(isReorderWebsiteBannersRequest({ banner_ids: ["a", "a"] })).toBe(false);
  });

  it("valida la forma de respuesta antes de consumirla en la UI", () => {
    const banner = {
      id: "banner-1",
      title: "Oferta",
      subtitle: null,
      product_id: null,
      product_name: null,
      media_id: null,
      link_url: null,
      position: 0,
      is_active: true,
      revision: 1,
      created_at: "2026-08-28T12:00:00.000Z",
      updated_at: "2026-08-28T12:00:00.000Z",
    };
    expect(isWebsiteBannerListResponse({ banners: [banner], request_id: "req-1" })).toBe(true);
    expect(
      isWebsiteBannerListResponse({ banners: [{ ...banner, position: -1 }], request_id: "req-1" }),
    ).toBe(false);
  });
});
