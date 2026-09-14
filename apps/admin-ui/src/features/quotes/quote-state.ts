import type { CreateQuoteRequest, Quote, QuoteStatus, QuoteSummary } from "@publiex/api-contract";

import {
  commercialIdentityFromSnapshot,
  type CommercialIdentityMode,
} from "../customers/commercial-identity";

export type QuoteFilter = QuoteStatus | "all" | "web_pending";

export function isWebPendingReview(
  quote: Pick<QuoteSummary, "status" | "source" | "customer_name_snapshot">,
): boolean {
  return quote.status === "open" && quote.source === "web" && !quote.customer_name_snapshot?.trim();
}

export function isLatestRequest(requestId: number, latestRequestId: number): boolean {
  return requestId === latestRequestId;
}

export interface QuoteEditorLineDraft {
  sortOrder: number;
  productId: string | null;
  variantId: string | null;
  categoryName: string;
  productName: string;
  variantName: string;
  description: string;
  quantity: string;
  listedPrice: string;
  appliedPrice: string;
  manualDiscount: string;
  custom: boolean;
}

export interface QuoteEditorDraft {
  currency: "USD";
  businessDate: string;
  expiresAt: string;
  customerMode: CommercialIdentityMode;
  customerId: string | null;
  customerName: string;
  phone: string;
  email: string;
  document: string;
  address: string;
  paymentTerms: string;
  deliveryTerms: string;
  conditions: string;
  notes: string;
  generalDiscount: string;
  taxEnabled: boolean;
  taxRateBasisPoints: string;
  items: QuoteEditorLineDraft[];
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function minorToDecimal(value: number): string {
  const whole = Math.floor(value / 100);
  const cents = value % 100;
  return `${whole}.${String(cents).padStart(2, "0")}`;
}

export function createEmptyDraft(): QuoteEditorDraft {
  return {
    currency: "USD",
    businessDate: today(),
    expiresAt: "",
    customerMode: "none",
    customerId: null,
    customerName: "",
    phone: "",
    email: "",
    document: "",
    address: "",
    paymentTerms: "",
    deliveryTerms: "",
    conditions: "",
    notes: "",
    generalDiscount: "0.00",
    taxEnabled: false,
    taxRateBasisPoints: "0",
    items: [],
  };
}

export function draftFromQuote(quote: Quote): QuoteEditorDraft {
  return {
    currency: "USD",
    businessDate: quote.business_date,
    expiresAt: quote.expires_at ?? "",
    customerMode: commercialIdentityFromSnapshot({
      customerId: quote.customer_id,
      customerName: quote.customer_name_snapshot,
      phone: quote.contact_phone_snapshot,
      email: quote.contact_email_snapshot,
      document: quote.document_snapshot,
      address: quote.address_snapshot,
    }).mode,
    customerId: quote.customer_id,
    customerName: quote.customer_name_snapshot ?? "",
    phone: quote.contact_phone_snapshot ?? "",
    email: quote.contact_email_snapshot ?? "",
    document: quote.document_snapshot ?? "",
    address: quote.address_snapshot ?? "",
    paymentTerms: quote.payment_terms_snapshot ?? "",
    deliveryTerms: quote.delivery_terms_snapshot ?? "",
    conditions: quote.conditions_snapshot ?? "",
    notes: quote.notes ?? "",
    generalDiscount: minorToDecimal(quote.general_discount_minor),
    taxEnabled: quote.tax_enabled,
    taxRateBasisPoints: String(quote.tax_rate_basis_points),
    items: quote.items.map((item) => ({
      sortOrder: item.sort_order,
      productId: item.product_id,
      variantId: item.product_variant_id,
      categoryName: item.category_name_snapshot,
      productName: item.product_name_snapshot,
      variantName: item.variant_name_snapshot ?? "",
      description: item.description_snapshot ?? "",
      quantity: String(item.quantity),
      listedPrice: minorToDecimal(item.listed_unit_price_minor),
      appliedPrice: minorToDecimal(item.applied_unit_price_minor),
      manualDiscount: minorToDecimal(item.manual_line_discount_minor),
      custom: item.is_custom,
    })),
  };
}

export function decimalToMinor(value: string): number {
  const normalized = value.trim().replace(",", ".");
  if (normalized === "") return 0;
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    throw new Error("El importe debe tener hasta dos decimales.");
  }
  const [whole = "0", fraction = ""] = normalized.split(".");
  const minor = Number(`${whole}${fraction.padEnd(2, "0")}`);
  if (!Number.isSafeInteger(minor)) throw new Error("El importe excede el rango permitido.");
  return minor;
}

export function formatMinor(
  value: number,
  options: { readonly zeroLabel?: "free" | "money" } = { zeroLabel: "money" },
): string {
  if (!Number.isSafeInteger(value) || value < 0) return "—";
  if (value === 0 && options.zeroLabel === "free") return "Gratis";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value / 100);
}

export function formatPriceMinor(value: number): string {
  return formatMinor(value, { zeroLabel: "free" });
}

export interface QuoteEstimate {
  readonly subtotal: number;
  readonly generalDiscount: number;
  readonly tax: number;
  readonly total: number;
}

function previewMinor(value: string): number {
  try {
    return decimalToMinor(value);
  } catch {
    return 0;
  }
}

export function estimateQuoteTotals(draft: QuoteEditorDraft): QuoteEstimate {
  const subtotal = draft.items.reduce((sum, item) => {
    const gross = previewMinor(item.appliedPrice) * (Number(item.quantity) || 0);
    const manual = Math.min(previewMinor(item.manualDiscount), gross);
    return sum + gross - manual;
  }, 0);
  const generalDiscount = Math.min(previewMinor(draft.generalDiscount), subtotal);
  const taxable = subtotal - generalDiscount;
  const taxRate = /^\d+$/.test(draft.taxRateBasisPoints.trim())
    ? Number(draft.taxRateBasisPoints)
    : 0;
  const tax = draft.taxEnabled ? Math.floor((taxable * taxRate) / 10_000) : 0;
  return { subtotal, generalDiscount, tax, total: taxable + tax };
}

function integer(value: string, minimum = 1): number {
  if (!/^\d+$/.test(value.trim())) throw new Error("El valor debe ser un entero positivo.");
  const result = Number(value);
  if (!Number.isSafeInteger(result) || result < minimum)
    throw new Error("El valor debe ser un entero positivo.");
  return result;
}

function optionalText(value: string): string | null {
  const normalized = value.trim();
  return normalized === "" ? null : normalized;
}

export function buildQuoteRequest(draft: QuoteEditorDraft): CreateQuoteRequest {
  const identity =
    draft.customerMode === "none"
      ? {
          customer_id: null,
          customer_name_snapshot: null,
          contact_phone_snapshot: null,
          contact_email_snapshot: null,
          document_snapshot: null,
          address_snapshot: null,
        }
      : {
          customer_id: draft.customerId,
          customer_name_snapshot: optionalText(draft.customerName),
          contact_phone_snapshot: optionalText(draft.phone),
          contact_email_snapshot: optionalText(draft.email),
          document_snapshot: optionalText(draft.document),
          address_snapshot: optionalText(draft.address),
        };
  return {
    currency: "USD",
    business_date: draft.businessDate,
    expires_at: draft.expiresAt.trim() === "" ? null : draft.expiresAt,
    ...identity,
    payment_terms_snapshot: optionalText(draft.paymentTerms),
    delivery_terms_snapshot: optionalText(draft.deliveryTerms),
    conditions_snapshot: optionalText(draft.conditions),
    notes: optionalText(draft.notes),
    general_discount_minor: decimalToMinor(draft.generalDiscount),
    tax_enabled: draft.taxEnabled,
    tax_rate_basis_points: (() => {
      const tax = integer(draft.taxRateBasisPoints || "0", 0);
      if (tax > 10_000) throw new Error("La tasa de IVA debe estar entre 0% y 100%.");
      return tax;
    })(),
    items: draft.items.map((item) => ({
      sort_order: item.sortOrder,
      product_id: item.custom ? null : item.productId,
      product_variant_id: item.custom ? null : item.variantId,
      category_name_snapshot: optionalText(item.categoryName),
      product_name_snapshot: optionalText(item.productName),
      variant_name_snapshot: optionalText(item.variantName),
      description_snapshot: optionalText(item.description),
      quantity: integer(item.quantity, 1),
      listed_unit_price_minor: decimalToMinor(item.listedPrice),
      applied_unit_price_minor: decimalToMinor(item.appliedPrice),
      manual_line_discount_minor: decimalToMinor(item.manualDiscount),
      is_custom: item.custom,
    })),
  };
}

export function validateQuoteDraft(draft: QuoteEditorDraft): string[] {
  const errors: string[] = [];
  if (!draft.businessDate) errors.push("La fecha de negocio es obligatoria.");
  if (draft.customerMode === "existing" && !draft.customerId) {
    errors.push("Selecciona un cliente existente o elige otra forma de identificación.");
  }
  if (draft.customerMode === "temporary") {
    if (!draft.customerName.trim()) errors.push("El nombre del contacto temporal es obligatorio.");
    if (draft.email.trim() && !/^\S+@\S+\.\S+$/.test(draft.email.trim())) {
      errors.push("El email del contacto temporal no es válido.");
    }
  }
  if (draft.items.length === 0) errors.push("Agrega al menos un producto.");
  if (
    draft.items.some((item) => !/^\d+$/.test(item.quantity.trim()) || Number(item.quantity) < 1)
  ) {
    errors.push("Cada producto debe tener cantidad de al menos 1.");
  }
  if (!/^\d+$/.test(draft.taxRateBasisPoints.trim()) || Number(draft.taxRateBasisPoints) > 10_000) {
    errors.push("La tasa de IVA debe estar entre 0% y 100%.");
  }
  return errors;
}

export function filterQuoteSummaries(
  quotes: readonly QuoteSummary[],
  filter: QuoteFilter,
): QuoteSummary[] {
  return quotes.filter((quote) =>
    filter === "all"
      ? true
      : filter === "web_pending"
        ? isWebPendingReview(quote)
        : quote.status === filter,
  );
}

export function isQuoteStale(
  quote: Pick<QuoteSummary, "status" | "business_date">,
  today: string,
): boolean {
  if (quote.status !== "open") return false;
  const business = Date.parse(`${quote.business_date}T00:00:00Z`);
  const current = Date.parse(`${today}T00:00:00Z`);
  return (
    Number.isFinite(business) && Number.isFinite(current) && current - business >= 3 * 86_400_000
  );
}
