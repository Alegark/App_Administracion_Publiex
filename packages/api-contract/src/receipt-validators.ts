export type ReceiptCurrency = "USD";

export interface ReceiptItem {
  readonly id: string;
  readonly receipt_id: string;
  readonly sort_order: number;
  readonly category_name_snapshot: string;
  readonly product_name_snapshot: string;
  readonly variant_name_snapshot: string | null;
  readonly description_snapshot: string | null;
  readonly quantity: number;
  readonly unit_price_minor: number;
  readonly discount_minor: number;
  readonly line_total_minor: number;
}

export interface Receipt {
  readonly id: string;
  readonly document_number: string;
  readonly order_id: string;
  readonly order_document_number: string;
  readonly order_status: "pending" | "done" | "delivered";
  readonly customer_id: string | null;
  readonly customer_name_snapshot: string | null;
  readonly contact_phone_snapshot: string | null;
  readonly contact_email_snapshot: string | null;
  readonly document_snapshot: string | null;
  readonly address_snapshot: string | null;
  readonly currency: ReceiptCurrency;
  readonly business_date: string;
  readonly items_subtotal_minor: number;
  readonly general_discount_minor: number;
  readonly tax_enabled: boolean;
  readonly tax_rate_basis_points: number;
  readonly tax_minor: number;
  readonly total_minor: number;
  readonly paid_minor: number;
  readonly balance_minor: number;
  readonly generated_for_payment_id: string | null;
  readonly supersedes_receipt_id: string | null;
  readonly created_by: string;
  readonly created_at: string;
  readonly items: readonly ReceiptItem[];
}

export interface CreateReceiptRequest {
  readonly generated_for_payment_id?: string | null;
}

export interface ReceiptResponse {
  readonly receipt: Receipt;
  readonly request_id: string;
}

const MAX_ID = 200;

function isString(value: unknown, max = MAX_ID): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= max;
}

function isNullableString(value: unknown, max = MAX_ID): value is string | null {
  return value === null || (typeof value === "string" && value.length <= max);
}

function isSafeInteger(value: unknown, min = 0): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min;
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).every((key) => keys.includes(key));
}

function isReceiptStatus(value: unknown): value is Receipt["order_status"] {
  return value === "pending" || value === "done" || value === "delivered";
}

export function isCreateReceiptRequest(value: unknown): value is CreateReceiptRequest {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["generated_for_payment_id"]) &&
    (candidate.generated_for_payment_id === undefined ||
      candidate.generated_for_payment_id === null ||
      isString(candidate.generated_for_payment_id, MAX_ID))
  );
}

export function isReceiptItem(value: unknown): value is ReceiptItem {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "id",
      "receipt_id",
      "sort_order",
      "category_name_snapshot",
      "product_name_snapshot",
      "variant_name_snapshot",
      "description_snapshot",
      "quantity",
      "unit_price_minor",
      "discount_minor",
      "line_total_minor",
    ]) &&
    isString(candidate.id) &&
    isString(candidate.receipt_id) &&
    isSafeInteger(candidate.sort_order) &&
    isString(candidate.category_name_snapshot, 300) &&
    isString(candidate.product_name_snapshot, 300) &&
    isNullableString(candidate.variant_name_snapshot, 300) &&
    isNullableString(candidate.description_snapshot, 2000) &&
    isSafeInteger(candidate.quantity, 1) &&
    isSafeInteger(candidate.unit_price_minor) &&
    isSafeInteger(candidate.discount_minor) &&
    isSafeInteger(candidate.line_total_minor)
  );
}

export function isReceipt(value: unknown): value is Receipt {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "id",
      "document_number",
      "order_id",
      "order_document_number",
      "order_status",
      "customer_id",
      "customer_name_snapshot",
      "contact_phone_snapshot",
      "contact_email_snapshot",
      "document_snapshot",
      "address_snapshot",
      "currency",
      "business_date",
      "items_subtotal_minor",
      "general_discount_minor",
      "tax_enabled",
      "tax_rate_basis_points",
      "tax_minor",
      "total_minor",
      "paid_minor",
      "balance_minor",
      "generated_for_payment_id",
      "supersedes_receipt_id",
      "created_by",
      "created_at",
      "items",
    ]) &&
    isString(candidate.id) &&
    isString(candidate.document_number, 100) &&
    isString(candidate.order_id) &&
    isString(candidate.order_document_number, 100) &&
    isReceiptStatus(candidate.order_status) &&
    isNullableString(candidate.customer_id) &&
    isNullableString(candidate.customer_name_snapshot, 300) &&
    isNullableString(candidate.contact_phone_snapshot, 100) &&
    isNullableString(candidate.contact_email_snapshot, 320) &&
    isNullableString(candidate.document_snapshot, 100) &&
    isNullableString(candidate.address_snapshot, 1000) &&
    candidate.currency === "USD" &&
    isString(candidate.business_date, 40) &&
    isSafeInteger(candidate.items_subtotal_minor) &&
    isSafeInteger(candidate.general_discount_minor) &&
    typeof candidate.tax_enabled === "boolean" &&
    isSafeInteger(candidate.tax_rate_basis_points) &&
    candidate.tax_rate_basis_points <= 10000 &&
    isSafeInteger(candidate.tax_minor) &&
    isSafeInteger(candidate.total_minor) &&
    isSafeInteger(candidate.paid_minor) &&
    isSafeInteger(candidate.balance_minor) &&
    candidate.paid_minor <= candidate.total_minor &&
    candidate.balance_minor === candidate.total_minor - candidate.paid_minor &&
    isNullableString(candidate.generated_for_payment_id) &&
    isNullableString(candidate.supersedes_receipt_id) &&
    isString(candidate.created_by) &&
    isString(candidate.created_at, 100) &&
    Array.isArray(candidate.items) &&
    candidate.items.length > 0 &&
    candidate.items.every(isReceiptItem)
  );
}

export function isReceiptResponse(value: unknown): value is ReceiptResponse {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["receipt", "request_id"]) &&
    isString(candidate.request_id) &&
    isReceipt(candidate.receipt)
  );
}
