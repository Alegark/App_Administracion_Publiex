import { afterEach, describe, expect, it, vi } from "vitest";

import type { CreateQuoteRequest, Quote, QuoteSummary } from "@publiex/api-contract";

import {
  closeQuote,
  createQuote,
  getQuote,
  listQuotes,
  QuoteMutationError,
  renumberQuote,
  reopenQuote,
  updateQuote,
} from "./quotes-api";

const item = {
  id: "item-1",
  quote_id: "quote-1",
  sort_order: 0,
  product_id: null,
  product_variant_id: null,
  category_name_snapshot: "Categoria",
  product_name_snapshot: "Personalizado",
  variant_name_snapshot: null,
  description_snapshot: "Descripcion",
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

const summary: QuoteSummary = {
  id: "quote-1",
  document_number: "00001",
  status: "open",
  currency: "USD",
  business_date: "2026-08-22",
  items_subtotal_minor: 100,
  general_discount_minor: 0,
  tax_minor: 0,
  total_minor: 100,
  revision: 1,
  created_by: "owner",
  updated_by: "owner",
  created_at: "2026-08-22T00:00:00.000Z",
  updated_at: "2026-08-22T00:00:00.000Z",
  item_count: 1,
};

const quote: Quote = {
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
  converted_order_id: null,
  closed_at: null,
  close_reason: null,
  items: [item],
};

const input: CreateQuoteRequest = {
  currency: "USD",
  business_date: "2026-08-22",
  customer_id: null,
  customer_name_snapshot: "Cliente",
  contact_phone_snapshot: "+584121234567",
  contact_email_snapshot: null,
  general_discount_minor: 0,
  tax_enabled: false,
  tax_rate_basis_points: 0,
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

describe("quotes API client", () => {
  it("lista/obtiene con envelopes estrictos y codifica IDs", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ quotes: [summary], request_id: "r1" }))
      .mockResolvedValueOnce(response({ quote, request_id: "r2" }))
      .mockResolvedValueOnce(response({ invalid: true }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(listQuotes()).resolves.toEqual([summary]);
    await expect(getQuote("quote / 1")).resolves.toEqual(quote);
    await expect(listQuotes()).rejects.toThrow("cotizaciones");
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/quotes");
    expect(fetchMock.mock.calls[1]?.[0]).toBe("/api/v1/quotes/quote%20%2F%201");
  });

  it("aplica el filtro de cliente sin alterar la ruta global", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response({ quotes: [], request_id: "r" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(listQuotes({ customerId: "customer / 1" })).resolves.toEqual([]);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/quotes?customer_id=customer+%2F+1");
  });

  it("envia la búsqueda global codificada junto con el alcance", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response({ quotes: [], request_id: "r" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(listQuotes({ customerId: "customer / 1", q: "Carlos Martínez" })).resolves.toEqual(
      [],
    );
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/v1/quotes?customer_id=customer+%2F+1&q=Carlos+Mart%C3%ADnez",
    );
  });

  it("envía el límite server-side de creación junto con la búsqueda", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response({ quotes: [], request_id: "r" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      listQuotes({ q: "0001", createdFrom: "2026-08-16T12:00:00.000Z" }),
    ).resolves.toEqual([]);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/v1/quotes?q=0001&created_from=2026-08-16T12%3A00%3A00.000Z",
    );
  });

  it("envía UUID, If-Match y JSON en mutaciones", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ quote, request_id: "r1" }, 201))
      .mockResolvedValueOnce(response({ quote, request_id: "r2" }))
      .mockResolvedValueOnce(response({ quote, request_id: "r3" }))
      .mockResolvedValueOnce(response({ quote, request_id: "r4" }))
      .mockResolvedValueOnce(response({ quote, request_id: "r5" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(createQuote(input)).resolves.toEqual(quote);
    await expect(updateQuote(quote.id, 1, input)).resolves.toEqual(quote);
    await expect(closeQuote(quote.id, 1, { reason: "No concretada" })).resolves.toEqual(quote);
    await expect(reopenQuote(quote.id, 1)).resolves.toEqual(quote);
    await expect(
      renumberQuote(quote.id, 1, { new_number: 42, reason: "Corrección" }),
    ).resolves.toEqual(quote);

    for (const [, init] of fetchMock.mock.calls.slice(1)) {
      const headers = new Headers((init as RequestInit).headers);
      expect(headers.get("idempotency-key")).toMatch(/^[0-9a-f-]{36}$/i);
      expect(headers.get("if-match")).toBe('"1"');
      expect(headers.get("content-type")).toBe("application/json");
    }
    expect(fetchMock.mock.calls[2]?.[0]).toBe("/api/v1/quotes/quote-1/close");
    expect(fetchMock.mock.calls[3]?.[0]).toBe("/api/v1/quotes/quote-1/reopen");
    expect(fetchMock.mock.calls[4]?.[0]).toBe("/api/v1/quotes/quote-1/renumber");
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
    const error = await updateQuote(quote.id, 1, input).catch((value: unknown) => value);
    expect(error).toBeInstanceOf(QuoteMutationError);
    expect(error).toMatchObject({ status: 409, code: "REVISION_CONFLICT" });
  });
});
