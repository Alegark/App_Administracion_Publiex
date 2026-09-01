import { describe, expect, it } from "vitest";

import { DASHBOARD_ENDPOINT, isDashboardResponse, parseDashboardQuery } from "./index";

function dashboardFixture() {
  return {
    period: { key: "2026-08", label: "Agosto 2026", days: 31 },
    metrics: {
      sales_minor: 12300,
      receivable_minor: 4500,
      pending_orders: 2,
      ready_orders: 1,
    },
    daily_sales: Array.from({ length: 31 }, (_, index) => ({
      day: index + 1,
      sales_minor: index === 0 ? 12300 : 0,
      order_count: index === 0 ? 1 : 0,
    })),
    pending_orders: [
      {
        document_number: "00001",
        customer_name: "Cliente de prueba",
        item_count: 2,
        total_minor: 12300,
        paid_minor: 5000,
        balance_minor: 7300,
        cut_requested: true,
        status: "pending",
      },
    ],
    attention: [{ key: "stale-quotes", count: 3, action: "Revisar", target: "Cotizaciones" }],
    activity: [
      {
        kind: "payment_recorded",
        document_number: "00001",
        amount_minor: 5000,
        occurred_at: "2026-08-26T12:00:00.000Z",
      },
    ],
    opportunities: [{ key: "inactive-customers", count: 4, target: "Clientes" }],
    request_id: "request-1",
  };
}

describe("dashboard API contract", () => {
  it("expone un endpoint y acepta solo el mes opcional", () => {
    expect(DASHBOARD_ENDPOINT).toBe("/api/v1/dashboard");
    expect(parseDashboardQuery(new URLSearchParams())).toEqual({});
    expect(parseDashboardQuery(new URLSearchParams("month=2026-08"))).toEqual({
      month: "2026-08",
    });
    expect(parseDashboardQuery(new URLSearchParams("month=2026-13"))).toBeUndefined();
    expect(parseDashboardQuery(new URLSearchParams("month=2026-08&month=2026-08"))).toBeUndefined();
    expect(parseDashboardQuery(new URLSearchParams("unknown=value"))).toBeUndefined();
  });

  it("valida métricas, días y estados sin aceptar dinero negativo", () => {
    const fixture = dashboardFixture();
    expect(isDashboardResponse(fixture)).toBe(true);
    expect(
      isDashboardResponse({
        ...fixture,
        metrics: { ...fixture.metrics, sales_minor: -1 },
      }),
    ).toBe(false);
    expect(
      isDashboardResponse({
        ...fixture,
        daily_sales: fixture.daily_sales.slice(0, 30),
      }),
    ).toBe(false);
  });
});
