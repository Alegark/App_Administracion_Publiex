import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createPayment,
  getOrderPaymentBalance,
  listPaymentMethods,
  listPaymentsByOrder,
  listPayments,
  PaymentApiError,
} from "./payments-api";

const payment = {
  id: "payment-1",
  order_id: "order-1",
  currency: "USD",
  amount_minor: 250,
  payment_method_code: "CASH_USD",
  method_label_snapshot: "Efectivo USD",
  reference: null,
  note: null,
  exchange_rate_minor_per_usd: null,
  received_at: "2026-08-26T00:00:00.000Z",
  received_by: "owner",
  revision: 1,
  idempotency_key: "11111111-1111-4111-8111-111111111111",
  created_at: "2026-08-26T00:00:00.000Z",
  updated_at: "2026-08-26T00:00:00.000Z",
} as const;

const method = {
  code: "CASH_USD",
  label: "Efectivo USD",
  currency: "USD",
  is_active: true,
  display_order: 1,
} as const;

const balance = {
  total_minor: 1000,
  paid_minor: 250,
  balance_minor: 750,
  currency: "USD",
} as const;

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("payments-api", () => {
  it("carga el listado global con filtros y paginacion tipados", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      response({
        payments: [
          {
            ...payment,
            order_document_number: "PED-00001",
            customer_name_snapshot: "Cliente de prueba",
          },
        ],
        total: 1,
        limit: 25,
        offset: 0,
        request_id: "req-page",
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      listPayments({
        currency: "USD",
        method_code: "CASH_USD",
        date_from: "2026-08-01",
        date_to: "2026-08-26",
        limit: 25,
        offset: 0,
      }),
    ).resolves.toMatchObject({
      total: 1,
      payments: [expect.objectContaining({ order_id: "order-1" })],
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/payments?currency=USD&method_code=CASH_USD&date_from=2026-08-01&date_to=2026-08-26&limit=25&offset=0",
      expect.objectContaining({ headers: { accept: "application/json" } }),
    );
  });

  it("incluye el filtro de cliente en el listado comercial", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        response({ payments: [], total: 0, limit: 100, offset: 0, request_id: "req-customer" }),
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      listPayments({ customer_id: "customer / 1", limit: 100, offset: 0 }),
    ).resolves.toMatchObject({ total: 0, payments: [] });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/payments?customer_id=customer+%2F+1&limit=100&offset=0",
      expect.objectContaining({ headers: { accept: "application/json" } }),
    );
  });

  it("carga métodos, pagos por pedido y saldo con rutas codificadas", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    fetchMock
      .mockResolvedValueOnce(response({ methods: [method], request_id: "req-methods" }))
      .mockResolvedValueOnce(response({ payments: [payment], request_id: "req-payments" }))
      .mockResolvedValueOnce(response({ order_id: "order/1", balance, request_id: "req-balance" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(listPaymentMethods()).resolves.toEqual([method]);
    await expect(listPaymentsByOrder("order/1")).resolves.toEqual([payment]);
    await expect(getOrderPaymentBalance("order/1")).resolves.toEqual(balance);

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "/api/v1/payments/methods",
      expect.objectContaining({ headers: { accept: "application/json" } }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/v1/payments/by-order/order%2F1",
      expect.objectContaining({ headers: { accept: "application/json" } }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      "/api/v1/payments/by-order/order%2F1/balance",
      expect.objectContaining({ headers: { accept: "application/json" } }),
    );
  });

  it("envía la clave de idempotencia en el header y no duplica el campo en el body", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response({ payment, request_id: "req-create" }, 201));
    vi.stubGlobal("fetch", fetchMock);
    const key = "11111111-1111-4111-8111-111111111111";

    await expect(
      createPayment(
        {
          order_id: "order-1",
          currency: "USD",
          amount_minor: 250,
          method_code: "CASH_USD",
          idempotency_key: key,
        },
        key,
      ),
    ).resolves.toEqual(payment);

    const [, init] = fetchMock.mock.calls[0] ?? [];
    expect(init).toMatchObject({
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        "Idempotency-Key": key,
      },
    });
    expect(JSON.parse(String(init?.body))).toEqual({
      order_id: "order-1",
      currency: "USD",
      amount_minor: 250,
      method_code: "CASH_USD",
    });
  });

  it("genera una clave cuando el formulario no la provee", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response({ payment, request_id: "req-create" }, 201));
    vi.stubGlobal("fetch", fetchMock);
    const randomUuid = vi
      .spyOn(crypto, "randomUUID")
      .mockReturnValue("55555555-5555-4555-8555-555555555555");

    await createPayment({ order_id: "order-1", currency: "USD", amount_minor: 100 });

    expect(randomUuid).toHaveBeenCalledTimes(1);
    expect(
      (fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>)["Idempotency-Key"],
    ).toBe("55555555-5555-4555-8555-555555555555");
  });

  it("expone estado y código seguros cuando el Worker rechaza la operación", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      response(
        {
          error: {
            code: "PAYMENT_EXCEEDS_BALANCE",
            message: "El pago supera el saldo pendiente.",
            request_id: "req-error",
          },
        },
        409,
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const error = await listPaymentsByOrder("order-1").catch((value: unknown) => value);
    expect(error).toBeInstanceOf(PaymentApiError);
    expect(error).toMatchObject({ status: 409, code: "PAYMENT_EXCEEDS_BALANCE" });
    expect((error as Error).message).toBe("No se pudieron cargar los pagos del pedido.");
  });

  it("rechaza respuestas con forma inválida aunque el HTTP sea exitoso", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(response({ payments: [] })));

    await expect(listPaymentsByOrder("order-1")).rejects.toMatchObject({
      status: 200,
      code: undefined,
    });
  });
});
