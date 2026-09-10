import { afterEach, describe, expect, it, vi } from "vitest";

import type { CreateOrderRequest, Order, OrderSummary } from "@publiex/api-contract";

import {
  convertQuoteToOrder,
  createOrder,
  deleteOrder,
  getOrder,
  listOrders,
  OrderMutationError,
  setOrderCutRequested,
  setOrderStatus,
  updateOrder,
} from "./orders-api";

const item = {
  id: "item-1",
  order_id: "order-1",
  sort_order: 0,
  product_id: null,
  product_variant_id: null,
  category_name_snapshot: "Categoria",
  product_name_snapshot: "Personalizado",
  variant_name_snapshot: null,
  description_snapshot: null,
  quantity: 1,
  listed_unit_price_minor: 100,
  applied_unit_price_minor: 100,
  quantity_discount_per_unit_minor: 0,
  manual_line_discount_minor: 0,
  gross_minor: 100,
  quantity_discount_total_minor: 0,
  manual_line_discount_total_minor: 0,
  allocated_general_discount_minor: 0,
  taxable_minor: 100,
  tax_minor: 0,
  line_total_minor: 100,
  is_custom: true,
  created_at: "2026-08-22T00:00:00.000Z",
} as const;

const summary: OrderSummary = {
  id: "order-1",
  document_number: "PED-00001",
  source_quote_id: null,
  status: "pending",
  cut_requested: true,
  currency: "USD",
  business_date: "2026-08-22",
  items_subtotal_minor: 100,
  general_discount_minor: 0,
  tax_minor: 0,
  total_minor: 100,
  paid_minor: 0,
  balance_minor: 100,
  revision: 1,
  created_by: "owner",
  updated_by: "owner",
  created_at: "2026-08-22T00:00:00.000Z",
  updated_at: "2026-08-22T00:00:00.000Z",
  item_count: 1,
};

const order: Order = {
  ...summary,
  expires_at: null,
  customer_id: null,
  customer_name_snapshot: "Cliente",
  contact_phone_snapshot: "+584121234567",
  contact_email_snapshot: null,
  document_snapshot: null,
  address_snapshot: null,
  tax_enabled: false,
  tax_rate_basis_points: 0,
  payment_terms_snapshot: null,
  delivery_terms_snapshot: null,
  conditions_snapshot: null,
  notes: null,
  items: [item],
};

const input: CreateOrderRequest = {
  currency: "USD",
  business_date: "2026-08-22",
  expires_at: null,
  customer_id: null,
  customer_name_snapshot: "Cliente",
  contact_phone_snapshot: "+584121234567",
  contact_email_snapshot: null,
  document_snapshot: null,
  address_snapshot: null,
  payment_terms_snapshot: null,
  delivery_terms_snapshot: null,
  conditions_snapshot: null,
  notes: null,
  general_discount_minor: 0,
  tax_enabled: false,
  tax_rate_basis_points: 0,
  cut_requested: true,
  items: [
    {
      sort_order: 0,
      category_name_snapshot: "Categoria",
      product_name_snapshot: "Personalizado",
      quantity: 1,
      listed_unit_price_minor: 100,
      applied_unit_price_minor: 100,
      is_custom: true,
    },
  ],
};

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ETag: '"1"' },
  });
}

afterEach(() => vi.restoreAllMocks());

describe("orders API client", () => {
  it("lista/obtiene envelopes estrictos y codifica IDs", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ orders: [summary], request_id: "r1" }))
      .mockResolvedValueOnce(response({ order, request_id: "r2" }))
      .mockResolvedValueOnce(response({ invalid: true }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(listOrders()).resolves.toEqual([summary]);
    await expect(getOrder("order / 1")).resolves.toEqual(order);
    await expect(listOrders()).rejects.toThrow("pedidos");
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/orders");
    expect(fetchMock.mock.calls[1]?.[0]).toBe("/api/v1/orders/order%20%2F%201");
  });

  it("aplica el filtro de cliente sin alterar la ruta global", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response({ orders: [], request_id: "r" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(listOrders({ customerId: "customer / 1" })).resolves.toEqual([]);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/orders?customer_id=customer+%2F+1");
  });

  it("envia la búsqueda global codificada junto con el alcance", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response({ orders: [], request_id: "r" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(listOrders({ customerId: "customer / 1", q: "Carlos Martínez" })).resolves.toEqual(
      [],
    );
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/v1/orders?customer_id=customer+%2F+1&q=Carlos+Mart%C3%ADnez",
    );
  });

  it("envia UUID, If-Match y JSON en alta, edición, acciones y conversión", async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(() => Promise.resolve(response({ order, request_id: "r" }, 201)));
    vi.stubGlobal("fetch", fetchMock);

    await expect(createOrder(input)).resolves.toEqual(order);
    await expect(updateOrder(order.id, 1, input)).resolves.toEqual(order);
    await expect(setOrderStatus(order.id, 1, "done")).resolves.toEqual(order);
    await expect(setOrderCutRequested(order.id, 1, true)).resolves.toEqual(order);
    await expect(convertQuoteToOrder("quote / 1")).resolves.toEqual(order);

    for (const [, init] of fetchMock.mock.calls) {
      const headers = new Headers((init as RequestInit).headers);
      expect(headers.get("idempotency-key")).toMatch(/^[0-9a-f-]{36}$/i);
      expect(headers.get("content-type")).toBe("application/json");
    }
    expect(new Headers((fetchMock.mock.calls[1]?.[1] as RequestInit).headers).get("if-match")).toBe(
      '"1"',
    );
    expect(fetchMock.mock.calls[2]?.[0]).toBe("/api/v1/orders/order-1/status");
    expect(fetchMock.mock.calls[3]?.[0]).toBe("/api/v1/orders/order-1/cut-requested");
    expect(fetchMock.mock.calls[4]?.[0]).toBe("/api/v1/orders/from-quote/quote%20%2F%201");
  });

  it("expone errores de mutacion con status y codigo seguros", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          response({ error: { code: "REVISION_CONFLICT", message: "interno" } }, 409),
        ),
    );
    const error = await updateOrder(order.id, 1, input).catch((value: unknown) => value);
    expect(error).toBeInstanceOf(OrderMutationError);
    expect(error).toMatchObject({ status: 409, code: "REVISION_CONFLICT" });
  });

  it("elimina con precondicion e idempotencia sin interpretar un cuerpo 204", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(deleteOrder(order.id, 1)).resolves.toBeUndefined();
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("/api/v1/orders/order-1");
    expect((init as RequestInit).method).toBe("DELETE");
    const headers = new Headers((init as RequestInit).headers);
    expect(headers.get("if-match")).toBe('"1"');
    expect(headers.get("idempotency-key")).toMatch(/^[0-9a-f-]{36}$/i);
  });
});
