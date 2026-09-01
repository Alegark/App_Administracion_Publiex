// @vitest-environment happy-dom
import { StrictMode, act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { PaymentListItem, PaymentMethod, PaymentPageResponse } from "@publiex/api-contract";
import { ToastProvider } from "@publiex/ui";

import { PaymentsListContent, PaymentsPage } from "./PaymentsPage";
import { listPaymentMethods, listPayments } from "./payments-api";

vi.mock("./payments-api", async () => {
  const actual = await vi.importActual<typeof import("./payments-api")>("./payments-api");
  return { ...actual, listPaymentMethods: vi.fn(), listPayments: vi.fn() };
});

const payment: PaymentListItem = {
  id: "payment-1",
  order_id: "order-1",
  order_document_number: "PED-00001",
  customer_name_snapshot: "Cliente de prueba",
  currency: "USD",
  amount_minor: 2500,
  payment_method_code: "CASH_USD",
  method_label_snapshot: "Efectivo USD",
  reference: null,
  note: null,
  exchange_rate_minor_per_usd: null,
  received_at: "2026-08-26T08:41:00.000Z",
  received_by: "owner",
  revision: 1,
  idempotency_key: "11111111-1111-4111-8111-111111111111",
  created_at: "2026-08-26T08:41:00.000Z",
  updated_at: "2026-08-26T08:41:00.000Z",
};

const method: PaymentMethod = {
  code: "CASH_USD",
  label: "Efectivo USD",
  currency: "USD",
  is_active: true,
  display_order: 1,
};

const page: PaymentPageResponse = {
  payments: [payment],
  total: 1,
  limit: 25,
  offset: 0,
  request_id: "req-page",
};

describe("PaymentsListContent", () => {
  const callbacks = {
    onRetry: vi.fn(),
    onPrevious: vi.fn(),
    onNext: vi.fn(),
  };

  it("renderiza datos reales con columnas identificadas y paginación", () => {
    const html = renderToStaticMarkup(
      <PaymentsListContent page={page} loading={false} error={null} {...callbacks} />,
    );

    expect(html).toContain("payment-1");
    expect(html).toContain("PED-00001");
    expect(html).toContain("Cliente de prueba");
    expect(html).toContain("$25.00");
    expect(html).toContain("Efectivo USD");
    expect(html).toContain('data-label="Monto"');
    expect(html).toContain("Página 1 de 1");
    expect(html).toContain('aria-label="Paginar pagos"');
  });

  it("renderiza estados de carga, error y vacío sin datos de fixture", () => {
    const base = { page, loading: false, error: null, ...callbacks };
    expect(renderToStaticMarkup(<PaymentsListContent {...base} loading />)).toContain(
      "Cargando pagos",
    );
    expect(
      renderToStaticMarkup(<PaymentsListContent {...base} page={null} error="No disponible" />),
    ).toContain("No disponible");
    expect(
      renderToStaticMarkup(
        <PaymentsListContent {...base} page={{ ...page, payments: [], total: 0 }} />,
      ),
    ).toContain("Todavía no hay pagos");
    expect(renderToStaticMarkup(<PaymentsListContent {...base} page={null} />)).toContain(
      "Cargando pagos",
    );
  });
});

describe("PaymentsPage real list", () => {
  it("carga la primera página y métodos desde la API, sin usar fixtures", async () => {
    vi.mocked(listPayments).mockResolvedValue(page);
    vi.mocked(listPaymentMethods).mockResolvedValue([method]);
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <StrictMode>
          <ToastProvider>
            <PaymentsPage onNavigate={vi.fn()} />
          </ToastProvider>
        </StrictMode>,
      );
    });
    await act(async () => undefined);

    expect(listPayments).toHaveBeenCalledWith({ limit: 25, offset: 0 });
    expect(listPaymentMethods).toHaveBeenCalledTimes(2);
    expect(container.textContent).toContain("Cliente de prueba");
    expect(container.textContent).toContain("1 registro");
    expect(container.textContent).not.toContain("Elena Colina");

    root.unmount();
    container.remove();
  });
});
