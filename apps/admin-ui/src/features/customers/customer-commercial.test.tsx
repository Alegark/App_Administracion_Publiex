import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { OrderSummary } from "@publiex/api-contract";

import { CustomerCommercialPanel } from "./customer-commercial";
import { summarizeCustomerOrders, type CustomerCommercialData } from "./customer-commercial-state";

const order = (overrides: Partial<OrderSummary> = {}): OrderSummary => ({
  id: "order-1",
  document_number: "00001",
  source_quote_id: null,
  status: "pending",
  cut_requested: false,
  currency: "USD",
  business_date: "2026-08-20",
  items_subtotal_minor: 1000,
  general_discount_minor: 0,
  tax_minor: 0,
  total_minor: 1000,
  paid_minor: 250,
  balance_minor: 750,
  revision: 1,
  created_by: "owner",
  updated_by: "owner",
  created_at: "2026-08-20T00:00:00.000Z",
  updated_at: "2026-08-20T00:00:00.000Z",
  item_count: 1,
  ...overrides,
});

function readyData(orders: readonly OrderSummary[]): CustomerCommercialData {
  return {
    orders: { status: "ready", data: orders },
    quotes: { status: "ready", data: [] },
    payments: {
      status: "ready",
      data: { payments: [], total: 0, limit: 100, offset: 0, request_id: "test" },
    },
    retryOrders: () => undefined,
    retryQuotes: () => undefined,
    retryPayments: () => undefined,
  };
}

describe("customer commercial helpers", () => {
  it("summarizes money, balance, count and latest purchase date", () => {
    expect(
      summarizeCustomerOrders([
        order(),
        order({
          id: "order-2",
          document_number: "00002",
          business_date: "2026-08-22",
          total_minor: 2250,
          paid_minor: 2250,
          balance_minor: 0,
        }),
      ]),
    ).toEqual({
      orderCount: 2,
      purchasedMinor: 3250,
      balanceMinor: 750,
      latestBusinessDate: "2026-08-22",
    });
  });

  it("renders identified columns for the customer order tab", () => {
    const html = renderToStaticMarkup(
      <CustomerCommercialPanel
        tab="pedidos"
        data={readyData([order()])}
        onNavigate={() => undefined}
      />,
    );

    expect(html).toContain("Pedidos");
    expect(html).toContain("Total y productos");
    expect(html).toContain("Acciones");
    expect(html).toContain("1 producto");
  });
});
