import { afterEach, describe, expect, it, vi } from "vitest";

import type {
  Customer,
  CustomerInsights,
  CustomerNote,
  CustomerSummary,
} from "@publiex/api-contract";

import {
  archiveCustomer,
  createCustomer,
  createCustomerNote,
  getCustomer,
  getCustomerInsights,
  listCustomerNotes,
  listCustomers,
  updateCustomer,
  updateCustomerNote,
} from "./customers-api";

const summary: CustomerSummary = {
  id: "customer-1",
  type: "persona",
  name: "Ana Ficticia",
  legal_name: null,
  trade_name: null,
  phone: "+584141234567",
  order_count: 2,
  total_spend_minor: 4500,
  balance_minor: 1200,
  last_purchase_date: "2026-08-16",
  revision: 3,
  created_at: "2026-08-17T12:00:00.000Z",
  updated_at: "2026-08-17T12:00:00.000Z",
};

const customer: Customer = {
  id: summary.id,
  type: summary.type,
  name: summary.name,
  legal_name: summary.legal_name,
  trade_name: summary.trade_name,
  phone: summary.phone,
  revision: summary.revision,
  created_at: summary.created_at,
  updated_at: summary.updated_at,
  whatsapp_available: true,
  whatsapp_phone: null,
  document_type: null,
  document_number: null,
  email: "ana@example.test",
  address: "Calle Ficticia 123",
  city: null,
};

const note: CustomerNote = {
  id: "note-1",
  customer_id: "customer-1",
  text: "Llamar el lunes",
  is_important: true,
  revision: 3,
  created_by: "user-1",
  created_at: "2026-08-17T12:00:00.000Z",
  updated_at: "2026-08-17T12:00:00.000Z",
};

const insights: CustomerInsights = {
  units_purchased: 7,
  frequent_products: [{ product_name: "Porta tarjetas", units_purchased: 4, order_count: 2 }],
  important_note: note,
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function response(body: unknown, ok = true): Response {
  return new Response(JSON.stringify(body), {
    status: ok ? 200 : 400,
    headers: { "content-type": "application/json" },
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("customers API client", () => {
  it("returns strict customer summaries from list", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        response({
          customers: [summary],
          total: 1,
          limit: 50,
          offset: 0,
          request_id: "request-1",
        }),
      ),
    );

    await expect(listCustomers()).resolves.toEqual([summary]);
  });

  it("rejects an invalid list response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({ customers: [] })));

    await expect(listCustomers()).rejects.toThrow("No se pudieron cargar los clientes.");
  });

  it("gets a complete customer from its encoded endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({ customer, request_id: "request-2" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(getCustomer("customer-1")).resolves.toEqual(customer);
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/customers/customer-1", {
      headers: { accept: "application/json" },
    });
  });

  it("gets customer insights from the private encoded endpoint", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(response({ insights, request_id: "request-insights" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(getCustomerInsights("customer / 1")).resolves.toEqual(insights);
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/customers/customer%20%2F%201/insights", {
      headers: { accept: "application/json" },
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(response({ insights: { units_purchased: -1 } })),
    );
    await expect(getCustomerInsights("customer-1")).rejects.toThrow(
      "No se pudieron cargar los datos comerciales del cliente.",
    );
  });

  it("creates with the new contact shape and a UUID idempotency key", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({ customer, request_id: "request-3" }));
    vi.stubGlobal("fetch", fetchMock);

    await createCustomer({
      type: "persona",
      name: "Ana Ficticia",
      phone: "+584141234567",
      whatsapp_available: true,
      email: "ana@example.test",
      address: "Calle Ficticia 123",
    });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = new Headers(init.headers);
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(url).toBe("/api/v1/customers");
    expect(init.method).toBe("POST");
    expect(body).toMatchObject({
      phone: "+584141234567",
      whatsapp_available: true,
      address: "Calle Ficticia 123",
    });
    expect(body).not.toHaveProperty("whatsapp_phone");
    expect(headers.get("accept")).toBe("application/json");
    expect(headers.get("content-type")).toBe("application/json");
    expect(headers.get("idempotency-key")).toEqual(
      expect.stringMatching(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      ),
    );
  });

  it("updates the customer with If-Match and a fresh UUID", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({ customer, request_id: "request-4" }));
    vi.stubGlobal("fetch", fetchMock);

    await updateCustomer("customer-1", 3, {
      name: "Ana Actualizada",
      phone: null,
      whatsapp_available: false,
      email: null,
      address: "Nueva dirección",
    });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = new Headers(init.headers);
    expect(url).toBe("/api/v1/customers/customer-1");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(String(init.body))).toEqual({
      name: "Ana Actualizada",
      phone: null,
      whatsapp_available: false,
      email: null,
      address: "Nueva dirección",
    });
    expect(headers.get("if-match")).toBe('"3"');
    expect(headers.get("idempotency-key")).toEqual(
      expect.stringMatching(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      ),
    );
  });

  it("rejects an invalid complete-customer response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        response({
          customer: { ...customer, whatsapp_available: "yes" },
          request_id: "request-5",
        }),
      ),
    );

    await expect(getCustomer("customer-1")).rejects.toThrow("No se pudo cargar el cliente.");
  });

  it("searches customers with query, pagination and JSON accept headers", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      response({
        customers: [summary],
        total: 1,
        limit: 50,
        offset: 0,
        request_id: "request-6",
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(listCustomers({ q: "Ana Torres" })).resolves.toEqual([summary]);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/customers?q=Ana%20Torres&limit=50&offset=0",
      expect.objectContaining({ headers: { accept: "application/json" } }),
    );
  });

  it("serializes advanced customer filters with the same list request", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      response({
        customers: [summary],
        total: 1,
        limit: 20,
        offset: 10,
        request_id: "request-advanced",
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      listCustomers({
        q: "Ana Torres",
        balance: "positive",
        inactive_months: 6,
        min_spend_minor: 12550,
        min_orders: 2,
        limit: 20,
        offset: 10,
      }),
    ).resolves.toEqual([summary]);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/customers?q=Ana%20Torres&balance=positive&inactive_months=6&min_spend_minor=12550&min_orders=2&limit=20&offset=10",
      expect.objectContaining({ headers: { accept: "application/json" } }),
    );
  });

  it("archives a customer only on status 204", async () => {
    const ok204 = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", ok204);

    await expect(archiveCustomer("customer-1", 3)).resolves.toBeUndefined();

    const [url, init] = ok204.mock.calls[0] as [string, RequestInit];
    const headers = new Headers(init.headers);
    expect(url).toBe("/api/v1/customers/customer-1");
    expect(init.method).toBe("DELETE");
    expect(headers.get("accept")).toBe("application/json");
    expect(headers.get("idempotency-key")).toEqual(expect.stringMatching(UUID_PATTERN));
    expect(headers.get("if-match")).toBe('"3"');

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({}, false)));
    await expect(archiveCustomer("customer-1", 3)).rejects.toThrow(
      "No se pudo archivar el cliente.",
    );
  });

  it("lists notes from the exact endpoint and rejects malformed responses", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(response({ notes: [note], request_id: "request-7" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(listCustomerNotes("customer / 1")).resolves.toEqual([note]);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/customers/customer%20%2F%201/notes",
      expect.objectContaining({ headers: { accept: "application/json" } }),
    );

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        response({
          notes: [{ ...note, revision: 3.5 }],
          request_id: "request-7",
        }),
      ),
    );
    await expect(listCustomerNotes("customer-1")).rejects.toThrow(
      "No se pudieron cargar las notas del cliente.",
    );
  });

  it("creates a note with strict response guard and fresh idempotency key", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({ note, request_id: "request-8" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      createCustomerNote("customer-1", { text: "Llamar el lunes", is_important: true }),
    ).resolves.toEqual(note);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = new Headers(init.headers);
    expect(url).toBe("/api/v1/customers/customer-1/notes");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ text: "Llamar el lunes", is_important: true });
    expect(headers.get("accept")).toBe("application/json");
    expect(headers.get("content-type")).toBe("application/json");
    expect(headers.get("idempotency-key")).toEqual(expect.stringMatching(UUID_PATTERN));
  });

  it("updates a note with If-Match, revision and strict guards", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({ note, request_id: "request-9" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      updateCustomerNote("customer-1", "note-1", 3, { is_important: true }),
    ).resolves.toEqual(note);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = new Headers(init.headers);
    expect(url).toBe("/api/v1/customers/customer-1/notes/note-1");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(String(init.body))).toEqual({ is_important: true });
    expect(headers.get("if-match")).toBe('"3"');
    expect(headers.get("idempotency-key")).toEqual(expect.stringMatching(UUID_PATTERN));

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        response({
          note: { ...note, is_important: "true" },
          request_id: "request-9",
        }),
      ),
    );
    await expect(
      updateCustomerNote("customer-1", "note-1", 3, { is_important: true }),
    ).rejects.toThrow("No se pudo actualizar la nota del cliente.");
  });
});
