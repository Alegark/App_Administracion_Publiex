import { afterEach, describe, expect, it, vi } from "vitest";

import type { SalesReportResponse } from "@publiex/api-contract";

import { buildReportPdf, downloadReportPdf } from "./reports-pdf";

const money = (minor: number) => `$${(minor / 100).toFixed(2)}`;

const baseReport: SalesReportResponse = {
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
  request_id: "private-request-id",
};

describe("report PDF export", () => {
  it("genera un PDF A4 con el contenido del informe visible", () => {
    const result = buildReportPdf(baseReport, money);
    const text = new TextDecoder().decode(result.bytes);

    expect(result.filename).toBe("informe-sales-2026-08-01-2026-08-31.pdf");
    expect(result.pageCount).toBe(1);
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text).toContain("Informe de ventas");
    expect(text).toContain("Total vendido");
    expect(text).toContain("$95.00");
    expect(text).toContain("2026-08-01");
    expect(text).not.toContain("private-request-id");
    expect(text).toContain("startxref");
    expect(text).toContain("%%EOF");
  });

  it("pagina informes largos sin perder el último día", () => {
    const report: SalesReportResponse = {
      ...baseReport,
      rows: Array.from({ length: 100 }, (_, index) => ({
        ...baseReport.rows[0]!,
        key: `2026-08-${String((index % 31) + 1).padStart(2, "0")}-${index}`,
        label: `Día ${index + 1} con una descripción suficientemente larga para envolver la línea`,
      })),
    };

    const result = buildReportPdf(report, money);
    const text = new TextDecoder("windows-1252").decode(result.bytes);

    expect(result.pageCount).toBeGreaterThan(1);
    expect(text.match(/\/Type \/Page \/Parent/g)?.length).toBe(result.pageCount);
    expect(text).toContain("2026-08-07-99");
    expect(text).toContain("%%EOF");
  });

  it("no intenta descargar fuera del navegador", () => {
    expect(downloadReportPdf(baseReport, money)).toBeUndefined();
  });

  it("descarga un Blob temporal sin llamar al API", () => {
    const click = vi.fn();
    const createObjectURL = vi.fn((blob: Blob) => {
      void blob;
      return "blob:report-test";
    });
    const revokeObjectURL = vi.fn();
    const fetchMock = vi.fn();
    vi.stubGlobal("document", {
      createElement: vi.fn(() => ({ href: "", download: "", click })),
    });
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("window", { setTimeout: (callback: () => void) => callback() });

    const result = downloadReportPdf(baseReport, money);
    const blob = createObjectURL.mock.calls[0]?.[0];

    expect(result?.filename).toBe("informe-sales-2026-08-01-2026-08-31.pdf");
    expect(createObjectURL).toHaveBeenCalledOnce();
    expect(blob).toBeInstanceOf(Blob);
    expect(blob?.size).toBeGreaterThan(0);
    expect(blob?.type).toBe("application/pdf");
    expect(click).toHaveBeenCalledOnce();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:report-test");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});
