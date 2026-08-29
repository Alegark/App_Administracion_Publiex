// @vitest-environment happy-dom

import { strFromU8, unzipSync } from "fflate";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { ProductsReportResponse, SalesReportResponse } from "@publiex/api-contract";

import { buildReportXlsx, downloadReportXlsx } from "./reports-xlsx";

const money = (minor: number, currency?: "USD" | "VES") =>
  currency === "VES" ? `${(minor / 100).toFixed(2)} BsF` : `$${(minor / 100).toFixed(2)}`;

const period = { from: "2026-08-01", to: "2026-08-31", label: "Agosto 2026" };

describe("buildReportXlsx", () => {
  it("crea un paquete XLSX con workbook, estilos y una hoja con los datos del informe", () => {
    const report: SalesReportResponse = {
      report: "sales",
      period,
      filters: { category_id: null },
      kpis: {
        total_sold_minor: 9500,
        total_collected_minor: 6000,
        total_pending_minor: 3500,
        order_count: 3,
      },
      series: [],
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

    const files = unzipSync(buildReportXlsx(report, money));
    expect(Object.keys(files)).toEqual(
      expect.arrayContaining([
        "[Content_Types].xml",
        "_rels/.rels",
        "xl/workbook.xml",
        "xl/_rels/workbook.xml.rels",
        "xl/worksheets/sheet1.xml",
        "xl/styles.xml",
      ]),
    );

    const workbookBytes = files["xl/workbook.xml"];
    const sheetBytes = files["xl/worksheets/sheet1.xml"];
    expect(workbookBytes).toBeDefined();
    expect(sheetBytes).toBeDefined();
    if (!workbookBytes || !sheetBytes)
      throw new Error("El paquete XLSX no contiene sus XML principales");
    const workbook = strFromU8(workbookBytes);
    const sheet = strFromU8(sheetBytes);
    expect(workbook).toContain('name="Informe"');
    expect(sheet).toContain("Ventas");
    expect(sheet).toContain("$95.00");
    expect(sheet).not.toContain("private-request-id");
  });

  it("descarga el libro con nombre y MIME de Excel y libera el objeto temporal", () => {
    const report: SalesReportResponse = {
      report: "sales",
      period,
      filters: { category_id: null },
      kpis: {
        total_sold_minor: 0,
        total_collected_minor: 0,
        total_pending_minor: 0,
        order_count: 0,
      },
      series: [],
      rows: [],
      comparisons: [],
      request_id: "private-request-id",
    };
    const anchor = document.createElement("a");
    const click = vi.spyOn(anchor, "click").mockImplementation(() => undefined);
    const createElement = vi.spyOn(document, "createElement").mockReturnValue(anchor);
    const createObjectURL = vi.fn((value: Blob) => {
      void value;
      return "blob:report";
    });
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });
    vi.useFakeTimers();

    downloadReportXlsx(report, money);

    expect(createElement).toHaveBeenCalledWith("a");
    expect(anchor.download).toBe("informe-sales-2026-08-01-2026-08-31.xlsx");
    expect(createObjectURL).toHaveBeenCalledOnce();
    const blob = createObjectURL.mock.calls[0]?.[0];
    expect(blob).toBeInstanceOf(Blob);
    if (!(blob instanceof Blob)) throw new Error("La descarga no creó un Blob");
    expect(blob.type).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    expect(click).toHaveBeenCalledOnce();

    vi.runAllTimers();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:report");
    vi.useRealTimers();
  });

  it("escapa XML y neutraliza prefijos que Excel podría interpretar como fórmula", () => {
    const report: ProductsReportResponse = {
      report: "products",
      period,
      filters: { category_id: "cat-1" },
      kpis: { product_count: 1, unit_count: 1, revenue_minor: 1000 },
      rows: [
        {
          product_id: "p1",
          product_name: '=2+2 & "oferta"',
          category_name: "Carteleras",
          unit_count: 1,
          revenue_minor: 1000,
          quantity_discount_uses: 0,
        },
      ],
      request_id: "r2",
    };

    const files = unzipSync(buildReportXlsx(report, money));
    const sheetBytes = files["xl/worksheets/sheet1.xml"];
    expect(sheetBytes).toBeDefined();
    if (!sheetBytes) throw new Error("El paquete XLSX no contiene la hoja");
    const sheet = strFromU8(sheetBytes);
    expect(sheet).toContain("&apos;=2+2 &amp; &quot;oferta&quot;");
    expect(sheet).not.toContain("<f>");
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
