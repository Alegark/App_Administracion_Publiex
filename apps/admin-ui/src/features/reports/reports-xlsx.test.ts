// @vitest-environment happy-dom

import { strFromU8, unzipSync } from "fflate";
import { afterEach, describe, expect, it, vi } from "vitest";

import type {
  ProductsReportResponse,
  ReportResponse,
  SalesReportResponse,
} from "@publiex/api-contract";

import { buildReportCsv, buildReportRows } from "./reports-export";
import { buildReportXlsx, downloadReportXlsx } from "./reports-xlsx";

const money = (minor: number, currency?: "USD" | "VES") =>
  currency === "VES" ? `${(minor / 100).toFixed(2)} BsF` : `$${(minor / 100).toFixed(2)}`;

const period = { from: "2026-08-01", to: "2026-08-31", label: "Agosto 2026" };
const widePeriod = { from: "2026-01-01", to: "2026-03-31", label: "Enero - Marzo 2026" };

const wideReports: readonly ReportResponse[] = [
  {
    report: "sales",
    period: widePeriod,
    filters: { category_id: null },
    kpis: {
      total_sold_minor: 29500,
      total_collected_minor: 12500,
      total_pending_minor: 17000,
      order_count: 4,
    },
    series: [
      { key: "2026-08-01", label: "1 ago", value_minor: 15000, order_count: 2 },
      { key: "2026-08-14", label: "14 ago", value_minor: 12500, order_count: 1 },
      { key: "2026-08-30", label: "30 ago", value_minor: 2000, order_count: 1 },
    ],
    rows: [
      {
        key: "2026-08-01",
        label: "1 ago",
        sold_minor: 15000,
        collected_minor: 7500,
        pending_minor: 7500,
        order_count: 2,
      },
      {
        key: "2026-08-14",
        label: "14 ago",
        sold_minor: 12500,
        collected_minor: 5000,
        pending_minor: 7500,
        order_count: 1,
      },
      {
        key: "2026-08-30",
        label: "30 ago",
        sold_minor: 2000,
        collected_minor: 0,
        pending_minor: 2000,
        order_count: 1,
      },
    ],
    comparisons: [
      {
        key: "2026-07",
        label: "Julio 2026",
        total_sold_minor: 7000,
        difference_minor: 22500,
        difference_percent_basis_points: 32142,
      },
    ],
    request_id: "wide-sales-request",
  },
  {
    report: "products",
    period: widePeriod,
    filters: { category_id: null },
    kpis: { product_count: 4, unit_count: 10, revenue_minor: 29500 },
    rows: [
      {
        product_id: "product-2",
        product_name: "Cartel exterior",
        category_name: "Habladores",
        unit_count: 4,
        revenue_minor: 14500,
        quantity_discount_uses: 1,
      },
      {
        product_id: "product-1",
        product_name: "Hablador estándar",
        category_name: "Habladores",
        unit_count: 3,
        revenue_minor: 9000,
        quantity_discount_uses: 0,
      },
      {
        product_id: null,
        product_name: "Servicio de instalación",
        category_name: "Personalizado",
        unit_count: 2,
        revenue_minor: 4000,
        quantity_discount_uses: 0,
      },
      {
        product_id: "product-3",
        product_name: "Pendón",
        category_name: "Pendones",
        unit_count: 1,
        revenue_minor: 2000,
        quantity_discount_uses: 0,
      },
    ],
    request_id: "wide-products-request",
  },
  {
    report: "customers",
    period: widePeriod,
    filters: { category_id: null },
    kpis: {
      customer_count: 4,
      new_customer_count: 2,
      inactive_customer_count: 2,
      balance_minor: 17000,
    },
    rows: [
      {
        customer_id: "customer-1",
        customer_name: "Ana Torres",
        spent_minor: 15000,
        order_count: 2,
        unit_count: 5,
        balance_minor: 7500,
        last_order_date: "2026-08-01",
        is_new: false,
        is_inactive: false,
      },
      {
        customer_id: "customer-2",
        customer_name: "Brenda Ríos",
        spent_minor: 14500,
        order_count: 2,
        unit_count: 5,
        balance_minor: 9500,
        last_order_date: "2026-08-30",
        is_new: true,
        is_inactive: false,
      },
      {
        customer_id: "customer-3",
        customer_name: "Carlos sin compras",
        spent_minor: 0,
        order_count: 0,
        unit_count: 0,
        balance_minor: 0,
        last_order_date: null,
        is_new: true,
        is_inactive: true,
      },
      {
        customer_id: "customer-4",
        customer_name: "Empresa Delta",
        spent_minor: 0,
        order_count: 0,
        unit_count: 0,
        balance_minor: 0,
        last_order_date: null,
        is_new: false,
        is_inactive: true,
      },
    ],
    request_id: "wide-customers-request",
  },
  {
    report: "payments",
    period: widePeriod,
    filters: { category_id: null },
    kpis: { payment_count: 5, usd_minor: 12500, ves_minor: 150000 },
    rows: [
      {
        method_code: "TRANSFER",
        method_label: "Transferencia bancaria",
        currency: "VES",
        amount_minor: 150000,
        payment_count: 1,
      },
      {
        method_code: "CASH_USD",
        method_label: "Efectivo USD",
        currency: "USD",
        amount_minor: 9500,
        payment_count: 3,
      },
      {
        method_code: "USDT",
        method_label: "USDT",
        currency: "USD",
        amount_minor: 3000,
        payment_count: 1,
      },
    ],
    request_id: "wide-payments-request",
  },
];

describe("buildReportXlsx", () => {
  it("mantiene el mismo conjunto amplio de filas en CSV y XLSX para las cuatro categorías", () => {
    for (const report of wideReports) {
      const rows = buildReportRows(report, money);
      const csv = buildReportCsv(report, money);
      const csvRows = csv
        .replace(/^\uFEFF/, "")
        .trimEnd()
        .split("\r\n");
      expect(csvRows).toHaveLength(rows.length);
      expect(csv).not.toContain(report.request_id);

      const files = unzipSync(buildReportXlsx(report, money));
      const sheetBytes = files["xl/worksheets/sheet1.xml"];
      expect(sheetBytes).toBeDefined();
      if (!sheetBytes) throw new Error("El paquete XLSX no contiene la hoja");
      const sheet = strFromU8(sheetBytes);
      expect(sheet.match(/<row /g) ?? []).toHaveLength(rows.length);
      expect(sheet).not.toContain(report.request_id);

      const markers =
        report.report === "sales"
          ? ["2026-08-01", "$150.00", "Julio 2026"]
          : report.report === "products"
            ? ["Cartel exterior", "Servicio de instalación", "Pendón"]
            : report.report === "customers"
              ? ["Ana Torres", "Carlos sin compras", "Empresa Delta"]
              : ["Transferencia bancaria", "Efectivo USD", "USDT", "BsF"];
      for (const marker of markers) {
        expect(csv).toContain(marker);
        expect(sheet).toContain(marker);
      }
    }
  });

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
