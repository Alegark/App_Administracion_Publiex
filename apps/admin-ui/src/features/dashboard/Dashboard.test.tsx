// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DashboardResponse } from "@publiex/api-contract";

import { CurrencyProvider } from "../../app/currency";
import { DashboardView } from "./Dashboard";

const dashboard: DashboardResponse = {
  period: { key: "2026-08", label: "Agosto 2026", days: 31 },
  metrics: { sales_minor: 12300, receivable_minor: 4500, pending_orders: 1, ready_orders: 2 },
  daily_sales: Array.from({ length: 31 }, (_, index) => ({
    day: index + 1,
    sales_minor: index === 0 ? 12300 : 0,
    order_count: index === 0 ? 1 : 0,
  })),
  pending_orders: [
    {
      document_number: "00001",
      customer_name: "Cliente",
      item_count: 2,
      total_minor: 12300,
      paid_minor: 7800,
      balance_minor: 4500,
      cut_requested: true,
      status: "pending",
    },
  ],
  attention: [{ key: "stale-quotes", count: 3, action: "Revisar", target: "Cotizaciones" }],
  activity: [
    {
      kind: "payment_recorded",
      document_number: "00001",
      amount_minor: 7800,
      occurred_at: "2026-08-26T11:00:00.000Z",
    },
  ],
  opportunities: [{ key: "inactive-customers", count: 4, target: "Clientes" }],
  request_id: "request-1",
};

describe("DashboardView", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it("renderiza métricas monetarias, atención y pedidos desde el contrato", () => {
    const html = renderToStaticMarkup(
      <CurrencyProvider>
        <DashboardView dashboard={dashboard} onNavigate={() => undefined} />
      </CurrencyProvider>,
    );

    expect(html).toContain("Ventas del mes");
    expect(html).toContain("$123.00");
    expect(html).toContain("3 cotizaciones llevan +3 días abiertas");
    expect(html).toContain("#00001 · Cliente");
    expect(html).toContain("$45.00");
    expect(html).toContain("Pago de $78.00 registrado");
    expect(html).toContain("chart__axis");
    expect(html).toContain("$150.00");
    expect(html).toContain("$0.00");
  });

  it("marca el eje mensual cada siete días y conserva el último día del mes", () => {
    const html = renderToStaticMarkup(
      <CurrencyProvider>
        <DashboardView dashboard={dashboard} onNavigate={() => undefined} />
      </CurrencyProvider>,
    );

    expect(html).toContain(
      '<div class="chart__labels" aria-hidden="true"><span>1</span><span>7</span><span>14</span><span>21</span><span>28</span><span>31</span></div>',
    );

    const february = {
      ...dashboard,
      period: { key: "2026-02", label: "Febrero 2026", days: 28 },
      daily_sales: dashboard.daily_sales.slice(0, 28),
    };
    const februaryHtml = renderToStaticMarkup(
      <CurrencyProvider>
        <DashboardView dashboard={february} onNavigate={() => undefined} />
      </CurrencyProvider>,
    );

    expect(februaryHtml).toContain(
      '<div class="chart__labels" aria-hidden="true"><span>1</span><span>7</span><span>14</span><span>21</span><span>28</span></div>',
    );
  });

  it("muestra estados vacíos sin fabricar filas", () => {
    const empty = {
      ...dashboard,
      pending_orders: [],
      attention: [],
      activity: [],
      opportunities: [],
    };
    const html = renderToStaticMarkup(
      <CurrencyProvider>
        <DashboardView dashboard={empty} onNavigate={() => undefined} />
      </CurrencyProvider>,
    );

    expect(html).toContain("No hay alertas pendientes");
    expect(html).toContain("No hay pedidos pendientes");
    expect(html).toContain("No hay actividad reciente");
  });

  it("describe la acción del pedido como navegación cuando no ejecuta una mutación", () => {
    const html = renderToStaticMarkup(
      <CurrencyProvider>
        <DashboardView dashboard={dashboard} onNavigate={() => undefined} />
      </CurrencyProvider>,
    );

    expect(html).toContain("Ver pedido");
    expect(html).not.toContain("Marcar hecho");
  });

  it("envía cada acción rápida a su destino sin ejecutar mutaciones", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    const onNavigate = vi.fn();

    await act(async () => {
      root.render(
        <CurrencyProvider>
          <DashboardView dashboard={dashboard} onNavigate={onNavigate} />
        </CurrencyProvider>,
      );
    });

    const buttonByLabel = (label: string) =>
      [...container.querySelectorAll("button")].find(
        (button) => button.textContent?.trim() === label,
      );

    await act(async () => buttonByLabel("Nuevo pedido")?.click());
    await act(async () => buttonByLabel("Nueva cotización")?.click());
    await act(async () => buttonByLabel("Ver pedido")?.click());

    expect(onNavigate.mock.calls).toEqual([["Nuevo pedido"], ["Nueva cotizacion"], ["Pedidos"]]);
    root.unmount();
  });
});
