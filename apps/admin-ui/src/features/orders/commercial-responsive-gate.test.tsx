// @vitest-environment happy-dom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  CreatePaymentRequest,
  Order,
  OrderStatus,
  Payment,
  PaymentMethod,
  Receipt,
} from "@publiex/api-contract";
import { ToastProvider } from "@publiex/ui";

import { OrderDetailContent, OrderDetailPage } from "./OrderDetailPage";
import { ReceiptPreview } from "./ReceiptPreview";
import { QuotePreview } from "../quotes/QuotePreview";
import type { Quote } from "@publiex/api-contract";

const orderDetailStyles = readFileSync("src/features/orders/order-detail.css", "utf8");
const ordersStyles = readFileSync("src/features/orders/orders.css", "utf8");
const operationalListStyles = readFileSync("src/components/operational-list-actions.css", "utf8");
const receiptStyles = readFileSync("src/features/orders/receipt-preview.css", "utf8");
const quoteDetailStyles = readFileSync("src/features/quotes/quote-detail.css", "utf8");

const mocks = vi.hoisted(() => ({
  getOrder: vi.fn(),
  setOrderStatus: vi.fn(),
  setOrderCutRequested: vi.fn(),
  createOrderReceipt: vi.fn(),
  listPaymentMethods: vi.fn(),
  listPaymentsByOrder: vi.fn(),
  getOrderPaymentBalance: vi.fn(),
  createPayment: vi.fn(),
}));

vi.mock("./orders-api", async () => {
  const actual = await vi.importActual<typeof import("./orders-api")>("./orders-api");
  return {
    ...actual,
    getOrder: mocks.getOrder,
    setOrderStatus: mocks.setOrderStatus,
    setOrderCutRequested: mocks.setOrderCutRequested,
    createOrderReceipt: mocks.createOrderReceipt,
  };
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
    createPayment: mocks.createPayment,
  };
});

const orderFixture: Order = {
  id: "order-1",
  document_number: "PED-00001",
  source_quote_id: "quote-1",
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
  customer_name_snapshot: "Cliente snapshot",
  contact_phone_snapshot: "+584141234567",
  contact_email_snapshot: "cliente@example.com",
  document_snapshot: null,
  address_snapshot: "Av. Principal 123",
  tax_enabled: false,
  tax_rate_basis_points: 0,
  payment_terms_snapshot: "50% de anticipo",
  delivery_terms_snapshot: "Entrega acordada",
  conditions_snapshot: null,
  notes: "Nota interna",
  items: [
    {
      id: "item-1",
      order_id: "order-1",
      sort_order: 0,
      product_id: "product-1",
      product_variant_id: null,
      category_name_snapshot: "Carteles",
      product_name_snapshot: "Cartel",
      variant_name_snapshot: null,
      description_snapshot: "Línea principal",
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
      is_custom: false,
      created_at: "2026-08-22T00:00:00.000Z",
    },
  ],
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

const paymentFixture: Payment = {
  id: "payment-1",
  order_id: "order-1",
  currency: "USD",
  amount_minor: 1000,
  payment_method_code: "CASH_USD",
  method_label_snapshot: "Efectivo USD",
  reference: "prueba-local",
  note: null,
  exchange_rate_minor_per_usd: null,
  received_at: "2026-08-22T01:00:00.000Z",
  received_by: "owner",
  revision: 1,
  idempotency_key: "payment-key",
  created_at: "2026-08-22T01:00:00.000Z",
  updated_at: "2026-08-22T01:00:00.000Z",
};

const receiptFixture: Receipt = {
  id: "receipt-1",
  document_number: "00001",
  order_id: "order-1",
  order_document_number: "PED-00001",
  order_status: "delivered",
  customer_id: null,
  customer_name_snapshot: "Cliente snapshot",
  contact_phone_snapshot: "+584141234567",
  contact_email_snapshot: "cliente@example.com",
  document_snapshot: null,
  address_snapshot: "Av. Principal 123",
  currency: "USD",
  business_date: "2026-08-22",
  items_subtotal_minor: 1000,
  general_discount_minor: 0,
  tax_enabled: false,
  tax_rate_basis_points: 0,
  tax_minor: 0,
  total_minor: 1000,
  paid_minor: 1000,
  balance_minor: 0,
  generated_for_payment_id: null,
  supersedes_receipt_id: null,
  created_by: "owner",
  created_at: "2026-08-22T01:00:00.000Z",
  items: [
    {
      id: "receipt-item-1",
      receipt_id: "receipt-1",
      sort_order: 0,
      category_name_snapshot: "Carteles",
      product_name_snapshot: "Cartel",
      variant_name_snapshot: null,
      description_snapshot: "Línea principal",
      quantity: 1,
      unit_price_minor: 1000,
      discount_minor: 0,
      line_total_minor: 1000,
    },
  ],
};

const quoteFixture: Quote = {
  id: "quote-1",
  document_number: "00001",
  status: "open",
  currency: "USD",
  business_date: "2026-08-22",
  expires_at: null,
  customer_id: null,
  customer_name_snapshot: "Cliente snapshot",
  contact_phone_snapshot: "+584141234567",
  contact_email_snapshot: "cliente@example.com",
  document_snapshot: null,
  address_snapshot: "Av. Principal 123",
  tax_enabled: false,
  tax_rate_basis_points: 0,
  payment_terms_snapshot: null,
  delivery_terms_snapshot: null,
  conditions_snapshot: null,
  notes: null,
  converted_order_id: null,
  closed_at: null,
  close_reason: null,
  items_subtotal_minor: 1000,
  general_discount_minor: 0,
  tax_minor: 0,
  total_minor: 1000,
  revision: 1,
  created_by: "owner",
  updated_by: "owner",
  created_at: "2026-08-22T00:00:00.000Z",
  updated_at: "2026-08-22T00:00:00.000Z",
  item_count: 1,
  items: [
    {
      id: "quote-item-1",
      quote_id: "quote-1",
      sort_order: 0,
      product_id: null,
      product_variant_id: null,
      category_name_snapshot: "Personalizado",
      product_name_snapshot: "Servicio",
      variant_name_snapshot: null,
      description_snapshot: "Referencia",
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
};

let currentOrder: Order;
let currentBalance: {
  total_minor: number;
  paid_minor: number;
  balance_minor: number;
  currency: "USD";
};
let currentPayments: Payment[];

function setViewport(width: number, height: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: height });
  window.dispatchEvent(new Event("resize"));
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

function findButton(root: Element, label: string): HTMLButtonElement {
  const button = [...root.querySelectorAll("button")].find(
    (candidate) => candidate.textContent?.trim() === label,
  );
  expect(button, `No se encontró el botón «${label}»`).toBeTruthy();
  return button as HTMLButtonElement;
}

describe("F5-G2 gate responsive del flujo comercial", () => {
  beforeEach(() => {
    setViewport(1280, 720);
    currentOrder = { ...orderFixture, items: [...orderFixture.items] };
    currentBalance = { total_minor: 1000, paid_minor: 0, balance_minor: 1000, currency: "USD" };
    currentPayments = [];

    mocks.getOrder.mockImplementation(async () => currentOrder);
    mocks.listPaymentMethods.mockResolvedValue(methods);
    mocks.listPaymentsByOrder.mockImplementation(async () => currentPayments);
    mocks.getOrderPaymentBalance.mockImplementation(async () => currentBalance);
    mocks.setOrderCutRequested.mockImplementation(async () => currentOrder);
    mocks.setOrderStatus.mockImplementation(
      async (_orderId: string, revision: number, status: OrderStatus) => {
        currentOrder = {
          ...currentOrder,
          status,
          revision: revision + 1,
          cut_requested: status === "done" ? false : currentOrder.cut_requested,
        };
        return currentOrder;
      },
    );
    mocks.createPayment.mockImplementation(async (input: CreatePaymentRequest) => {
      currentPayments = [paymentFixture];
      currentBalance = { total_minor: 1000, paid_minor: 1000, balance_minor: 0, currency: "USD" };
      currentOrder = { ...currentOrder, paid_minor: 1000, balance_minor: 0, revision: 2 };
      return { ...paymentFixture, idempotency_key: input.idempotency_key ?? null };
    });
    mocks.createOrderReceipt.mockResolvedValue(receiptFixture);
  });

  afterEach(() => {
    vi.clearAllMocks();
    document.body.replaceChildren();
    setViewport(1280, 720);
  });

  it("recorre pedido, pago, Hecho, Entregado y recibo en viewport móvil", async () => {
    setViewport(393, 852);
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
    await flush();

    expect(window.innerWidth).toBe(393);
    expect(container.querySelector(".order-detail__table-wrap")).not.toBeNull();
    expect(container.querySelectorAll(".order-detail__table td[data-label]")).toHaveLength(4);
    expect(container.textContent).toContain("Aún no hay pagos registrados");

    const paymentTrigger = container.querySelector(".order-payments button") as HTMLButtonElement;
    await act(async () => paymentTrigger.click());
    const paymentDialog = document.querySelector('[role="dialog"]') as HTMLElement;
    expect(paymentDialog.textContent).toContain("Registrar pago");
    expect(paymentDialog.textContent).toContain("Monto (USD)");
    await act(async () => findButton(paymentDialog, "Registrar pago").click());
    await flush();

    expect(mocks.createPayment).toHaveBeenCalledOnce();
    expect(container.textContent).toContain("$0.00");

    await act(async () => findButton(container, "Marcar hecho").click());
    const reminder = document.querySelector('[role="dialog"]') as HTMLElement;
    expect(reminder.textContent).toContain("¿Enviar aviso por correo ahora?");
    expect(findButton(reminder, "Enviar ahora").disabled).toBe(true);
    await act(async () => findButton(reminder, "Ahora no").click());
    await flush();
    expect(mocks.setOrderStatus).toHaveBeenCalledWith("order-1", 2, "done");
    expect(container.textContent).toContain("Hecho");

    await act(async () => findButton(container, "Marcar entregado").click());
    await flush();
    expect(mocks.setOrderStatus).toHaveBeenCalledWith("order-1", 3, "delivered");
    expect(container.textContent).toContain("Entregado");

    await act(async () => findButton(container, "Recibo").click());
    await flush();
    const receiptDialog = document.querySelector('[role="dialog"]') as HTMLElement;
    expect(receiptDialog.textContent).toContain("Descargar PDF");
    expect(receiptDialog.textContent).toContain("Compartir por WhatsApp");
    expect(receiptDialog.textContent).not.toContain("Guardar en documentos");
    expect(receiptDialog.textContent).not.toContain("Documentos guardados");

    await act(async () => root.unmount());
    container.remove();
  });

  it("mantiene estados offline y permite reintentar la carga del pedido", async () => {
    mocks.getOrder.mockReset();
    mocks.getOrder.mockRejectedValueOnce(new Error("offline")).mockResolvedValue(currentOrder);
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
    await flush();

    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      "No se pudo cargar el pedido",
    );
    await act(async () => findButton(container, "Reintentar").click());
    await flush();
    expect(container.textContent).toContain("PED-00001");
    expect(mocks.getOrder).toHaveBeenCalledTimes(2);

    await act(async () => root.unmount());
    container.remove();
  });

  it("conserva la semántica del preview de cotización en escritorio y móvil", () => {
    for (const [width, height] of [
      [1280, 720],
      [393, 852],
    ] as const) {
      setViewport(width, height);
      const html = renderToStaticMarkup(
        <ToastProvider>
          <QuotePreview open onClose={() => undefined} quote={quoteFixture} />
        </ToastProvider>,
      );
      expect(window.innerWidth).toBe(width);
      expect(html).toContain("Vista previa del presupuesto");
      expect(html).toContain("Descargar PDF");
      expect(html).toContain("Imprimir / PDF");
      expect(html).toContain("Enviar correo");
      expect(html).toContain("Compartir por WhatsApp");
      expect((html.match(/data-label=/g) ?? []).length).toBe(6);
      expect(html).not.toContain("Guardar en documentos");
      expect(html).not.toContain("Documentos guardados");
    }
  });

  it("declara contratos CSS para cards móviles, foco táctil y tablas contenidas", () => {
    expect(ordersStyles).toContain("@container operational-list");
    expect(operationalListStyles).toContain("min-height: 44px");
    expect(orderDetailStyles).toContain("@media (max-width: 900px)");
    expect(orderDetailStyles).toContain("overflow: visible");
    expect(orderDetailStyles).toContain("data-label");
    expect(receiptStyles).toContain("overflow-x: auto");
    expect(receiptStyles).toContain("@media (max-width: 520px)");
    expect(quoteDetailStyles).toContain("grid-template-columns: 1fr 1fr");
    expect(quoteDetailStyles).toContain("min-height: 44px");
  });

  it("muestra snapshots y no introduce persistencia de PDFs en el recibo", () => {
    setViewport(393, 852);
    const html = renderToStaticMarkup(
      <ToastProvider>
        <ReceiptPreview open onClose={() => undefined} receipt={receiptFixture} />
      </ToastProvider>,
    );
    expect(html).toContain("Cliente snapshot");
    expect(html).toContain("Cartel");
    expect(html).toContain("Descargar PDF");
    expect(html).toContain("Imprimir / PDF");
    expect(html).toContain("Compartir por WhatsApp");
    expect(html).not.toContain("Guardar en documentos");
    expect(html).not.toContain("Documentos guardados");

    const content = renderToStaticMarkup(
      <OrderDetailContent
        order={orderFixture}
        onBack={() => undefined}
        onEdit={() => undefined}
        onStatus={() => undefined}
        onCut={() => undefined}
        saving={false}
      />,
    );
    expect(content).toContain("Cliente snapshot");
    expect(content).toContain('data-label="Cantidad"');
    expect(content).not.toContain("Guardar en documentos");
  });
});
