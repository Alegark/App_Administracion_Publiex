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
  status: "pending",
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

describe("OrderDetailPage done reminder", () => {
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
    mocks.setOrderStatus.mockResolvedValue({ ...order, status: "done" });
  });

  it("confirma el aviso antes de cambiar a Hecho y no llama proveedor de correo", async () => {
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

    const done = [...container.querySelectorAll("button")].find(
      (button) => button.textContent?.trim() === "Marcar hecho",
    );
    expect(done).not.toBeNull();
    await act(async () => (done as HTMLButtonElement).click());
    expect(container.querySelector('[role="dialog"]')?.textContent).toContain(
      "¿Enviar aviso por correo ahora?",
    );
    expect(mocks.setOrderStatus).not.toHaveBeenCalled();

    const cancel = [...container.querySelectorAll('[role="dialog"] button')].find(
      (button) => button.textContent?.trim() === "Cancelar",
    );
    await act(async () => (cancel as HTMLButtonElement).click());
    expect(mocks.setOrderStatus).not.toHaveBeenCalled();

    await act(async () => {
      const again = [...container.querySelectorAll("button")].find(
        (button) => button.textContent?.trim() === "Marcar hecho",
      );
      (again as HTMLButtonElement).click();
    });
    const nowNo = [...container.querySelectorAll('[role="dialog"] button')].find(
      (button) => button.textContent?.trim() === "Ahora no",
    );
    await act(async () => (nowNo as HTMLButtonElement).click());
    await act(async () => undefined);

    expect(mocks.setOrderStatus).toHaveBeenCalledWith("order-1", 1, "done");
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    root.unmount();
  });

  it("mantiene el aviso abierto y bloqueado durante el guardado", async () => {
    let resolveStatus!: (value: Order) => void;
    const statusPromise = new Promise<Order>((resolve) => {
      resolveStatus = resolve;
    });
    mocks.setOrderStatus.mockReturnValue(statusPromise);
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
    const done = [...container.querySelectorAll("button")].find(
      (button) => button.textContent?.trim() === "Marcar hecho",
    ) as HTMLButtonElement;
    await act(async () => done.click());
    const nowNo = [...container.querySelectorAll('[role="dialog"] button')].find(
      (button) => button.textContent?.trim() === "Ahora no",
    ) as HTMLButtonElement;

    await act(async () => nowNo.click());
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    expect(
      [...container.querySelectorAll('[role="dialog"] button')].find((button) =>
        button.textContent?.includes("Guardando"),
      ),
    ).toHaveProperty("disabled", true);
    expect(
      [...container.querySelectorAll('[role="dialog"] button')].find(
        (button) => button.textContent?.trim() === "Cancelar",
      ),
    ).toHaveProperty("disabled", true);

    resolveStatus({ ...order, status: "done" });
    await act(async () => await statusPromise);
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    root.unmount();
  });
});
