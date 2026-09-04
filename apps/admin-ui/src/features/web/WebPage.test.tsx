import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type {
  WebsiteAnalyticsResponse,
  WebsiteBannerListResponse,
  WebsiteOverviewResponse,
  WebsitePublication,
  WebsiteRateResponse,
} from "@publiex/api-contract";
import { WebPageView, type WebPageData } from "./WebPage";

const publication: WebsitePublication = {
  status: "offline",
  automatic_publish: false,
  products_total: 8,
  products_visible: 6,
  images_total: 12,
  pending_changes: 2,
  error_count: 1,
  last_published_at: null,
  last_error: "No hay proceso de publicación conectado.",
  revision: 1,
  updated_at: "2026-08-27T12:00:00.000Z",
};

const rate = {
  id: "rate-1",
  ves_minor_per_usd: 10050,
  source: "manual",
  effective_at: "2026-08-27T12:00:00.000Z",
  revision: 1,
  created_at: "2026-08-27T12:00:00.000Z",
};

const data: WebPageData = {
  overview: { rate, publication, request_id: "overview-1" } satisfies WebsiteOverviewResponse,
  rate: { current: rate, history: [rate], request_id: "rate-1" } satisfies WebsiteRateResponse,
  publication: { publication },
  banners: { banners: [], request_id: "banners-1" } satisfies WebsiteBannerListResponse,
  analytics: {
    range: { from: "2026-08-29", to: "2026-09-04", days: 7 },
    traffic: { visitors: null, pageviews: null, daily: [], status: "not_configured" },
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
  } satisfies WebsiteAnalyticsResponse,
};

const noop = () => undefined;

describe("WebPageView", () => {
  it("muestra el resumen conectado y métricas de publicación", () => {
    const html = renderToStaticMarkup(
      <WebPageView
        status="ready"
        data={data}
        onRetry={noop}
        onSaveRate={noop}
        onToggleAutomaticPublish={noop}
      />,
    );

    expect(html).toContain("Página web");
    expect(html).toContain("Catálogo público, tasa y publicación");
    expect(html).toContain("Productos");
    expect(html).toContain("8");
    expect(html).toContain("6 visibles");
    expect(html).toContain("Imágenes");
    expect(html).toContain("1 USD = 100,50 BsF");
    expect(html).toContain("Sin conexión");
    expect(html).toContain("Analíticas");
    expect(html).toContain("Banners");
  });

  it("mantiene loading y error accionables", () => {
    const loading = renderToStaticMarkup(
      <WebPageView
        status="loading"
        onRetry={noop}
        onSaveRate={noop}
        onToggleAutomaticPublish={noop}
      />,
    );
    const error = renderToStaticMarkup(
      <WebPageView
        status="error"
        error="Tu sesión no está autorizada."
        onRetry={noop}
        onSaveRate={noop}
        onToggleAutomaticPublish={noop}
      />,
    );

    expect(loading).toContain("Cargando configuración web");
    expect(error).toContain("Tu sesión no está autorizada.");
    expect(error).toContain("Reintentar");
  });
});
