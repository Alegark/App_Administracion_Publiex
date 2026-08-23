// @vitest-environment happy-dom
import { StrictMode, act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@publiex/ui";
import type { OrderSummary } from "@publiex/api-contract";

import { OrderListContent, OrdersPage } from "./OrdersPage";
import { listOrders } from "./orders-api";
import {
  filterOrderSummaries,
  formatOrderMoney,
  formatOrderPrice,
  isValidOrderQuantity,
} from "./orders-data";

vi.mock("./orders-api", async () => {
  const actual = await vi.importActual<typeof import("./orders-api")>("./orders-api");
  return { ...actual, listOrders: vi.fn() };
});

const summary: OrderSummary = {
  id: "order-1",
  document_number: "PED-00001",
  source_quote_id: null,
  status: "pending",
  cut_requested: true,
  currency: "USD",
  business_date: "2026-08-22",
  items_subtotal_minor: 2500,
  general_discount_minor: 100,
  tax_minor: 0,
  total_minor: 2400,
  paid_minor: 0,
  balance_minor: 2400,
  revision: 1,
  created_by: "owner",
  updated_by: "owner",
  created_at: "2026-08-22T00:00:00.000Z",
  updated_at: "2026-08-22T00:00:00.000Z",
  item_count: 2,
};

const summaries: OrderSummary[] = [
  summary,
  {
    ...summary,
    id: "order-2",
    document_number: "PED-00002",
    status: "delivered",
    cut_requested: false,
    item_count: 1,
  },
];

describe("OrdersPage real list", () => {
  it("reactiva la carga después del ciclo StrictMode y conserva el estado final", async () => {
    vi.mocked(listOrders).mockResolvedValue([summary]);
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <StrictMode>
          <ToastProvider>
            <OrdersPage onNavigate={vi.fn()} />
          </ToastProvider>
        </StrictMode>,
      );
    });
    await act(async () => undefined);
    expect(listOrders).toHaveBeenCalledTimes(2);
    expect(container.textContent).toContain("PED-00001");
    root.unmount();
    container.remove();
  });

  it("filtra por estados API y formatea importes cero como dinero", () => {
    expect(filterOrderSummaries(summaries, "pending")).toHaveLength(1);
    expect(filterOrderSummaries(summaries, "all")).toHaveLength(2);
    expect(formatOrderMoney(0)).toBe("$0.00");
    expect(formatOrderPrice(0)).toBe("Gratis");
    expect(isValidOrderQuantity("1")).toBe(true);
    expect(isValidOrderQuantity("1.5")).toBe(false);
    expect(isValidOrderQuantity("9007199254740992")).toBe(false);
  });

  it("renderiza summary real sin PII ni acciones no disponibles", () => {
    const html = renderToStaticMarkup(
      <OrderListContent
        orders={summaries}
        filter="all"
        loading={false}
        error={null}
        onRetry={vi.fn()}
        onCreate={vi.fn()}
        onSelect={vi.fn()}
        onEdit={vi.fn()}
        onStatus={vi.fn()}
        onCut={vi.fn()}
      />,
    );
    expect(html).toContain("PED-00001");
    expect(html).toContain("2026-08-22");
    expect(html).toContain("2");
    expect(html).toContain("$24.00");
    expect(html).toContain("Pendiente");
    expect(html).toContain("Ver");
    expect(html).not.toContain("Cliente");
    expect(html).not.toContain("Registrar pago");
    expect(html).not.toContain("Recibo");
    expect(html).not.toContain("demo");
  });

  it("renderiza loading, error/reintento y vacío accionable", () => {
    const props = {
      orders: summaries,
      filter: "all" as const,
      loading: false,
      error: null,
      onRetry: vi.fn(),
      onCreate: vi.fn(),
      onSelect: vi.fn(),
      onEdit: vi.fn(),
      onStatus: vi.fn(),
      onCut: vi.fn(),
    };
    expect(renderToStaticMarkup(<OrderListContent {...props} loading />)).toContain(
      'role="status"',
    );
    expect(renderToStaticMarkup(<OrderListContent {...props} error="No disponible" />)).toContain(
      'role="alert"',
    );
    expect(renderToStaticMarkup(<OrderListContent {...props} orders={[]} />)).toContain(
      "Crear pedido",
    );
  });
});
