// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Order } from "@publiex/api-contract";
import { ToastProvider } from "@publiex/ui";

import { OrderDetailPage } from "./OrderDetailPage";

const mocks = vi.hoisted(() => ({
  getOrder: vi.fn(),
  setOrderStatus: vi.fn(),
  listPaymentMethods: vi.fn(),
  listPaymentsByOrder: vi.fn(),
  getOrderPaymentBalance: vi.fn(),
}));

vi.mock("./orders-api", async () => {
  const actual = await vi.importActual<typeof import("./orders-api")>("./orders-api");
  return { ...actual, getOrder: mocks.getOrder, setOrderStatus: mocks.setOrderStatus };
});

vi.mock("../payments/payments-api", async () => {
  const actual = await vi.importActual<typeof import("../payments/payments-api")>(
    "../payments/payments-api",
  );
  return {
    ...actual,
    listPaymentMethods: mocks.listPaymentMethods,
    listPaymentsByOrder: mocks.listPaymentsByOrder,
    getOrderPaymentBalance: mocks.getOrderPaymentBalance,
  };
});

const order = {
  id: "order-1",
  document_number: "PED-00001",
  source_quote_id: null,
  status: "done",
  cut_requested: false,
  currency: "USD",
  business_date: "2026-08-22",
  items_subtotal_minor: 1000,
  general_discount_minor: 0,
  tax_minor: 0,
  total_minor: 1000,
  paid_minor: 0,
  balance_minor: 1000,
  revision: 1,
  created_by: "owner",
  updated_by: "owner",
  created_at: "2026-08-22T00:00:00.000Z",
  updated_at: "2026-08-22T00:00:00.000Z",
  item_count: 1,
  expires_at: null,
  customer_id: null,
  customer_name_snapshot: "Cliente",
  contact_phone_snapshot: null,
  contact_email_snapshot: null,
  document_snapshot: null,
  address_snapshot: null,
  tax_enabled: false,
  tax_rate_basis_points: 0,
  payment_terms_snapshot: null,
  delivery_terms_snapshot: null,
  conditions_snapshot: null,
  notes: null,
  items: [
    {
      id: "item-1",
      order_id: "order-1",
      sort_order: 0,
      product_id: null,
      product_variant_id: null,
      category_name_snapshot: "Personalizado",
      product_name_snapshot: "Línea",
      variant_name_snapshot: null,
      description_snapshot: null,
      quantity: 1,
      listed_unit_price_minor: 1000,
      applied_unit_price_minor: 1000,
      quantity_discount_per_unit_minor: 0,
      manual_line_discount_minor: 0,
      gross_minor: 1000,
      quantity_discount_total_minor: 0,
      manual_line_discount_total_minor: 0,
      allocated_general_discount_minor: 0,
      taxable_minor: 1000,
      tax_minor: 0,
      line_total_minor: 1000,
      is_custom: true,
      created_at: "2026-08-22T00:00:00.000Z",
    },
  ],
} as unknown as Order;

describe("OrderDetailPage deliver with balance", () => {
  afterEach(() => {
    vi.clearAllMocks();
    document.body.replaceChildren();
  });

  beforeEach(() => {
    mocks.getOrder.mockResolvedValue(order);
    mocks.listPaymentMethods.mockResolvedValue([]);
    mocks.listPaymentsByOrder.mockResolvedValue([]);
    mocks.getOrderPaymentBalance.mockResolvedValue({
      total_minor: 1000,
      paid_minor: 0,
      balance_minor: 1000,
      currency: "USD",
    });
    mocks.setOrderStatus.mockResolvedValue({ ...order, status: "delivered", balance_minor: 1000 });
  });

  it("advierte saldo pendiente antes de Entregado y permite continuar", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <ToastProvider>
          <OrderDetailPage
            orderId="order-1"
            onBack={() => undefined}
            onEdit={() => undefined}
            onChanged={() => undefined}
          />
        </ToastProvider>,
      );
    });
    await act(async () => undefined);

    const deliver = [...container.querySelectorAll("button")].find(
      (button) => button.textContent?.trim() === "Marcar entregado",
    );
    expect(deliver).not.toBeNull();
    await act(async () => (deliver as HTMLButtonElement).click());
    expect(container.querySelector('[role="dialog"]')?.textContent).toContain(
      "aún tiene saldo pendiente",
    );
    expect(mocks.setOrderStatus).not.toHaveBeenCalled();

    const cancel = [...container.querySelectorAll('[role="dialog"] button')].find(
      (button) => button.textContent?.trim() === "Cancelar",
    );
    await act(async () => (cancel as HTMLButtonElement).click());
    expect(mocks.setOrderStatus).not.toHaveBeenCalled();

    await act(async () => (deliver as HTMLButtonElement).click());
    const confirm = [...container.querySelectorAll('[role="dialog"] button')].find(
      (button) => button.textContent?.trim() === "Entregar de todos modos",
    );
    expect(confirm).not.toBeNull();
    await act(async () => (confirm as HTMLButtonElement).click());
    expect(mocks.setOrderStatus).toHaveBeenCalledWith("order-1", 1, "delivered");

    await act(async () => root.unmount());
  });

  it("no advierte cuando el saldo es cero", async () => {
    mocks.getOrder.mockResolvedValue({ ...order, paid_minor: 1000, balance_minor: 0 });
    mocks.getOrderPaymentBalance.mockResolvedValue({
      total_minor: 1000,
      paid_minor: 1000,
      balance_minor: 0,
      currency: "USD",
    });
    mocks.setOrderStatus.mockResolvedValue({
      ...order,
      status: "delivered",
      paid_minor: 1000,
      balance_minor: 0,
    });

    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <ToastProvider>
          <OrderDetailPage
            orderId="order-1"
            onBack={() => undefined}
            onEdit={() => undefined}
            onChanged={() => undefined}
          />
        </ToastProvider>,
      );
    });
    await act(async () => undefined);

    const deliver = [...container.querySelectorAll("button")].find(
      (button) => button.textContent?.trim() === "Marcar entregado",
    );
    await act(async () => (deliver as HTMLButtonElement).click());
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(mocks.setOrderStatus).toHaveBeenCalledWith("order-1", 1, "delivered");

    await act(async () => root.unmount());
  });
});
