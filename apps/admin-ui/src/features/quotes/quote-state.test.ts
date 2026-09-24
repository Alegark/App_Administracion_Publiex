import { describe, expect, it } from "vitest";

import type { QuoteSummary } from "@publiex/api-contract";

import {
  buildQuoteRequest,
  createEmptyDraft,
  decimalToMinor,
  draftFromQuote,
  estimateQuoteTotals,
  formatMinor,
  formatPriceMinor,
  filterQuoteSummaries,
  isQuoteStale,
  isLatestRequest,
  validateQuoteDraft,
  type QuoteEditorDraft,
} from "./quote-state";
import type { Quote } from "@publiex/api-contract";

const summary = (status: QuoteSummary["status"], business_date: string): QuoteSummary => ({
  id: `${status}-${business_date}`,
  document_number: "00001",
  status,
  currency: "USD",
  business_date,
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
});

const draft: QuoteEditorDraft = {
  currency: "USD",
  businessDate: "2026-08-22",
  expiresAt: "",
  customerMode: "temporary",
  customerId: null,
  customerName: "Cliente",
  phone: "+584121234567",
  email: "",
  document: "",
  address: "",
  paymentTerms: "",
  deliveryTerms: "",
  conditions: "",
  notes: "",
  generalDiscount: "1.25",
  taxEnabled: true,
  taxRateBasisPoints: "1600",
  items: [
    {
      sortOrder: 0,
      productId: null,
      variantId: null,
      categoryName: "Personalizado",
      productName: "Letrero",
      variantName: "",
      description: "",
      quantity: "2",
      listedPrice: "10.00",
      appliedPrice: "9.50",
      manualDiscount: "0.50",
      custom: true,
      quantityDiscountTiers: [],
      quantityDiscountPerUnitMinor: 0,
    },
  ],
};

describe("quote state helpers", () => {
  it("solo acepta la respuesta de la selección más reciente", () => {
    expect(isLatestRequest(2, 2)).toBe(true);
    expect(isLatestRequest(1, 2)).toBe(false);
  });

  it("estima con descuento manual total de línea, cap general e IVA sobre taxable", () => {
    const result = estimateQuoteTotals({
      ...draft,
      generalDiscount: "2.00",
      taxEnabled: true,
      taxRateBasisPoints: "1600",
      items: [{ ...draft.items[0]!, quantity: "2", appliedPrice: "10.00", manualDiscount: "3.00" }],
    });
    expect(result).toEqual({ subtotal: 17_00, generalDiscount: 2_00, tax: 2_40, total: 17_40 });
  });

  it("estima con descuento por cantidad alineado a calculateQuote del dominio", () => {
    const result = estimateQuoteTotals({
      ...draft,
      generalDiscount: "0.00",
      taxEnabled: false,
      taxRateBasisPoints: "0",
      items: [
        {
          ...draft.items[0]!,
          quantity: "10",
          appliedPrice: "10.00",
          listedPrice: "10.00",
          manualDiscount: "0.00",
          custom: false,
          quantityDiscountTiers: [
            { minimum_quantity: 5, amount_off_minor_usd: 50, is_active: true },
            { minimum_quantity: 10, amount_off_minor_usd: 150, is_active: true },
          ],
          quantityDiscountPerUnitMinor: 0,
        },
      ],
    });
    // 10 × ($10.00 − $1.50) = $85.00
    expect(result).toEqual({ subtotal: 85_00, generalDiscount: 0, tax: 0, total: 85_00 });
  });

  it("elige el tramo vigente más alto y ignora inactivos", () => {
    const result = estimateQuoteTotals({
      ...draft,
      generalDiscount: "0.00",
      taxEnabled: false,
      items: [
        {
          ...draft.items[0]!,
          quantity: "8",
          appliedPrice: "10.00",
          manualDiscount: "0.00",
          quantityDiscountTiers: [
            { minimum_quantity: 5, amount_off_minor_usd: 100, is_active: true },
            { minimum_quantity: 10, amount_off_minor_usd: 250, is_active: true },
            { minimum_quantity: 8, amount_off_minor_usd: 999, is_active: false },
          ],
          quantityDiscountPerUnitMinor: 0,
        },
      ],
    });
    // 8 × ($10.00 − $1.00) = $72.00
    expect(result).toEqual({ subtotal: 72_00, generalDiscount: 0, tax: 0, total: 72_00 });
  });

  it("no lanza durante preview con importes incompletos o inválidos", () => {
    expect(() =>
      estimateQuoteTotals({
        ...draft,
        generalDiscount: "1.",
        items: [{ ...draft.items[0]!, appliedPrice: "1.001", manualDiscount: "" }],
      }),
    ).not.toThrow();
    expect(
      estimateQuoteTotals({
        ...draft,
        generalDiscount: "1.",
        items: [{ ...draft.items[0]!, appliedPrice: "1.001", manualDiscount: "" }],
      }),
    ).toEqual({ subtotal: 0, generalDiscount: 0, tax: 0, total: 0 });
  });

  it("distingue precio gratis de importes monetarios en cero", () => {
    expect(formatMinor(0)).toBe("$0.00");
    expect(formatMinor(0, { zeroLabel: "free" })).toBe("Gratis");
    expect(formatMinor(1250)).toBe("$12.50");
    expect(formatPriceMinor(0)).toBe("Gratis");
  });

  it("crea draft vacío y valida quantity/tasa IVA antes del request", () => {
    const empty = createEmptyDraft();
    expect(empty.currency).toBe("USD");
    expect(empty.items).toEqual([]);
    expect(
      validateQuoteDraft({ ...empty, items: [{ ...draft.items[0]!, quantity: "0" }] }),
    ).toContain("Cada producto debe tener cantidad de al menos 1.");
    expect(
      validateQuoteDraft({ ...empty, taxEnabled: true, taxRateBasisPoints: "10001" }),
    ).toContain("La tasa de IVA debe estar entre 0% y 100%.");
    expect(validateQuoteDraft({ ...empty, items: [draft.items[0]!] })).toEqual([]);
    expect(
      validateQuoteDraft({ ...empty, customerMode: "temporary", items: [draft.items[0]!] }),
    ).toContain("El nombre del contacto temporal es obligatorio.");
  });

  it("convierte decimales USD a enteros menores sin floats", () => {
    expect(decimalToMinor("10.05")).toBe(1005);
    expect(decimalToMinor("0")).toBe(0);
    expect(() => decimalToMinor("1.001")).toThrow();
  });

  it("filtra estados y marca abiertas con tres días o más", () => {
    const quotes = [
      summary("open", "2026-08-22"),
      summary("closed", "2026-08-18"),
      summary("open", "2026-08-18"),
    ];
    expect(filterQuoteSummaries(quotes, "open")).toHaveLength(2);
    expect(filterQuoteSummaries(quotes, "all")).toHaveLength(3);
    expect(isQuoteStale(quotes[2]!, "2026-08-22")).toBe(true);
  });

  it("construye payload USD exacto y conserva custom sin IDs", () => {
    expect(buildQuoteRequest(draft)).toEqual({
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
      general_discount_minor: 125,
      tax_enabled: true,
      tax_rate_basis_points: 1600,
      items: [
        {
          sort_order: 0,
          product_id: null,
          product_variant_id: null,
          category_name_snapshot: "Personalizado",
          product_name_snapshot: "Letrero",
          variant_name_snapshot: null,
          description_snapshot: null,
          quantity: 2,
          listed_unit_price_minor: 1000,
          applied_unit_price_minor: 950,
          manual_line_discount_minor: 50,
          is_custom: true,
        },
      ],
    });
  });

  it("limpia toda identidad al construir payload sin cliente", () => {
    expect(
      buildQuoteRequest({
        ...draft,
        customerMode: "none",
        customerId: null,
        customerName: "No debe persistir",
        phone: "+584121234567",
        email: "cliente@example.com",
        document: "V-1",
        address: "Calle 1",
      }),
    ).toMatchObject({
      customer_id: null,
      customer_name_snapshot: null,
      contact_phone_snapshot: null,
      contact_email_snapshot: null,
      document_snapshot: null,
      address_snapshot: null,
    });
  });

  it("precarga todos los snapshots de una cotización", () => {
    const quote = {
      id: "q-1",
      document_number: "00001",
      status: "open",
      currency: "USD",
      business_date: "2026-08-22",
      items_subtotal_minor: 1000,
      general_discount_minor: 50,
      tax_minor: 0,
      total_minor: 950,
      revision: 2,
      created_by: "owner",
      updated_by: "owner",
      created_at: "2026-08-22T00:00:00.000Z",
      updated_at: "2026-08-22T00:00:00.000Z",
      item_count: 1,
      expires_at: "2026-09-01",
      customer_id: "customer-1",
      customer_name_snapshot: "Cliente",
      contact_phone_snapshot: "+584121234567",
      contact_email_snapshot: "cliente@example.com",
      document_snapshot: "V-1",
      address_snapshot: "Calle 1",
      tax_enabled: false,
      tax_rate_basis_points: 0,
      payment_terms_snapshot: "Contado",
      delivery_terms_snapshot: "Retiro",
      conditions_snapshot: "Condiciones",
      notes: "Notas",
      converted_order_id: null,
      closed_at: null,
      close_reason: null,
      items: [
        {
          id: "item-1",
          quote_id: "q-1",
          sort_order: 0,
          product_id: "product-1",
          product_variant_id: null,
          category_name_snapshot: "Carteleras",
          product_name_snapshot: "Cartelera",
          variant_name_snapshot: null,
          description_snapshot: null,
          quantity: 1,
          listed_unit_price_minor: 1000,
          applied_unit_price_minor: 1000,
          quantity_discount_per_unit_minor: 0,
          manual_line_discount_minor: 50,
          gross_minor: 1000,
          quantity_discount_total_minor: 0,
          manual_line_discount_total_minor: 50,
          allocated_general_discount_minor: 0,
          taxable_minor: 950,
          tax_minor: 0,
          line_total_minor: 950,
          is_custom: false,
          created_at: "2026-08-22T00:00:00.000Z",
        },
      ],
    } satisfies Quote;
    expect(draftFromQuote(quote).customerName).toBe("Cliente");
    expect(draftFromQuote(quote).items[0]?.productId).toBe("product-1");
    expect(draftFromQuote(quote).items[0]?.listedPrice).toBe("10.00");
  });
});
