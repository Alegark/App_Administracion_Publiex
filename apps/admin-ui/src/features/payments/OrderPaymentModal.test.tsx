// @vitest-environment happy-dom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import type { CreatePaymentRequest, Order, Payment, PaymentMethod } from "@publiex/api-contract";
import { ToastProvider } from "@publiex/ui";

import { OrderPaymentModal } from "./OrderPaymentModal";

const order: Pick<Order, "id" | "document_number" | "customer_name_snapshot"> = {
  id: "order-1",
  document_number: "PED-00001",
  customer_name_snapshot: "Cliente",
};

const methods: PaymentMethod[] = [
  {
    code: "CASH_USD",
    label: "Efectivo USD",
    currency: "USD",
    is_active: true,
    display_order: 1,
  },
  {
    code: "PAGO_MOVIL",
    label: "Pago móvil",
    currency: "VES",
    is_active: true,
    display_order: 2,
  },
];

const reactGlobal = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };

beforeAll(() => {
  reactGlobal.IS_REACT_ACT_ENVIRONMENT = true;
});

afterAll(() => {
  delete reactGlobal.IS_REACT_ACT_ENVIRONMENT;
});

describe("OrderPaymentModal", () => {
  it("presenta moneda, monto, método y campos opcionales sin select nativo", () => {
    const html = renderToStaticMarkup(
      <ToastProvider>
        <OrderPaymentModal
          open
          onClose={vi.fn()}
          order={order}
          balance={{
            total_minor: 1000,
            paid_minor: 250,
            balance_minor: 750,
            currency: "USD",
          }}
          methods={methods}
          onSubmit={vi.fn()}
        />
      </ToastProvider>,
    );

    expect(html).toContain("Registrar pago");
    expect(html).toContain("Moneda");
    expect(html).toContain("Monto (USD)");
    expect(html).toContain("Efectivo USD");
    expect(html).toContain("Referencia (opcional)");
    expect(html).toContain("Nota (opcional)");
    expect(html).toContain('aria-haspopup="listbox"');
    expect(html).toContain('aria-controls="order-payment-method-list"');
    expect(html).not.toContain("<select");
  });

  it("reutiliza la clave de idempotencia durante un reintento del mismo formulario", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    const onSubmit = vi.fn<(input: CreatePaymentRequest) => Promise<Payment>>();
    onSubmit.mockRejectedValueOnce(new Error("respuesta perdida")).mockResolvedValue({} as Payment);
    const randomUuid = vi
      .spyOn(crypto, "randomUUID")
      .mockReturnValue("11111111-1111-4111-8111-111111111111");

    await act(async () => {
      root.render(
        <ToastProvider>
          <OrderPaymentModal
            open
            onClose={vi.fn()}
            order={order}
            balance={{
              total_minor: 1000,
              paid_minor: 250,
              balance_minor: 750,
              currency: "USD",
            }}
            methods={methods}
            onSubmit={onSubmit}
          />
        </ToastProvider>,
      );
    });

    const submitButton = () =>
      Array.from(container.querySelectorAll("button")).find((button) =>
        button.textContent?.includes("Registrar pago"),
      ) as HTMLButtonElement;

    await act(async () => {
      submitButton().click();
    });
    await act(async () => undefined);
    await act(async () => {
      submitButton().click();
    });

    expect(onSubmit).toHaveBeenCalledTimes(2);
    expect(onSubmit.mock.calls[0]?.[0].idempotency_key).toBe(
      onSubmit.mock.calls[1]?.[0].idempotency_key,
    );
    expect(randomUuid).toHaveBeenCalledTimes(1);

    randomUuid.mockRestore();
    await act(async () => root.unmount());
    container.remove();
  });

  it("cierra solo el listbox con Escape y conserva abierto el modal", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    const onClose = vi.fn();
    const onSubmit = vi.fn<(input: CreatePaymentRequest) => Promise<Payment>>();

    await act(async () => {
      root.render(
        <ToastProvider>
          <OrderPaymentModal
            open
            onClose={onClose}
            order={order}
            balance={{
              total_minor: 1000,
              paid_minor: 250,
              balance_minor: 750,
              currency: "USD",
            }}
            methods={methods}
            onSubmit={onSubmit}
          />
        </ToastProvider>,
      );
    });

    const trigger = container.querySelector('button[aria-haspopup="listbox"]') as HTMLButtonElement;
    await act(async () => {
      trigger.click();
    });
    const listbox = document.body.querySelector("#order-payment-method-list") as HTMLDivElement;
    expect(listbox).not.toBeNull();

    await act(async () => {
      listbox.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });

    expect(document.body.querySelector("#order-payment-method-list")).toBeNull();
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(trigger);

    await act(async () => root.unmount());
    container.remove();
  });

  it("mantiene el modal abierto con Escape mientras registra el pago", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    const onClose = vi.fn();
    let resolveSubmit!: (payment: Payment) => void;
    const onSubmit = vi.fn(
      () =>
        new Promise<Payment>((resolve) => {
          resolveSubmit = resolve;
        }),
    );

    await act(async () => {
      root.render(
        <ToastProvider>
          <OrderPaymentModal
            open
            onClose={onClose}
            order={order}
            balance={{
              total_minor: 1000,
              paid_minor: 250,
              balance_minor: 750,
              currency: "USD",
            }}
            methods={methods}
            onSubmit={onSubmit}
          />
        </ToastProvider>,
      );
    });

    const submitButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("Registrar pago"),
    ) as HTMLButtonElement;
    await act(async () => submitButton.click());
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });

    expect(onSubmit).toHaveBeenCalledOnce();
    expect(onClose).not.toHaveBeenCalled();
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();

    await act(async () => resolveSubmit({} as Payment));
    expect(onClose).toHaveBeenCalledOnce();
    await act(async () => root.unmount());
    container.remove();
  });
});
