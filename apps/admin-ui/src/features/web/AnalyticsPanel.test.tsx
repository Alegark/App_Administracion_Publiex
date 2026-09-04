import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { WebsiteAnalyticsResponse } from "@publiex/api-contract";
import { AnalyticsPanel } from "./AnalyticsPanel";

function createAnalytics(days: number, active = true): WebsiteAnalyticsResponse {
  const daily = Array.from({ length: days }, (_, index) => {
    const day = String(index + 1).padStart(2, "0");
    return {
      date: `2026-08-${day}`,
      add_to_cart: active && index % 3 === 0 ? 2 : 0,
      whatsapp_checkout: active && index % 5 === 0 ? 1 : 0,
      amount_usd_minor: active && index % 5 === 0 ? 123 : 0,
    };
  });

  return {
    range: { from: daily[0]?.date ?? "", to: daily.at(-1)?.date ?? "", days },
    traffic: { visitors: null, pageviews: null, status: "not_configured" },
    commerce: {
      add_to_cart_events: active ? 4 : 0,
      units_added: active ? 6 : 0,
      whatsapp_intents: active ? 2 : 0,
      potential_value_usd_minor: active ? 246 : 0,
      daily,
      top_products: [],
      sources: [],
    },
    warnings: ["Cloudflare Web Analytics no configurado."],
    request_id: "analytics-panel-test",
  };
}

describe("AnalyticsPanel", () => {
  it("mantiene todos los días en una sola fila y expone los periodos visibles", () => {
    const html = renderToStaticMarkup(<AnalyticsPanel analytics={createAnalytics(30)} />);

    expect(html.match(/web-analytics__bar-column/g)).toHaveLength(30);
    expect(html).toContain('data-chart-days="30"');
    expect(html).toContain("Actividad diaria");
    expect(html).toContain("Hoy");
    expect(html).toContain("3 días");
    expect(html).toContain("7 días");
    expect(html).toContain("30 días");
    expect(html).toContain("Mes actual");
    expect(html).toContain("Personalizado");
    expect(html).toContain("Actividad comercial por día");
  });

  it("conserva el periodo de siete días como selección y no inventa tráfico", () => {
    const html = renderToStaticMarkup(<AnalyticsPanel analytics={createAnalytics(7, false)} />);

    expect(html).toMatch(/aria-pressed="true"[^>]*>7 días<\/button>/);
    expect(html.match(/No disponible/g)).toHaveLength(2);
    expect(html).toContain("Todavía no hay eventos comerciales en este periodo.");
    expect(html).toContain("Eventos comerciales confirmados por día");
  });
});
