import type { Quote, Receipt } from "@publiex/api-contract";

import {
  buildReceiptPdf,
  downloadReceiptPdf,
  type ReceiptPdfOptions,
  type ReceiptPdfReferenceImage,
  type ReceiptPdfResult,
} from "../orders/receipt-pdf";

/**
 * The quote PDF intentionally reuses the deterministic document renderer used
 * by receipts. A quote is mapped from its immutable snapshot, so exporting it
 * never re-reads mutable catalog/customer data and never writes to the API.
 */
function quoteAsReceipt(quote: Quote): Receipt {
  return {
    id: quote.id,
    document_number: quote.document_number,
    order_id: quote.id,
    order_document_number: quote.document_number,
    order_status:
      quote.status === "open" ? "pending" : quote.status === "converted" ? "done" : "delivered",
    customer_id: quote.customer_id,
    customer_name_snapshot: quote.customer_name_snapshot,
    contact_phone_snapshot: quote.contact_phone_snapshot,
    contact_email_snapshot: quote.contact_email_snapshot,
    document_snapshot: quote.document_snapshot,
    address_snapshot: quote.address_snapshot,
    currency: quote.currency,
    business_date: quote.business_date,
    items_subtotal_minor: quote.items_subtotal_minor,
    general_discount_minor: quote.general_discount_minor,
    tax_enabled: quote.tax_enabled,
    tax_rate_basis_points: quote.tax_rate_basis_points,
    tax_minor: quote.tax_minor,
    total_minor: quote.total_minor,
    paid_minor: 0,
    balance_minor: quote.total_minor,
    generated_for_payment_id: null,
    supersedes_receipt_id: null,
    created_by: quote.created_by,
    created_at: quote.created_at,
    items: quote.items.map((item) => ({
      id: item.id,
      receipt_id: quote.id,
      sort_order: item.sort_order,
      category_name_snapshot: item.category_name_snapshot,
      product_name_snapshot: item.product_name_snapshot,
      variant_name_snapshot: item.variant_name_snapshot,
      description_snapshot: item.description_snapshot,
      quantity: item.quantity,
      unit_price_minor: item.applied_unit_price_minor,
      discount_minor:
        item.quantity_discount_total_minor +
        item.manual_line_discount_total_minor +
        item.allocated_general_discount_minor,
      line_total_minor: item.line_total_minor,
    })),
  };
}

export interface QuotePdfOptions {
  readonly logoUrl?: string;
  readonly filename?: string;
  readonly referenceImages?: readonly ReceiptPdfReferenceImage[];
}

export type QuotePdfResult = ReceiptPdfResult;

function rendererOptions(quote: Quote, options: QuotePdfOptions): ReceiptPdfOptions {
  const details: Array<readonly [string, string]> = [];
  if (quote.contact_email_snapshot) details.push(["Correo", quote.contact_email_snapshot]);
  if (quote.payment_terms_snapshot) details.push(["Forma de pago", quote.payment_terms_snapshot]);
  if (quote.delivery_terms_snapshot) details.push(["Entrega", quote.delivery_terms_snapshot]);
  if (quote.conditions_snapshot) details.push(["Condiciones", quote.conditions_snapshot]);
  if (quote.notes) details.push(["Notas", quote.notes]);

  return {
    logoUrl: options.logoUrl,
    filename: options.filename ?? `presupuesto-${quote.document_number}.pdf`,
    documentLabel: "Presupuesto",
    secondaryMetaLabel: "Válida hasta",
    secondaryMetaValue: quote.expires_at ?? "Sin vencimiento",
    statusLabel:
      quote.status === "open" ? "Abierta" : quote.status === "converted" ? "Convertida" : "Cerrada",
    includePaymentSummary: false,
    footerMessage: "Gracias por su preferencia",
    documentDetails: details,
    referenceImages: options.referenceImages,
  };
}

export async function buildQuotePdf(
  quote: Quote,
  options: QuotePdfOptions = {},
): Promise<QuotePdfResult> {
  return buildReceiptPdf(quoteAsReceipt(quote), rendererOptions(quote, options));
}

export async function downloadQuotePdf(
  quote: Quote,
  options: QuotePdfOptions = {},
): Promise<QuotePdfResult | undefined> {
  return downloadReceiptPdf(quoteAsReceipt(quote), rendererOptions(quote, options));
}
