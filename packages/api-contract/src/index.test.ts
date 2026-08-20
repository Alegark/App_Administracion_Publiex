import { describe, expect, it } from "vitest";

import {
  API_V1_PREFIX,
  CATEGORIES_ENDPOINT,
  HEALTH_ENDPOINT,
  categoryEndpoint,
  customerNotesEndpoint,
  customerNoteEndpoint,
  isCustomerListResponse,
  isCustomerNoteResponse,
  isCustomerNotesResponse,
  isCustomerResponse,
  isCategoryListResponse,
  isCategoryResponse,
  isCreateCustomerRequest,
  isCreateCategoryRequest,
  isCreateCustomerNoteRequest,
  isHealthResponse,
  isPatchCustomerRequest,
  isPatchCategoryRequest,
  normalizeCategorySlug,
  parseCustomerListQuery,
  isSessionResponse,
} from "./index";

describe("API contract", () => {
  it("mantiene la API versionada", () => {
    expect(API_V1_PREFIX).toBe("/api/v1");
    expect(HEALTH_ENDPOINT).toBe("/api/v1/health");
  });

  it("expone rutas y contratos estrictos para categorias", () => {
    expect(CATEGORIES_ENDPOINT).toBe("/api/v1/categories");
    expect(categoryEndpoint("cat / 1")).toBe("/api/v1/categories/cat%20%2F%201");
    expect(normalizeCategorySlug("  Habladores y Acrílicos  ")).toBe("habladores-y-acrilicos");

    const category = {
      id: "category-1",
      legacy_id: null,
      name: "Habladores",
      slug: "habladores",
      is_active: true,
      revision: 1,
      created_at: "2026-08-20T00:00:00.000Z",
      updated_at: "2026-08-20T00:00:00.000Z",
    };

    expect(isCategoryResponse({ category, request_id: "r" })).toBe(true);
    expect(isCategoryListResponse({ categories: [category], request_id: "r" })).toBe(true);
    expect(isCreateCategoryRequest({ name: "Carteleras" })).toBe(true);
    expect(isCreateCategoryRequest({ name: " ", slug: "carteleras" })).toBe(false);
    expect(isPatchCategoryRequest({ is_active: false })).toBe(true);
    expect(isPatchCategoryRequest({ unexpected: true })).toBe(false);
  });

  it("valida la respuesta minima de salud", () => {
    expect(
      isHealthResponse({
        service: "publiex-admin",
        status: "ok",
        version: "0.0.0",
        request_id: "test-request",
      }),
    ).toBe(true);
    expect(isHealthResponse({ service: "publiex-admin-local", status: "ok" })).toBe(false);
  });

  it("valida la respuesta de sesion autorizada", () => {
    expect(
      isSessionResponse({
        user: {
          id: "user-1",
          display_name: "owner@publiex.test",
          roles: ["owner_admin"],
        },
        request_id: "test-request",
      }),
    ).toBe(true);
    expect(isSessionResponse({ user: { id: "user-1" }, request_id: "test-request" })).toBe(false);
  });

  it("valida clientes y rechaza strings, documentos y correos invalidos", () => {
    expect(isCreateCustomerRequest({ type: "persona", name: "Ana" })).toBe(true);
    expect(isCreateCustomerRequest({ type: "persona", name: " ".repeat(101) })).toBe(false);
    expect(
      isCreateCustomerRequest({
        type: "empresa",
        legal_name: "Empresa",
        document_type: "rif",
      }),
    ).toBe(false);
    expect(
      isCreateCustomerRequest({
        type: "persona",
        name: "Ana",
        email: "not-an-email",
      }),
    ).toBe(false);
  });

  it("codifica IDs y expone rutas exactas de notas de clientes", () => {
    expect(customerNotesEndpoint("customer / 1")).toBe(
      "/api/v1/customers/customer%20%2F%201/notes",
    );
    expect(customerNoteEndpoint("customer / 1", "note / 2")).toBe(
      "/api/v1/customers/customer%20%2F%201/notes/note%20%2F%202",
    );
  });

  it("normaliza y valida la consulta paginada de clientes", () => {
    expect(parseCustomerListQuery(new URLSearchParams("q=%20Ana%20&limit=10&offset=20"))).toEqual({
      q: "Ana",
      type: undefined,
      limit: 10,
      offset: 20,
    });
    expect(parseCustomerListQuery(new URLSearchParams("limit=0"))).toBeUndefined();
    expect(parseCustomerListQuery(new URLSearchParams("offset=-1"))).toBeUndefined();
  });

  it("valida respuestas con paginacion y patch nullable", () => {
    const customer = {
      id: "c-1",
      type: "persona",
      name: "Ana",
      legal_name: null,
      trade_name: null,
      phone: null,
      revision: 1,
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
    };
    const fullCustomer = {
      ...customer,
      document_type: null,
      document_number: null,
      whatsapp_available: false,
      whatsapp_phone: null,
      email: null,
      address: null,
      city: null,
    };
    expect(
      isCustomerListResponse({
        customers: [customer],
        total: 1,
        limit: 50,
        offset: 0,
        request_id: "r",
      }),
    ).toBe(true);
    expect(isCustomerResponse({ customer: fullCustomer, request_id: "r" })).toBe(true);
    expect(isPatchCustomerRequest({ email: null, phone: "+584141234567" })).toBe(true);
    expect(isPatchCustomerRequest({ type: "empresa" })).toBe(false);
  });

  it("aplica allow-list estricta y valida campos nullable completos", () => {
    const summary = {
      id: "c-1",
      type: "persona",
      name: "Ana",
      legal_name: null,
      trade_name: null,
      phone: null,
      revision: 1,
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
    };
    expect(
      isCustomerListResponse({
        customers: [summary],
        total: 1,
        limit: 50,
        offset: 0,
        request_id: "r",
      }),
    ).toBe(true);
    expect(
      isCustomerListResponse({
        customers: [{ ...summary, email: "ana@example.com" }],
        total: 1,
        limit: 50,
        offset: 0,
        request_id: "r",
      }),
    ).toBe(false);
    expect(
      isCustomerResponse({
        customer: {
          ...summary,
          document_type: null,
          document_number: null,
          whatsapp_available: false,
          whatsapp_phone: null,
          email: null,
          address: null,
          city: null,
        },
        request_id: "r",
      }),
    ).toBe(true);
    expect(
      isCustomerResponse({
        customer: {
          ...summary,
          document_type: null,
          document_number: null,
          whatsapp_available: false,
          whatsapp_phone: null,
          email: null,
          address: null,
          city: null,
          unexpected: "no",
        },
        request_id: "r",
      }),
    ).toBe(false);
  });

  it("valida estrictamente respuestas de notas de clientes", () => {
    const note = {
      id: "note-1",
      customer_id: "customer-1",
      text: "Llamar el lunes",
      is_important: true,
      revision: 3,
      created_by: "user-1",
      created_at: "2026-08-17T12:00:00.000Z",
      updated_at: "2026-08-17T12:00:00.000Z",
    };

    expect(isCustomerNotesResponse({ notes: [note], request_id: "req-1" })).toBe(true);
    expect(isCustomerNoteResponse({ note, request_id: "req-1" })).toBe(true);
    expect(
      isCustomerNotesResponse({
        notes: [{ ...note, is_important: "yes" }],
        request_id: "req-1",
      }),
    ).toBe(false);
    expect(
      isCustomerNotesResponse({
        notes: [{ ...note, revision: 3.5 }],
        request_id: "req-1",
      }),
    ).toBe(false);
    expect(isCustomerNotesResponse({ notes: "no", request_id: "req-1" })).toBe(false);
    expect(isCustomerNoteResponse({ note, request_id: "req-1", extra: true })).toBe(false);
  });

  it("rechaza claves desconocidas y rangos de paginacion invalidos", () => {
    expect(isCreateCustomerRequest({ type: "persona", name: "Ana", unexpected: true })).toBe(false);
    expect(isCreateCustomerNoteRequest({ text: "Llamar", unexpected: true })).toBe(false);
    expect(
      isCustomerListResponse({
        customers: [],
        total: -1,
        limit: 50,
        offset: 0,
        request_id: "r",
      }),
    ).toBe(false);
    expect(
      isCustomerListResponse({
        customers: [],
        total: 0,
        limit: 0,
        offset: 0,
        request_id: "r",
      }),
    ).toBe(false);
    expect(
      isCustomerListResponse({
        customers: [],
        total: 0,
        limit: 50,
        offset: Number.MAX_SAFE_INTEGER + 1,
        request_id: "r",
      }),
    ).toBe(false);
  });
});
