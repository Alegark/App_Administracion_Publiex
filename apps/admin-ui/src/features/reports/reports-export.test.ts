import { describe, expect, it } from "vitest";

import type {
  CustomersReportResponse,
  PaymentsReportResponse,
  ProductsReportResponse,
  SalesReportResponse,
} from "@publiex/api-contract";

import { buildReportCsv } from "./reports-export";

const money = (minor: number, currency?: "USD" | "VES") =>
  currency === "VES" ? `${(minor / 100).toFixed(2)} BsF` : `$${(minor / 100).toFixed(2)}`;

const period = { from: "2026-08-01", to: "2026-08-31", label: "Agosto 2026" };

describe("buildReportCsv", () => {
  it("serializa ventas con BOM, metadatos, comparaciones y montos en minor units formateados", () => {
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
      comparisons: [
        {
          key: "2026-07",
          label: "Julio 2026",
          total_sold_minor: 7000,
          difference_minor: 2500,
          difference_percent_basis_points: 3571,
        },
      ],
      request_id: "private-request-id",
    };

    const csv = buildReportCsv(report, money);

    expect(csv.startsWith("\uFEFFInforme;Ventas")).toBe(true);
    expect(csv).toContain("Total vendido;$95.00");
    expect(csv).toContain("2026-08-01;$95.00;$60.00;$35.00;3");
    expect(csv).toContain("Julio 2026;$70.00;$25.00;3571");
    expect(csv).not.toContain("private-request-id");
  });

  it("escapa delimitadores y comillas en filas de productos", () => {
    const report: ProductsReportResponse = {
      report: "products",
      period,
      filters: { category_id: "cat-1" },
      kpis: { product_count: 1, unit_count: 2, revenue_minor: 1000 },
      rows: [
        {
          product_id: "p1",
          product_name: 'Cartel; "oferta"',
          category_name: "Carteleras",
          unit_count: 2,
          revenue_minor: 1000,
          quantity_discount_uses: 0,
        },
      ],
      request_id: "r2",
    };

    expect(buildReportCsv(report, money)).toContain('"Cartel; ""oferta""";Carteleras;2;$10.00;0');
    expect(buildReportCsv(report, money)).toContain("Filtro de categoría;cat-1");
  });

  it("incluye estados de clientes y moneda real de cada pago", () => {
    const customers: CustomersReportResponse = {
      report: "customers",
      period,
      filters: { category_id: null },
      kpis: {
        customer_count: 1,
        new_customer_count: 1,
        inactive_customer_count: 0,
        balance_minor: 2500,
      },
      rows: [
        {
          customer_id: "c1",
          customer_name: "Ana; Torres",
          spent_minor: 5000,
          order_count: 2,
          unit_count: 3,
          balance_minor: 2500,
          last_order_date: null,
          is_new: true,
          is_inactive: false,
        },
      ],
      request_id: "r3",
    };
    const payments: PaymentsReportResponse = {
      report: "payments",
      period,
      filters: { category_id: null },
      kpis: { payment_count: 2, usd_minor: 1000, ves_minor: 250000 },
      rows: [
        {
          method_code: "cash",
          method_label: "Efectivo",
          currency: "USD",
          amount_minor: 1000,
          payment_count: 1,
        },
        {
          method_code: "transfer",
          method_label: "Transferencia",
          currency: "VES",
          amount_minor: 250000,
          payment_count: 1,
        },
      ],
      request_id: "r4",
    };

    const customersCsv = buildReportCsv(customers, money);
    const paymentsCsv = buildReportCsv(payments, money);

    expect(customersCsv).toContain('"Ana; Torres";$50.00;2;3;$25.00;Sin compras;Nuevo');
    expect(paymentsCsv).toContain("Efectivo;USD;$10.00;1");
    expect(paymentsCsv).toContain("Transferencia;BsF;2500.00 BsF;1");
  });
});
