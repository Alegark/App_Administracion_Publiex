import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { CustomerInsights, OrderSummary } from "@publiex/api-contract";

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

function readyData(
  orders: readonly OrderSummary[],
  insights: CustomerInsights = {
    units_purchased: 3,
    frequent_products: [{ product_name: "Hablador", units_purchased: 2, order_count: 1 }],
    important_note: null,
  },
): CustomerCommercialData {
  return {
    insights: { status: "ready", data: insights },
    orders: { status: "ready", data: orders },
    quotes: { status: "ready", data: [] },
    payments: {
      status: "ready",
      data: { payments: [], total: 0, limit: 100, offset: 0, request_id: "test" },
    },
    retryOrders: () => undefined,
    retryInsights: () => undefined,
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

  it("renders customer insight metrics, frequent products and important note", () => {
    const importantNote = {
      id: "note-1",
      customer_id: "customer-1",
      text: "Pedir confirmación antes de producir.",
      is_important: true,
      revision: 1,
      created_by: "owner",
      created_at: "2026-08-20T00:00:00.000Z",
      updated_at: "2026-08-20T00:00:00.000Z",
    };
    const html = renderToStaticMarkup(
      <CustomerCommercialPanel
        tab="resumen"
        data={readyData([order()], {
          units_purchased: 7,
          frequent_products: [
            { product_name: "Porta tarjetas", units_purchased: 4, order_count: 2 },
          ],
          important_note: importantNote,
        })}
        onNavigate={() => undefined}
      />,
    );

    expect(html).toContain("Unidades compradas");
    expect(html).toContain("Porta tarjetas");
    expect(html).toContain("4 unidades");
    expect(html).toContain("Nota importante");
    expect(html).toContain("Pedir confirmación antes de producir.");
  });

  it("keeps a retry action when insight loading fails", () => {
    const html = renderToStaticMarkup(
      <CustomerCommercialPanel
        tab="resumen"
        data={{
          ...readyData([order()]),
          insights: {
            status: "error",
            data: {
              units_purchased: 0,
              frequent_products: [],
              important_note: null,
            },
          },
        }}
        onNavigate={() => undefined}
      />,
    );

    expect(html).toContain("No se pudieron cargar los datos destacados.");
    expect(html).toContain("Reintentar");
  });
});
