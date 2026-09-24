import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type {
  CustomersReportResponse,
  PaymentsReportResponse,
  ProductsReportResponse,
  SalesReportResponse,
} from "@publiex/api-contract";

import { CurrencyProvider } from "../../app/currency";
import { ReportsView } from "./ReportsPage";

const sales: SalesReportResponse = {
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
  request_id: "r1",
};

const products: ProductsReportResponse = {
  report: "products",
  period: sales.period,
  filters: { category_id: null },
  kpis: { product_count: 1, unit_count: 4, revenue_minor: 6000 },
  rows: [
    {
      product_id: "p1",
      product_name: "Hablador",
      category_name: "Habladores",
      unit_count: 4,
      revenue_minor: 6000,
      quantity_discount_uses: 1,
    },
  ],
  request_id: "r2",
};

const customers: CustomersReportResponse = {
  report: "customers",
  period: sales.period,
  filters: { category_id: null },
  kpis: {
    customer_count: 1,
    new_customer_count: 1,
    inactive_customer_count: 0,
    balance_minor: 1000,
  },
  rows: [
    {
      customer_id: "c1",
      customer_name: "Cliente Uno",
      spent_minor: 5000,
      order_count: 2,
      unit_count: 4,
      balance_minor: 1000,
      last_order_date: "2026-08-20",
      is_new: true,
      is_inactive: false,
    },
  ],
  request_id: "r3",
};

const payments: PaymentsReportResponse = {
  report: "payments",
  period: sales.period,
  filters: { category_id: null, payment_method_codes: ["CASH_USD"] },
  kpis: { payment_count: 2, usd_minor: 5000, ves_minor: 120000 },
  rows: [
    {
      method_code: "CASH_USD",
      method_label: "Efectivo USD",
      currency: "USD",
      amount_minor: 5000,
      payment_count: 2,
    },
  ],
  request_id: "r4",
};

describe("ReportsView", () => {
  it("muestra filtros, KPI, grafico y tabla de ventas", () => {
    const html = renderToStaticMarkup(
      <CurrencyProvider>
        <ReportsView report={sales} kind="sales" onKindChange={() => undefined} />
      </CurrencyProvider>,
    );

    expect(html).toContain("Ventas");
    expect(html).toContain("Agosto 2026");
    expect(html).toContain("Total vendido");
    expect(html).toContain("$95.00");
    expect(html).toContain("1 ago");
    expect(html).toContain("Exportar PDF");
    expect(html).toContain("Exportar Excel");
  });

  it("usa tablas compactas para productos, clientes y pagos", () => {
    const html = renderToStaticMarkup(
      <CurrencyProvider>
        <>
          <ReportsView report={products} kind="products" onKindChange={() => undefined} />
          <ReportsView report={customers} kind="customers" onKindChange={() => undefined} />
          <ReportsView report={payments} kind="payments" onKindChange={() => undefined} />
        </>
      </CurrencyProvider>,
    );

    expect(html).toContain("Hablador");
    expect(html).toContain("Cliente Uno");
    expect(html).toContain("Efectivo USD");
    expect(html).toContain("4");
  });
});
