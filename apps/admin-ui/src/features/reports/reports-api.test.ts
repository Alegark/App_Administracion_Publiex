import { afterEach, describe, expect, it, vi } from "vitest";

import type { ReportQuery, SalesReportResponse } from "@publiex/api-contract";

import { getReport } from "./reports-api";

const response: SalesReportResponse = {
  report: "sales",
  period: { from: "2026-08-01", to: "2026-08-31", label: "Agosto 2026" },
  filters: { category_id: null },
  kpis: {
    total_sold_minor: 9500,
    total_collected_minor: 6000,
    total_pending_minor: 3500,
    order_count: 3,
  },
  series: [{ key: "2026-08-01", label: "1 ago", value_minor: 9500, order_count: 3 }],
  rows: [
    {
      key: "2026-08-01",
      label: "1 ago",
      sold_minor: 9500,
      collected_minor: 6000,
      pending_minor: 3500,
      order_count: 3,
    },
  ],
  comparisons: [],
  request_id: "request-1",
};

afterEach(() => vi.restoreAllMocks());

describe("reports api client", () => {
  it("construye la consulta estricta y valida la respuesta", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify(response), { status: 200 }));
    const query: ReportQuery = {
      report: "sales",
      from: "2026-08-01",
      to: "2026-08-31",
      category_id: "cat-1",
      compare: ["2026-01", "2026-02"],
    };

    await expect(getReport(query)).resolves.toEqual(response);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toContain(
      "/api/v1/reports?report=sales&from=2026-08-01&to=2026-08-31&category_id=cat-1&compare=2026-01%2C2026-02",
    );
    expect(init).toMatchObject({ headers: { accept: "application/json" } });
  });

  it("rechaza errores HTTP o cuerpos que no cumplen el contrato", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ error: "bad" }), { status: 500 }),
    );
    await expect(
      getReport({ report: "sales", from: "2026-08-01", to: "2026-08-31" }),
    ).rejects.toThrow(/informe/i);
  });
});
