import { describe, expect, it } from "vitest";

import {
  API_V1_PREFIX,
  CATEGORIES_ENDPOINT,
  PRODUCTS_ENDPOINT,
  HEALTH_ENDPOINT,
  categoryEndpoint,
  productEndpoint,
  customerNotesEndpoint,
  customerNoteEndpoint,
  customerInsightsEndpoint,
  isCustomerListResponse,
  isCustomerNoteResponse,
  isCustomerNotesResponse,
  isCustomerInsightsResponse,
  isCustomerResponse,
  isCategoryListResponse,
  isCategoryResponse,
  isCreateProductRequest,
  isCreateCustomerRequest,
  isCreateCategoryRequest,
  isCreateCustomerNoteRequest,
  isHealthResponse,
  isPatchCustomerRequest,
  isPatchCategoryRequest,
  isPatchProductRequest,
  isProduct,
  isProductResponse,
  isProductListResponse,
  isProductCoverSummary,
  parseProductListQuery,
  normalizeCategorySlug,
  normalizeProductKeyword,
  normalizeProductSlug,
  parseCustomerListQuery,
  isSessionResponse,
  isAttachProductMediaRequest,
  isMediaObject,
  isProductMedia,
  isProductMediaListResponse,
  isReorderProductMediaRequest,
  isUpdateProductMediaRequest,
  productMediaEndpoint,
  productMediaOrderEndpoint,
  productMediaItemEndpoint,
  productMediaCoverEndpoint,
  productMediaContentEndpoint,
  websiteBannerMediaEndpoint,
  websiteBannerMediaItemEndpoint,
  websiteBannerMediaContentEndpoint,
  isCreateMarketingCampaignRequest,
  isPatchMarketingCampaignRequest,
  MARKETING_CAMPAIGNS_ENDPOINT,
  marketingCampaignEndpoint,
  isMarketingCampaignListResponse,
  isMarketingCampaignResponse,
  QUOTES_ENDPOINT,
  quoteEndpoint,
  quoteActionEndpoint,
  isCreateQuoteRequest,
  isPatchQuoteRequest,
  isRenumberQuoteRequest,
  isQuoteListResponse,
  isQuoteResponse,
  ORDERS_ENDPOINT,
  orderEndpoint,
  orderActionEndpoint,
  orderFromQuoteEndpoint,
  orderReceiptEndpoint,
  parseOrderListQuery,
  parseQuoteListQuery,
  isCreateOrderRequest,
  isPatchOrderRequest,
  isOrderListResponse,
  isOrderResponse,
  isSetOrderStatusRequest,
  isSetOrderCutRequestedRequest,
  isPaymentPageResponse,
  parsePaymentListQuery,
  PAYMENTS_ENDPOINT,
  isCreateReceiptRequest,
  isReceiptResponse,
  isControlSettingsResponse,
  isApiErrorBody,
} from "./index";

describe("API contract", () => {
  it("valida errores uniformes y limita las incidencias por campo", () => {
    expect(
      isApiErrorBody({
        error: {
          code: "VALIDATION_ERROR",
          message: "Revisa los datos.",
          request_id: "request-1",
          issues: [
            { field: "month", rule: "format", message: "Usa AAAA-MM." },
            { field: "query", rule: "unsupported", message: "Parámetro no admitido." },
          ],
        },
      }),
    ).toBe(true);
    expect(
      isApiErrorBody({
        error: {
          code: "NOT_FOUND",
          message: "No existe.",
          request_id: "request-1",
          issues: [{ field: "id", rule: "format", message: "No corresponde." }],
        },
      }),
    ).toBe(false);
    expect(
      isApiErrorBody({
        error: {
          code: "VALIDATION_ERROR",
          message: "Revisa los datos.",
          request_id: "request-1",
          issues: [{ field: "month", rule: "sql", message: "No." }],
        },
      }),
    ).toBe(false);
    expect(
      isApiErrorBody({
        error: {
          code: "DOCUMENT_PERSISTENCE_DISABLED",
          message: "Los PDFs se generan al descargarlos; su almacenamiento ya no está disponible.",
          request_id: "request-1",
        },
      }),
    ).toBe(true);
  });

  it("valida respuestas de configuración con revisión y request id", () => {
    expect(
      isControlSettingsResponse({
        key: "company.name",
        value: "Publiex Maracaibo",
        revision: 2,
        request_id: "request-1",
      }),
    ).toBe(true);
    expect(
      isControlSettingsResponse({
        key: "company.name",
        value: "Publiex Maracaibo",
        revision: 0,
        request_id: "request-1",
      }),
    ).toBe(false);
    expect(
      isControlSettingsResponse({
        key: "company.name",
        value: "Publiex Maracaibo",
        revision: 2,
        request_id: "request-1",
        secret: "no",
      }),
    ).toBe(false);
  });

  it("valida la emisión privada de recibos y su snapshot de líneas", () => {
    expect(orderReceiptEndpoint("order/1")).toBe("/api/v1/orders/order%2F1/receipts");
    expect(isCreateReceiptRequest({})).toBe(true);
    expect(isCreateReceiptRequest({ generated_for_payment_id: null })).toBe(true);
    expect(isCreateReceiptRequest({ unknown: true })).toBe(false);

    const receipt = {
      id: "receipt-1",
      document_number: "00001",
      order_id: "order-1",
      order_document_number: "00001",
      order_status: "pending",
      customer_id: null,
      customer_name_snapshot: "Cliente de prueba",
      contact_phone_snapshot: null,
      contact_email_snapshot: "cliente@example.com",
      document_snapshot: null,
      address_snapshot: null,
      currency: "USD",
      business_date: "2026-08-26",
      items_subtotal_minor: 1000,
      general_discount_minor: 0,
      tax_enabled: false,
      tax_rate_basis_points: 0,
      tax_minor: 0,
      total_minor: 1000,
      paid_minor: 0,
      balance_minor: 1000,
      generated_for_payment_id: null,
      supersedes_receipt_id: null,
      created_by: "owner",
      created_at: "2026-08-26T00:00:00.000Z",
      items: [
        {
          id: "receipt-item-1",
          receipt_id: "receipt-1",
          sort_order: 0,
          category_name_snapshot: "Carteleras",
          product_name_snapshot: "Producto",
          variant_name_snapshot: null,
          description_snapshot: null,
          quantity: 1,
          unit_price_minor: 1000,
          discount_minor: 0,
          line_total_minor: 1000,
        },
      ],
    };
    expect(isReceiptResponse({ receipt, request_id: "request-1" })).toBe(true);
    expect(
      isReceiptResponse({
        receipt: { ...receipt, balance_minor: 999 },
        request_id: "request-1",
      }),
    ).toBe(false);
  });

  it("valida el listado global de pagos y sus filtros estrictos", () => {
    expect(PAYMENTS_ENDPOINT).toBe("/api/v1/payments");
    expect(
      parsePaymentListQuery(
        new URLSearchParams(
          "currency=VES&method_code=PAGO_MOVIL&date_from=2026-08-01&date_to=2026-08-26&limit=25&offset=50",
        ),
      ),
    ).toEqual({
      currency: "VES",
      method_code: "PAGO_MOVIL",
      date_from: "2026-08-01",
      date_to: "2026-08-26",
      limit: 25,
      offset: 50,
    });
    expect(parsePaymentListQuery(new URLSearchParams("unknown=x"))).toBeUndefined();
    expect(parsePaymentListQuery(new URLSearchParams("date_from=2026-02-30"))).toBeUndefined();
    expect(
      parsePaymentListQuery(new URLSearchParams("date_from=2026-08-27&date_to=2026-08-26")),
    ).toBeUndefined();
    expect(parsePaymentListQuery(new URLSearchParams("limit=0"))).toBeUndefined();

    expect(
      parsePaymentListQuery(new URLSearchParams("customer_id=customer-1&limit=25&offset=0")),
    ).toEqual({
      customer_id: "customer-1",
      currency: undefined,
      method_code: undefined,
      date_from: undefined,
      date_to: undefined,
      limit: 25,
      offset: 0,
    });
    expect(parsePaymentListQuery(new URLSearchParams("customer_id=%20"))).toBeUndefined();

    const payment = {
      id: "payment-1",
      order_id: "order-1",
      order_document_number: "PED-00001",
      customer_name_snapshot: "Cliente de prueba",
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
      idempotency_key: null,
      created_at: "2026-08-26T00:00:00.000Z",
      updated_at: "2026-08-26T00:00:00.000Z",
    };
    expect(
      isPaymentPageResponse({
        payments: [payment],
        total: 1,
        limit: 25,
        offset: 0,
        request_id: "request-1",
      }),
    ).toBe(true);
    expect(
      isPaymentPageResponse({
        payments: [{ ...payment, order_document_number: "" }],
        total: 1,
        limit: 25,
        offset: 0,
        request_id: "request-1",
      }),
    ).toBe(false);
  });

  it("valida el alcance opcional de pedidos y cotizaciones por cliente", () => {
    expect(parseOrderListQuery(new URLSearchParams())).toEqual({});
    expect(parseQuoteListQuery(new URLSearchParams("customer_id=customer-1"))).toEqual({
      customer_id: "customer-1",
    });
    expect(parseOrderListQuery(new URLSearchParams("customer_id=%20"))).toBeUndefined();
    expect(
      parseQuoteListQuery(new URLSearchParams("customer_id=customer-1&limit=25")),
    ).toBeUndefined();
    expect(parseOrderListQuery(new URLSearchParams("q=  Carlos  "))).toEqual({ q: "Carlos" });
    expect(parseQuoteListQuery(new URLSearchParams("customer_id=customer-1&q=%230001"))).toEqual({
      customer_id: "customer-1",
      q: "#0001",
    });
    expect(
      parseQuoteListQuery(
        new URLSearchParams("created_from=2026-09-01T12%3A34%3A56.000Z&q=%230001"),
      ),
    ).toEqual({ created_from: "2026-09-01T12:34:56.000Z", q: "#0001" });
    expect(
      parseOrderListQuery(new URLSearchParams("created_from=2026-09-01T00%3A00%3A00.000Z")),
    ).toBeUndefined();
    expect(parseQuoteListQuery(new URLSearchParams("created_from=not-a-date"))).toBeUndefined();
    expect(parseOrderListQuery(new URLSearchParams(`q=${"x".repeat(101)}`))).toBeUndefined();
    expect(parseQuoteListQuery(new URLSearchParams("q=ana&q=jorge"))).toBeUndefined();
  });

  it("valida campañas de marketing draft para todos o selección manual", () => {
    const base = {
      name: "Reactivación",
      subject: "Novedades",
      message: "Hola",
      selection: "all",
    };
    expect(isCreateMarketingCampaignRequest(base)).toBe(true);
    expect(
      isCreateMarketingCampaignRequest({
        ...base,
        selection: "manual",
        customer_ids: ["customer-1", "customer-2"],
      }),
    ).toBe(true);
    expect(
      isCreateMarketingCampaignRequest({ ...base, selection: "manual", customer_ids: [] }),
    ).toBe(false);
    expect(
      isCreateMarketingCampaignRequest({
        ...base,
        name: " ",
        message: "x".repeat(20_001),
      }),
    ).toBe(false);
    expect(isPatchMarketingCampaignRequest({ subject: "Nuevo asunto" })).toBe(true);
    expect(isPatchMarketingCampaignRequest({ selection: "manual", customer_ids: [] })).toBe(false);
    expect(isPatchMarketingCampaignRequest({ unexpected: true })).toBe(false);
  });

  it("valida campañas segmentadas con filtros persistibles y sin paginación", () => {
    const base = {
      name: "Reactivación segmentada",
      subject: "Vuelve a visitarnos",
      message: "Tenemos novedades",
      selection: "segment",
      audience_filter: {
        segment: "inactive_6m",
        inactive_days: null,
        min_spend_minor: 1000,
        min_orders: 1,
      },
    } as const;
    expect(isCreateMarketingCampaignRequest(base)).toBe(true);
    expect(
      isCreateMarketingCampaignRequest({
        ...base,
        audience_filter: { ...base.audience_filter, min_spend_minor: 0, min_orders: 0 },
      }),
    ).toBe(true);
    expect(
      isCreateMarketingCampaignRequest({
        ...base,
        audience_filter: {
          ...base.audience_filter,
          segment: "all",
          min_spend_minor: 0,
          min_orders: 0,
        },
      }),
    ).toBe(false);
    expect(isCreateMarketingCampaignRequest({ ...base, customer_ids: ["customer-1"] })).toBe(false);
    expect(
      isPatchMarketingCampaignRequest({
        audience_filter: {
          segment: "inactive_custom",
          inactive_days: 90,
          min_spend_minor: 0,
          min_orders: 0,
        },
      }),
    ).toBe(true);
  });

  it("mantiene la API versionada", () => {
    expect(API_V1_PREFIX).toBe("/api/v1");
    expect(HEALTH_ENDPOINT).toBe("/api/v1/health");
  });

  it("valida requests y responses completas de cotizaciones USD", () => {
    const item = {
      id: "item-1",
      quote_id: "quote-1",
      sort_order: 0,
      product_id: "product-1",
      product_variant_id: "variant-1",
      category_name_snapshot: "Carteleras",
      product_name_snapshot: "Cartelera",
      variant_name_snapshot: "Grande",
      description_snapshot: "Descripcion",
      quantity: 2,
      listed_unit_price_minor: 1200,
      applied_unit_price_minor: 1200,
      quantity_discount_per_unit_minor: 50,
      manual_line_discount_minor: 20,
      gross_minor: 2400,
      quantity_discount_total_minor: 100,
      manual_line_discount_total_minor: 20,
      allocated_general_discount_minor: 100,
      taxable_minor: 2180,
      tax_minor: 348,
      line_total_minor: 2528,
      is_custom: false,
      created_at: "2026-08-22T00:00:00.000Z",
    } as const;
    const summary = {
      id: "quote-1",
      document_number: "00001",
      status: "open",
      currency: "USD",
      business_date: "2026-08-22",
      items_subtotal_minor: 2280,
      general_discount_minor: 100,
      tax_minor: 348,
      total_minor: 2528,
      revision: 1,
      created_by: "owner",
      updated_by: "owner",
      created_at: "2026-08-22T00:00:00.000Z",
      updated_at: "2026-08-22T00:00:00.000Z",
      item_count: 1,
    } as const;
    const quote = {
      ...summary,
      expires_at: null,
      customer_id: "customer-1",
      customer_name_snapshot: "Cliente",
      contact_phone_snapshot: "+584121234567",
      contact_email_snapshot: "cliente@example.com",
      document_snapshot: "12345678",
      address_snapshot: "Calle 1",
      tax_enabled: true,
      tax_rate_basis_points: 1600,
      payment_terms_snapshot: null,
      delivery_terms_snapshot: null,
      conditions_snapshot: null,
      notes: null,
      converted_order_id: null,
      closed_at: null,
      close_reason: null,
      items: [item],
    } as const;
    const create = {
      currency: "USD",
      business_date: "2026-08-22",
      customer_id: "customer-1",
      general_discount_minor: 100,
      tax_enabled: true,
      tax_rate_basis_points: 1600,
      items: [
        {
          sort_order: 0,
          product_id: "product-1",
          product_variant_id: "variant-1",
          quantity: 2,
          quantity_discount_per_unit_minor: 9999,
          manual_line_discount_minor: 20,
          is_custom: false,
        },
      ],
    };

    expect(isCreateQuoteRequest(create)).toBe(true);
    expect(isPatchQuoteRequest(create)).toBe(true);
    expect(isQuoteListResponse({ quotes: [summary], request_id: "r" })).toBe(true);
    expect(isQuoteResponse({ quote, request_id: "r" })).toBe(true);
    expect(QUOTES_ENDPOINT).toBe("/api/v1/quotes");
    expect(quoteEndpoint("quote / 1")).toBe("/api/v1/quotes/quote%20%2F%201");
    expect(quoteActionEndpoint("quote-1", "close")).toBe("/api/v1/quotes/quote-1/close");
    expect(quoteActionEndpoint("quote-1", "renumber")).toBe("/api/v1/quotes/quote-1/renumber");
    expect(isRenumberQuoteRequest({ new_number: 151, reason: "Corrección del consecutivo" })).toBe(
      true,
    );
    expect(isRenumberQuoteRequest({ new_number: 0, reason: "Corrección" })).toBe(false);
    expect(isRenumberQuoteRequest({ new_number: 151, reason: "   " })).toBe(false);
    expect(isRenumberQuoteRequest({ new_number: 151, reason: "Corrección", extra: true })).toBe(
      false,
    );
    expect(isCreateQuoteRequest({ ...create, business_date: "2026-02-30" })).toBe(false);
    expect(isCreateQuoteRequest({ ...create, general_discount_minor: -1 })).toBe(false);
    expect(isCreateQuoteRequest({ ...create, tax_rate_basis_points: 10_001 })).toBe(false);
    expect(
      isCreateQuoteRequest({
        ...create,
        items: [
          { ...create.items[0], sort_order: 0 },
          { ...create.items[0], sort_order: 0 },
        ],
      }),
    ).toBe(false);
    expect(isCreateQuoteRequest({ ...create, unknown: true })).toBe(false);
    expect(
      isCreateQuoteRequest({
        ...create,
        customer_id: null,
        customer_name_snapshot: null,
        contact_email_snapshot: null,
        contact_phone_snapshot: null,
      }),
    ).toBe(true);
    expect(
      isCreateQuoteRequest({
        ...create,
        customer_id: null,
        customer_name_snapshot: null,
        contact_phone_snapshot: "+584121234567",
      }),
    ).toBe(false);
    expect(
      isCreateQuoteRequest({
        ...create,
        customer_id: null,
        customer_name_snapshot: "Contacto temporal",
        contact_email_snapshot: "correo-invalido",
      }),
    ).toBe(false);
    expect(
      isCreateQuoteRequest({
        ...create,
        items: [{ sort_order: 0, quantity: 1, is_custom: true, product_id: "product-1" }],
      }),
    ).toBe(false);
    expect(
      isCreateQuoteRequest({
        ...create,
        customer_id: null,
        customer_name_snapshot: "Cliente",
        contact_phone_snapshot: "+584121234567",
        items: [
          {
            sort_order: 0,
            quantity: 1,
            is_custom: true,
            product_id: null,
            product_variant_id: null,
            category_name_snapshot: "Categoria",
            product_name_snapshot: "Personalizado",
            listed_unit_price_minor: 100,
          },
        ],
      }),
    ).toBe(true);
    expect(isQuoteResponse({ quote: { ...quote, expires_at: undefined }, request_id: "r" })).toBe(
      false,
    );
    expect(isQuoteResponse({ quote: { ...quote, items: [] }, request_id: "r" })).toBe(false);
  });

  it("expone rutas y envelopes estrictos de campañas", () => {
    expect(MARKETING_CAMPAIGNS_ENDPOINT).toBe("/api/v1/marketing/campaigns");
    expect(marketingCampaignEndpoint("campaign / 1")).toBe(
      "/api/v1/marketing/campaigns/campaign%20%2F%201",
    );
    const summary = {
      id: "campaign-1",
      name: "Reactivación",
      subject: "Novedades",
      channel: "email",
      status: "draft",
      selection: "all",
      recipient_count: 1,
      revision: 1,
      created_by: "owner",
      updated_by: "owner",
      created_at: "2026-08-20T00:00:00.000Z",
      updated_at: "2026-08-20T00:00:00.000Z",
    } as const;
    const recipient = {
      campaign_id: "campaign-1",
      customer_id: "customer-1",
      name_snapshot: "Carlos",
      email_snapshot: "carlos@example.com",
      status: "draft",
      error: null,
    } as const;
    const campaign = {
      ...summary,
      message: "Hola",
      recipients: [recipient],
    } as const;
    expect(isMarketingCampaignListResponse({ campaigns: [summary], request_id: "r" })).toBe(true);
    expect(isMarketingCampaignResponse({ campaign, request_id: "r" })).toBe(true);
    expect(
      isMarketingCampaignListResponse({
        campaigns: [{ ...summary, recipient_count: -1 }],
        request_id: "r",
      }),
    ).toBe(false);
    expect(
      isMarketingCampaignResponse({ campaign: { ...campaign, recipients: [] }, request_id: "r" }),
    ).toBe(false);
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

  it("normaliza slugs de producto y valida requests con ceros y limites", () => {
    expect(normalizeProductSlug("  Cartelera 14 Bolsillos  ")).toBe("cartelera-14-bolsillos");
    expect(normalizeProductKeyword("  Reparación   de  Cubos ")).toBe("reparacion de cubos");
    expect(
      isCreateProductRequest({
        name: "Reparacion Cubos",
        category_id: "category-1",
        base_price_minor_usd: 0,
        lead_time_basis: "calendar_days",
        web_available_quantity: 0,
        variants: [{ sort_order: 1, name: "Pega", price_minor_usd: 0 }],
        quantity_discounts: [{ sort_order: 1, minimum_quantity: 10, amount_off_minor_usd: 0 }],
        keywords: ["Reparación", "Cubos acrílicos"],
      }),
    ).toBe(true);
    expect(
      isCreateProductRequest({
        name: " ",
        category_id: "category-1",
        base_price_minor_usd: 0,
      }),
    ).toBe(false);
    expect(
      isCreateProductRequest({
        name: "X",
        category_id: "category-1",
        base_price_minor_usd: -1,
      }),
    ).toBe(false);
    expect(
      isCreateProductRequest({
        name: "X",
        category_id: "category-1",
        base_price_minor_usd: 0,
        variants: [{ sort_order: 1, name: "", price_minor_usd: 0 }],
      }),
    ).toBe(false);
    expect(
      isCreateProductRequest({
        name: "X",
        category_id: "category-1",
        base_price_minor_usd: 0,
        quantity_discounts: [{ sort_order: 1, minimum_quantity: 0, amount_off_minor_usd: 0 }],
      }),
    ).toBe(false);
    expect(
      isPatchProductRequest({
        name: "Renombrado",
        base_price_minor_usd: 900,
        description: null,
        is_web_visible: true,
      }),
    ).toBe(true);
    expect(isPatchProductRequest({ unexpected: true })).toBe(false);
    expect(
      isCreateProductRequest({
        name: "X",
        category_id: "category-1",
        base_price_minor_usd: 0,
        keywords: [""],
      }),
    ).toBe(false);
    expect(isPatchProductRequest({ keywords: ["x".repeat(201)] })).toBe(false);
    expect(isPatchProductRequest({ keywords: ["Árbol", " arbol "] })).toBe(false);
  });

  it("expone consulta y respuesta paginada estricta de productos", () => {
    expect(PRODUCTS_ENDPOINT).toBe("/api/v1/products");
    expect(productEndpoint("product / 1")).toBe("/api/v1/products/product%20%2F%201");
    expect(
      parseProductListQuery(
        new URLSearchParams(
          "q=%20Cartelera%20&category_id=cat-1&is_active=false&limit=10&offset=20",
        ),
      ),
    ).toEqual({
      q: "Cartelera",
      category_id: "cat-1",
      is_active: false,
      is_web_visible: undefined,
      limit: 10,
      offset: 20,
    });
    expect(parseProductListQuery(new URLSearchParams("unknown=x"))).toBeUndefined();
    expect(parseProductListQuery(new URLSearchParams("is_active=yes"))).toBeUndefined();
    expect(parseProductListQuery(new URLSearchParams("limit=10&limit=20"))).toBeUndefined();
    expect(
      parseProductListQuery(new URLSearchParams("web_availability=made_to_order&limit=5")),
    ).toEqual({
      q: undefined,
      category_id: undefined,
      is_active: undefined,
      is_web_visible: undefined,
      web_availability: "made_to_order",
      limit: 5,
      offset: 0,
    });
    expect(parseProductListQuery(new URLSearchParams("web_availability=available"))).toMatchObject({
      web_availability: "available",
    });
    expect(parseProductListQuery(new URLSearchParams("web_availability=stock"))).toBeUndefined();
    expect(parseProductListQuery(new URLSearchParams("web_availability="))).toBeDefined();

    const summary = {
      id: "product-1",
      category_id: "category-1",
      name: "Cartelera",
      slug: "cartelera",
      base_price_minor_usd: 0,
      is_active: true,
      is_web_visible: false,
      web_available_quantity: 0,
      revision: 1,
      created_at: "2026-08-20T00:00:00.000Z",
      updated_at: "2026-08-20T00:00:00.000Z",
      variant_count: 0,
      cover_media: {
        media_id: "media-1",
        alt_text: "Portada",
        width: 1200,
        height: 900,
      },
    };
    expect(
      isProductListResponse({
        products: [summary],
        total: 1,
        limit: 50,
        offset: 0,
        request_id: "r",
      }),
    ).toBe(true);
    expect(
      isProductCoverSummary({
        media_id: "media-1",
        alt_text: null,
        width: 1,
        height: 1,
      }),
    ).toBe(true);
    expect(
      isProductListResponse({
        products: [{ ...summary, cover_media: { ...summary.cover_media, media_id: "" } }],
        total: 1,
        limit: 50,
        offset: 0,
        request_id: "r",
      }),
    ).toBe(false);
    expect(
      isProductListResponse({
        products: [{ ...summary, base_price_minor_usd: -1 }],
        total: 1,
        limit: 50,
        offset: 0,
        request_id: "r",
      }),
    ).toBe(false);
    expect(
      isProductListResponse({
        products: [summary],
        total: 1,
        limit: 50,
        offset: 0,
        request_id: "r",
        unexpected: true,
      }),
    ).toBe(false);
  });

  it("valida respuestas de producto con variantes y ofertas completas", () => {
    const product = {
      id: "product-1",
      legacy_id: 5,
      category_id: "category-1",
      name: "Cartelera",
      slug: "cartelera",
      description: null,
      base_price_minor_usd: 0,
      lead_time_min_days: null,
      lead_time_max_days: null,
      lead_time_basis: "unspecified",
      lead_time_note: null,
      is_active: true,
      is_web_visible: false,
      web_available_quantity: 0,
      revision: 1,
      created_at: "2026-08-20T00:00:00.000Z",
      updated_at: "2026-08-20T00:00:00.000Z",
      variants: [
        {
          id: "variant-1",
          product_id: "product-1",
          sort_order: 0,
          name: "Pega",
          price_minor_usd: 0,
          measurements_text: null,
          acrylic_thickness_mm: 3,
          acrylic_color: "Transparente",
          is_active: true,
        },
      ],
      quantity_discounts: [
        {
          id: "discount-1",
          product_id: "product-1",
          sort_order: 1,
          minimum_quantity: 10,
          amount_off_minor_usd: 20,
          is_active: true,
        },
      ],
      keywords: [
        {
          product_id: "product-1",
          sort_order: 1,
          value: "Reparación",
          normalized_value: "reparacion",
        },
      ],
    };

    expect(isProduct(product)).toBe(true);
    expect(isProductResponse({ product, request_id: "r" })).toBe(true);
    expect(isProduct({ ...product, base_price_minor_usd: -1 })).toBe(false);
    expect(
      isProduct({ ...product, variants: [{ ...product.variants[0], price_minor_usd: -1 }] }),
    ).toBe(false);
    expect(
      isProduct({
        ...product,
        quantity_discounts: [{ ...product.quantity_discounts[0], minimum_quantity: 0 }],
      }),
    ).toBe(false);
    expect(
      isProduct({
        ...product,
        variants: [{ ...product.variants[0], revision: 1 }],
      }),
    ).toBe(false);
    expect(
      isProduct({
        ...product,
        quantity_discounts: [{ ...product.quantity_discounts[0], updated_at: "now" }],
      }),
    ).toBe(false);
    expect(
      isProduct({
        ...product,
        keywords: [
          product.keywords[0],
          {
            ...product.keywords[0],
            sort_order: 2,
            value: " reparacion ",
            normalized_value: "reparacion",
          },
        ],
      }),
    ).toBe(false);
    expect(isProduct({ ...product, unexpected: true })).toBe(false);
  });

  it("acepta espesores de variante en milimetros con hasta tres decimales", () => {
    const input = {
      name: "Cartelera",
      category_id: "category-1",
      base_price_minor_usd: 1000,
      variants: [
        { sort_order: 1, name: "2.7 mm", price_minor_usd: 100, acrylic_thickness_mm: 2.7 },
      ],
    };

    expect(isCreateProductRequest(input)).toBe(true);
    expect(
      isCreateProductRequest({
        ...input,
        variants: [{ ...input.variants[0], acrylic_thickness_mm: 2.7001 }],
      }),
    ).toBe(false);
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

  it("valida metadatos de medios sin permitir checksum o dimensiones invalidas", () => {
    const request = {
      product_id: "product-1",
      r2_key: "products/product-1/media-1.webp",
      bucket_scope: "staging",
      mime_type: "image/webp",
      size_bytes: 1024,
      width: 800,
      height: 600,
      checksum_sha256: "a".repeat(64),
      original_filename: "original.webp",
      alt_text: "Cartelera",
    };
    const mediaObject = {
      id: "media-1",
      r2_key: request.r2_key,
      bucket_scope: request.bucket_scope,
      mime_type: request.mime_type,
      size_bytes: request.size_bytes,
      width: request.width,
      height: request.height,
      checksum_sha256: request.checksum_sha256,
      original_filename: request.original_filename,
      status: "ready",
      created_by: "owner",
      created_at: "2026-08-20T00:00:00.000Z",
      updated_at: "2026-08-20T00:00:00.000Z",
      deleted_at: null,
    };
    const media = {
      product_id: "product-1",
      media_id: "media-1",
      sort_order: 0,
      is_cover: true,
      alt_text: "Cartelera",
      media: mediaObject,
    };

    expect(isAttachProductMediaRequest(request)).toBe(true);
    expect(isMediaObject(mediaObject)).toBe(true);
    expect(isProductMedia(media)).toBe(true);
    expect(isProductMediaListResponse({ media: [media], request_id: "r" })).toBe(true);
    expect(productMediaEndpoint("product-1")).toBe(`${PRODUCTS_ENDPOINT}/product-1/media`);
    expect(productMediaOrderEndpoint("product-1")).toBe(
      `${PRODUCTS_ENDPOINT}/product-1/media/order`,
    );
    expect(productMediaItemEndpoint("product-1", "media-1")).toBe(
      `${PRODUCTS_ENDPOINT}/product-1/media/media-1`,
    );
    expect(productMediaCoverEndpoint("product-1", "media-1")).toBe(
      `${PRODUCTS_ENDPOINT}/product-1/media/media-1/cover`,
    );
    expect(productMediaContentEndpoint("product / 1", "media / 1")).toBe(
      `${PRODUCTS_ENDPOINT}/product%20%2F%201/media/media%20%2F%201/content`,
    );
    expect(websiteBannerMediaEndpoint("banner / 1")).toBe(
      "/api/v1/web/banners/banner%20%2F%201/media",
    );
    expect(websiteBannerMediaItemEndpoint("banner / 1", "media / 1")).toBe(
      "/api/v1/web/banners/banner%20%2F%201/media/media%20%2F%201",
    );
    expect(websiteBannerMediaContentEndpoint("banner / 1", "media / 1")).toBe(
      "/api/v1/web/banners/banner%20%2F%201/media/media%20%2F%201/content",
    );
    expect(isReorderProductMediaRequest({ media_ids: ["media-1", "media-2"] })).toBe(true);
    expect(isReorderProductMediaRequest({ media_ids: ["media-1", "media-1"] })).toBe(false);
    expect(isReorderProductMediaRequest({ media_ids: ["media-1".repeat(100)] })).toBe(true);
    expect(isUpdateProductMediaRequest({ alt_text: "Vista frontal" })).toBe(true);
    expect(isUpdateProductMediaRequest({ alt_text: null })).toBe(true);
    expect(isUpdateProductMediaRequest({ alt_text: "x".repeat(1001) })).toBe(false);
    expect(isAttachProductMediaRequest({ ...request, checksum_sha256: "A".repeat(64) })).toBe(
      false,
    );
    expect(isAttachProductMediaRequest({ ...request, width: 0 })).toBe(false);
    expect(
      isMediaObject({ ...mediaObject, status: "ready", checksum_sha256: "f".repeat(63) }),
    ).toBe(false);
    expect(isProductMedia({ ...media, alt_text: "x".repeat(1001) })).toBe(false);
    expect(
      isMediaObject({ ...mediaObject, status: "ready", deleted_at: "2026-08-20T00:00:00.000Z" }),
    ).toBe(false);
    expect(isMediaObject({ ...mediaObject, status: "pending_delete", deleted_at: null })).toBe(
      false,
    );
    expect(
      isMediaObject({
        ...mediaObject,
        status: "delete_failed",
        deleted_at: "2026-08-20T00:00:00.000Z",
      }),
    ).toBe(true);
  });

  it("valida la respuesta de sesion autorizada", () => {
    expect(
      isSessionResponse({
        user: {
          id: "user-1",
          display_name: "owner@publiex.test",
          roles: ["owner_admin"],
          permissions: ["admin.access"],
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
    expect(customerInsightsEndpoint("customer / 1")).toBe(
      "/api/v1/customers/customer%20%2F%201/insights",
    );
  });

  it("valida el resumen calculado de la ficha del cliente", () => {
    const note = {
      id: "note-1",
      customer_id: "customer-1",
      text: "Confirmar medidas.",
      is_important: true,
      revision: 1,
      created_by: "owner",
      created_at: "2026-08-20T00:00:00.000Z",
      updated_at: "2026-08-20T00:00:00.000Z",
    };
    const insights = {
      units_purchased: 7,
      frequent_products: [{ product_name: "Porta tarjetas", units_purchased: 4, order_count: 2 }],
      important_note: note,
    };
    expect(isCustomerInsightsResponse({ insights, request_id: "request-1" })).toBe(true);
    expect(
      isCustomerInsightsResponse({
        insights: {
          ...insights,
          frequent_products: [
            ...insights.frequent_products,
            ...insights.frequent_products,
            ...insights.frequent_products,
            ...insights.frequent_products,
            ...insights.frequent_products,
            ...insights.frequent_products,
          ],
        },
        request_id: "request-1",
      }),
    ).toBe(false);
    expect(
      isCustomerInsightsResponse({
        insights: {
          ...insights,
          frequent_products: [{ ...insights.frequent_products[0], order_count: 0 }],
        },
        request_id: "request-1",
      }),
    ).toBe(false);
    expect(isCustomerInsightsResponse({ insights, request_id: "request-1", extra: true })).toBe(
      false,
    );
  });

  it("normaliza y valida la consulta paginada de clientes", () => {
    expect(parseCustomerListQuery(new URLSearchParams("q=%20Ana%20&limit=10&offset=20"))).toEqual({
      q: "Ana",
      type: undefined,
      limit: 10,
      offset: 20,
    });
    expect(
      parseCustomerListQuery(
        new URLSearchParams("balance=positive&inactive_months=6&min_spend_minor=1250&min_orders=2"),
      ),
    ).toEqual({
      q: undefined,
      type: undefined,
      balance: "positive",
      inactive_months: 6,
      min_spend_minor: 1250,
      min_orders: 2,
      limit: 50,
      offset: 0,
    });
    expect(parseCustomerListQuery(new URLSearchParams("inactive_before=2026-02-28"))).toMatchObject(
      { inactive_before: "2026-02-28", limit: 50, offset: 0 },
    );
    expect(parseCustomerListQuery(new URLSearchParams("inactive_months=4"))).toBeUndefined();
    expect(
      parseCustomerListQuery(new URLSearchParams("inactive_months=6&inactive_before=2026-02-28")),
    ).toBeUndefined();
    expect(parseCustomerListQuery(new URLSearchParams("unknown=value"))).toBeUndefined();
    expect(
      parseCustomerListQuery(new URLSearchParams("min_orders=1&min_orders=2")),
    ).toBeUndefined();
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
      order_count: 2,
      total_spend_minor: 4500,
      balance_minor: 1200,
      last_purchase_date: "2025-12-20",
      revision: 1,
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
    };
    const fullCustomer = {
      id: customer.id,
      type: customer.type,
      name: customer.name,
      legal_name: customer.legal_name,
      trade_name: customer.trade_name,
      phone: customer.phone,
      revision: customer.revision,
      created_at: customer.created_at,
      updated_at: customer.updated_at,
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
      order_count: 2,
      total_spend_minor: 4500,
      balance_minor: 1200,
      last_purchase_date: "2025-12-20",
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
      isCustomerListResponse({
        customers: [{ ...summary, last_purchase_date: "2026-02-30" }],
        total: 1,
        limit: 50,
        offset: 0,
        request_id: "r",
      }),
    ).toBe(false);
    expect(
      isCustomerResponse({
        customer: {
          id: summary.id,
          type: summary.type,
          name: summary.name,
          legal_name: summary.legal_name,
          trade_name: summary.trade_name,
          phone: summary.phone,
          revision: summary.revision,
          created_at: summary.created_at,
          updated_at: summary.updated_at,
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

  it("valida contratos estrictos de pedidos y sus acciones", () => {
    expect(ORDERS_ENDPOINT).toBe("/api/v1/orders");
    expect(orderEndpoint("order/1")).toBe("/api/v1/orders/order%2F1");
    expect(orderActionEndpoint("o/1", "status")).toBe("/api/v1/orders/o%2F1/status");
    expect(orderActionEndpoint("o/1", "cut-requested")).toBe("/api/v1/orders/o%2F1/cut-requested");
    expect(orderFromQuoteEndpoint("q/1")).toBe("/api/v1/orders/from-quote/q%2F1");

    const item = {
      sort_order: 0,
      category_name_snapshot: "Carteles",
      product_name_snapshot: "Personalizado",
      quantity: 2,
      listed_unit_price_minor: 100,
      applied_unit_price_minor: 100,
      is_custom: true,
    };
    const request = {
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
      items: [item],
    };
    expect(isCreateOrderRequest(request)).toBe(true);
    expect(
      isCreateOrderRequest({
        ...request,
        contact_phone_snapshot: null,
        contact_email_snapshot: null,
      }),
    ).toBe(true);
    expect(isPatchOrderRequest({ ...request, unexpected: true })).toBe(false);
    expect(isSetOrderStatusRequest({ status: "done" })).toBe(true);
    expect(isSetOrderStatusRequest({ status: "converted" })).toBe(false);
    expect(isSetOrderCutRequestedRequest({ requested: true })).toBe(true);
    expect(isSetOrderCutRequestedRequest({ requested: "yes" })).toBe(false);

    const persistedItem = {
      id: "item-1",
      order_id: "order-1",
      sort_order: 0,
      product_id: null,
      product_variant_id: null,
      category_name_snapshot: "Carteles",
      product_name_snapshot: "Personalizado",
      variant_name_snapshot: null,
      description_snapshot: null,
      quantity: 2,
      listed_unit_price_minor: 100,
      applied_unit_price_minor: 100,
      quantity_discount_per_unit_minor: 0,
      manual_line_discount_minor: 0,
      gross_minor: 200,
      quantity_discount_total_minor: 0,
      manual_line_discount_total_minor: 0,
      allocated_general_discount_minor: 0,
      taxable_minor: 200,
      tax_minor: 0,
      line_total_minor: 200,
      is_custom: true,
      created_at: "2026-08-22T00:00:00.000Z",
    };
    const summary = {
      id: "order-1",
      document_number: "PED-00001",
      source_quote_id: null,
      status: "pending",
      cut_requested: true,
      currency: "USD",
      business_date: "2026-08-22",
      items_subtotal_minor: 200,
      general_discount_minor: 0,
      tax_minor: 0,
      total_minor: 200,
      paid_minor: 0,
      balance_minor: 200,
      revision: 1,
      created_by: "actor",
      updated_by: "actor",
      created_at: "2026-08-22T00:00:00.000Z",
      updated_at: "2026-08-22T00:00:00.000Z",
      item_count: 1,
    };
    const order = {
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
      items: [persistedItem],
    };
    expect(isOrderResponse({ order, request_id: "r" })).toBe(true);
    expect(
      isOrderResponse({
        order: { ...order, contact_phone_snapshot: null, contact_email_snapshot: null },
        request_id: "r",
      }),
    ).toBe(true);
    expect(isOrderResponse({ order: { ...order, items: [] }, request_id: "r" })).toBe(false);
    expect(isOrderListResponse({ orders: [summary], request_id: "r" })).toBe(true);
    expect(
      isOrderListResponse({
        orders: [{ ...summary, customer_name_snapshot: "PII" }],
        request_id: "r",
      }),
    ).toBe(true);
    expect(
      isOrderListResponse({
        orders: [{ ...summary, customer_name_snapshot: " " }],
        request_id: "r",
      }),
    ).toBe(false);
  });
});
