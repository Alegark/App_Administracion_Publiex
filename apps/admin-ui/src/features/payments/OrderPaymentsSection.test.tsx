import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { Payment } from "@publiex/api-contract";

import { OrderPaymentsSection, type OrderPaymentsState } from "./OrderPaymentsSection";

const payment: Payment = {
  id: "payment-1",
  order_id: "order-1",
  currency: "USD",
  amount_minor: 250,
  payment_method_code: "CASH_USD",
  method_label_snapshot: "Efectivo USD",
  reference: "CAJA-01",
  note: null,
  exchange_rate_minor_per_usd: null,
  received_at: "2026-08-26T12:30:00.000Z",
  received_by: "owner",
  revision: 1,
  idempotency_key: "11111111-1111-4111-8111-111111111111",
  created_at: "2026-08-26T12:30:00.000Z",
  updated_at: "2026-08-26T12:30:00.000Z",
};

function render(state: OrderPaymentsState, orderBalanceMinor = 750, orderPaidMinor = 250) {
  return renderToStaticMarkup(
    <OrderPaymentsSection
      state={state}
      orderBalanceMinor={orderBalanceMinor}
      orderPaidMinor={orderPaidMinor}
      onRetry={vi.fn()}
      onRegister={vi.fn()}
    />,
  );
}

describe("OrderPaymentsSection", () => {
  it("muestra resumen, tabla compacta y referencia del pago", () => {
    const html = render({
      loading: false,
      error: null,
      payments: [payment],
      methods: [
        {
          code: "CASH_USD",
          label: "Efectivo USD",
          currency: "USD",
          is_active: true,
          display_order: 1,
        },
      ],
      balance: {
        total_minor: 1000,
        paid_minor: 250,
        balance_minor: 750,
        currency: "USD",
      },
    });

    expect(html).toContain("Pagos del pedido");
    expect(html).toContain("Pagado");
    expect(html).toContain("$2.50");
    expect(html).toContain("Efectivo USD");
    expect(html).toContain("CAJA-01");
    expect(html).toContain("Registrar pago");
  });

  it("expone carga y error con una acción de reintento", () => {
    const loading = render({
      loading: true,
      error: null,
      payments: [],
      methods: [],
      balance: null,
    });
    expect(loading).toContain("Cargando pagos");

    const error = render({
      loading: false,
      error: "No se pudieron cargar los pagos del pedido.",
      payments: [],
      methods: [],
      balance: null,
    });
    expect(error).toContain("No se pudieron cargar los pagos del pedido.");
    expect(error).toContain("Reintentar");
  });

  it("guía cuando el pedido aún no tiene pagos", () => {
    const html = render(
      {
        loading: false,
        error: null,
        payments: [],
        methods: [
          {
            code: "CASH_USD",
            label: "Efectivo USD",
            currency: "USD",
            is_active: true,
            display_order: 1,
          },
        ],
        balance: {
          total_minor: 1000,
          paid_minor: 0,
          balance_minor: 1000,
          currency: "USD",
        },
      },
      1000,
      0,
    );

    expect(html).toContain("Aún no hay pagos registrados para este pedido.");
    expect(html).toContain("Registrar el primer pago");
  });
});
