// @vitest-environment happy-dom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { CreatePaymentRequest, Order, Payment, PaymentMethod } from "@publiex/api-contract";
import { ToastProvider } from "@publiex/ui";

import { OrderPaymentModal } from "./OrderPaymentModal";

const websiteMocks = vi.hoisted(() => ({
  getWebsiteRate: vi.fn(),
}));

vi.mock("../web/web-api", () => ({
  getWebsiteRate: websiteMocks.getWebsiteRate,
}));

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

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

async function renderModal(
  balanceMinor: number,
  paymentMethods: PaymentMethod[] = methods,
  onSubmit = vi.fn<(input: CreatePaymentRequest) => Promise<Payment>>(),
) {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(
      <ToastProvider>
        <OrderPaymentModal
          open
          onClose={vi.fn()}
          order={order}
          balance={{
            total_minor: balanceMinor,
            paid_minor: 0,
            balance_minor: balanceMinor,
            currency: "USD",
          }}
          methods={paymentMethods}
          onSubmit={onSubmit}
        />
      </ToastProvider>,
    );
  });
  const decimalInputs = () =>
    Array.from(container.querySelectorAll<HTMLInputElement>('input[inputmode="decimal"]'));
  const button = (text: string) =>
    Array.from(container.querySelectorAll("button")).find(
      (item) => item.textContent?.trim() === text,
    ) as HTMLButtonElement;
  const cleanup = async () => {
    await act(async () => root.unmount());
    container.remove();
  };
  return { decimalInputs, button, onSubmit, cleanup };
}

beforeAll(() => {
  reactGlobal.IS_REACT_ACT_ENVIRONMENT = true;
});

afterAll(() => {
  delete reactGlobal.IS_REACT_ACT_ENVIRONMENT;
});

describe("OrderPaymentModal", () => {
  beforeEach(() => {
    websiteMocks.getWebsiteRate.mockReset();
    websiteMocks.getWebsiteRate.mockRejectedValue(new Error("offline"));
  });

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

  it("sugiere el saldo en BsF según la tasa escrita y envía céntimos VES", async () => {
    const modal = await renderModal(1000);
    modal.onSubmit.mockResolvedValue({} as Payment);

    await act(async () => modal.button("BsF").click());
    const [amount] = modal.decimalInputs();
    expect(amount?.value).toBe("1005.00");

    await act(async () => setInputValue(modal.decimalInputs()[1]!, "750,50"));
    expect(modal.decimalInputs()[0]?.value).toBe("7505.00");

    await act(async () => modal.button("Registrar pago").click());
    expect(modal.onSubmit).toHaveBeenCalledOnce();
    expect(modal.onSubmit.mock.calls[0]?.[0]).toMatchObject({
      currency: "VES",
      amount_minor: 750500,
      exchange_rate_minor_per_usd: 75050,
    });

    await act(async () => modal.button("USD").click());
    expect(modal.decimalInputs()[0]?.value).toBe("10.00");
    await modal.cleanup();
  });

  it("redondea hacia arriba los céntimos VES para cubrir el saldo completo", async () => {
    const modal = await renderModal(333);
    await act(async () => modal.button("BsF").click());
    await act(async () => setInputValue(modal.decimalInputs()[1]!, "750.55"));
    expect(modal.decimalInputs()[0]?.value).toBe("2499.34");
    await modal.cleanup();
  });

  it("no sobrescribe un monto escrito a mano al cambiar la tasa", async () => {
    const modal = await renderModal(1000);
    await act(async () => modal.button("BsF").click());
    await act(async () => setInputValue(modal.decimalInputs()[0]!, "5000.00"));
    await act(async () => setInputValue(modal.decimalInputs()[1]!, "750.50"));
    expect(modal.decimalInputs()[0]?.value).toBe("5000.00");
    await modal.cleanup();
  });

  it("convierte el saldo al abrir cuando solo hay métodos en BsF", async () => {
    const vesOnly = methods.filter((method) => method.currency === "VES");
    const modal = await renderModal(1000, vesOnly);
    expect(modal.decimalInputs()[0]?.value).toBe("1005.00");
    await modal.cleanup();
  });

  it("precarga la tasa vigente del Worker y sugiere el monto BsF", async () => {
    websiteMocks.getWebsiteRate.mockResolvedValue({
      current: {
        id: "rate-1",
        ves_minor_per_usd: 36_500,
        source: "manual",
        effective_at: "2026-09-24T00:00:00.000Z",
        revision: 3,
        created_at: "2026-09-24T00:00:00.000Z",
      },
      history: [],
      request_id: "req-1",
    });

    const modal = await renderModal(1000);
    await act(async () => {
      await Promise.all(
        websiteMocks.getWebsiteRate.mock.results
          .map((entry) => entry.value)
          .filter((value): value is Promise<unknown> => value != null),
      );
    });
    await act(async () => modal.button("BsF").click());
    expect(modal.decimalInputs()[1]?.value).toBe("365.00");
    expect(modal.decimalInputs()[0]?.value).toBe("3650.00");
    await modal.cleanup();
  });

  it("aplica la tasa remota al monto BsF si el usuario ya cambió a BsF", async () => {
    let resolveRate!: (value: unknown) => void;
    websiteMocks.getWebsiteRate.mockReturnValue(
      new Promise((resolve) => {
        resolveRate = resolve;
      }),
    );

    const modal = await renderModal(1000);
    await act(async () => modal.button("BsF").click());
    expect(modal.decimalInputs()[0]?.value).toBe("1005.00");
    expect(modal.decimalInputs()[1]?.value).toBe("100.50");

    await act(async () => {
      resolveRate({
        current: {
          id: "rate-late",
          ves_minor_per_usd: 36_500,
          source: "manual",
          effective_at: "2026-09-24T00:00:00.000Z",
          revision: 4,
          created_at: "2026-09-24T00:00:00.000Z",
        },
        history: [],
        request_id: "req-late",
      });
      await Promise.resolve();
    });

    expect(modal.decimalInputs()[1]?.value).toBe("365.00");
    expect(modal.decimalInputs()[0]?.value).toBe("3650.00");
    await modal.cleanup();
  });

  it("no sobrescribe una tasa escrita a mano cuando llega la respuesta remota", async () => {
    let resolveRate!: (value: unknown) => void;
    websiteMocks.getWebsiteRate.mockReturnValue(
      new Promise((resolve) => {
        resolveRate = resolve;
      }),
    );

    const modal = await renderModal(1000);
    await act(async () => modal.button("BsF").click());
    await act(async () => setInputValue(modal.decimalInputs()[1]!, "750.50"));
    expect(modal.decimalInputs()[1]?.value).toBe("750.50");
    expect(modal.decimalInputs()[0]?.value).toBe("7505.00");

    await act(async () => {
      resolveRate({
        current: {
          id: "rate-late",
          ves_minor_per_usd: 36_500,
          source: "manual",
          effective_at: "2026-09-24T00:00:00.000Z",
          revision: 4,
          created_at: "2026-09-24T00:00:00.000Z",
        },
        history: [],
        request_id: "req-late",
      });
      await Promise.resolve();
    });

    expect(modal.decimalInputs()[1]?.value).toBe("750.50");
    expect(modal.decimalInputs()[0]?.value).toBe("7505.00");
    await modal.cleanup();
  });
});
