import { describe, expect, it } from "vitest";

import { isReportResponse, parseReportQuery, type ReportResponse } from "./report-validators";

function salesResponse(): ReportResponse {
  return {
    report: "sales",
    period: {
      from: "2026-08-01",
      to: "2026-08-31",
      label: "Agosto 2026",
    },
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
    comparisons: [
      {
        key: "2026-07",
        label: "Julio 2026",
        total_sold_minor: 8000,
        difference_minor: 1500,
        difference_percent_basis_points: 1875,
      },
    ],
    request_id: "req-1",
  };
}

describe("report query contract", () => {
  it("acepta un periodo de fechas y comparaciones mensuales acotadas", () => {
    expect(
      parseReportQuery(
        new URLSearchParams({
          report: "sales",
          from: "2026-08-01",
          to: "2026-08-31",
          compare: "2026-01,2026-02",
        }),
      ),
    ).toEqual({
      report: "sales",
      from: "2026-08-01",
      to: "2026-08-31",
      compare: ["2026-01", "2026-02"],
    });
  });

  it("acepta filtros de métodos únicamente para el informe de pagos", () => {
    expect(
      parseReportQuery(
        new URLSearchParams({
          report: "payments",
          from: "2026-08-01",
          to: "2026-08-31",
          payment_method_codes: "CASH_USD,TRANSFER",
        }),
      ),
    ).toEqual({
      report: "payments",
      from: "2026-08-01",
      to: "2026-08-31",
      payment_method_codes: ["CASH_USD", "TRANSFER"],
    });
    expect(
      parseReportQuery(
        new URLSearchParams({
          report: "sales",
          from: "2026-08-01",
          to: "2026-08-31",
          payment_method_codes: "CASH_USD",
        }),
      ),
    ).toBeUndefined();
  });

  it("rechaza parametros desconocidos, rangos invalidos y mas de tres comparaciones", () => {
    expect(
      parseReportQuery(
        new URLSearchParams({ report: "sales", from: "2026-08-31", to: "2026-08-01" }),
      ),
    ).toBeUndefined();
    expect(
      parseReportQuery(
        new URLSearchParams({
          report: "sales",
          from: "2026-08-01",
          to: "2026-08-31",
          extra: "1",
        }),
      ),
    ).toBeUndefined();
    expect(
      parseReportQuery(
        new URLSearchParams({
          report: "sales",
          from: "2026-08-01",
          to: "2026-08-31",
          compare: "2026-01,2026-02,2026-03,2026-04",
        }),
      ),
    ).toBeUndefined();
  });
});

describe("report response contract", () => {
  it("valida importes enteros y la forma discriminada de ventas", () => {
    const response = salesResponse();
    expect(isReportResponse(response)).toBe(true);

    const invalid = {
      ...response,
      kpis: { ...response.kpis, total_sold_minor: 95.5 },
    };
    expect(isReportResponse(invalid)).toBe(false);
  });

  it("rechaza campos inesperados en las filas", () => {
    const response = salesResponse();
    const invalid = {
      ...response,
      rows: [{ ...response.rows[0], unexpected: true }],
    };
    expect(isReportResponse(invalid)).toBe(false);
  });
});
