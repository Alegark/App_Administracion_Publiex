export type PaymentCurrency = "USD" | "VES";

export interface PaymentMethod {
  readonly code: string;
  readonly label: string;
  readonly currency: PaymentCurrency;
  readonly is_active: boolean;
  readonly display_order: number;
}

export interface Payment {
  readonly id: string;
  readonly order_id: string;
  readonly currency: PaymentCurrency;
  readonly amount_minor: number;
  readonly payment_method_code: string | null;
  readonly method_label_snapshot: string;
  readonly reference: string | null;
  readonly note: string | null;
  readonly exchange_rate_minor_per_usd: number | null;
  readonly received_at: string;
  readonly received_by: string;
  readonly revision: number;
  readonly idempotency_key: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface CreatePaymentRequest {
  readonly order_id: string;
  readonly currency: PaymentCurrency;
  readonly amount_minor: number;
  readonly method_code?: string | null;
  readonly reference?: string | null;
  readonly note?: string | null;
  readonly exchange_rate_minor_per_usd?: number | null;
  readonly idempotency_key?: string | null;
}

export interface PaymentListResponse {
  readonly payments: readonly Payment[];
  readonly request_id: string;
}

export interface PaymentResponse {
  readonly payment: Payment;
  readonly request_id: string;
}

export interface PaymentMethodListResponse {
  readonly methods: readonly PaymentMethod[];
  readonly request_id: string;
}

export interface OrderBalanceSnapshot {
  readonly total_minor: number;
  readonly paid_minor: number;
  readonly balance_minor: number;
  readonly currency: "USD";
}

export interface OrderBalanceResponse {
  readonly order_id: string;
  readonly balance: OrderBalanceSnapshot;
  readonly request_id: string;
}

export const PAYMENT_STRING_LIMITS = {
  method_code: 100,
  method_label_snapshot: 200,
  reference: 120,
  note: 500,
  order_id: 64,
  idempotency_key: 200,
} as const;

export function isPaymentCurrency(value: unknown): value is PaymentCurrency {
  return value === "USD" || value === "VES";
}

export function isPaymentMethod(value: unknown): value is PaymentMethod {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["code", "label", "currency", "is_active", "display_order"]) &&
    isBoundedNonEmptyString(candidate.code, PAYMENT_STRING_LIMITS.method_code) &&
    isBoundedNonEmptyString(candidate.label, PAYMENT_STRING_LIMITS.method_label_snapshot) &&
    isPaymentCurrency(candidate.currency) &&
    typeof candidate.is_active === "boolean" &&
    Number.isSafeInteger(candidate.display_order) &&
    Number(candidate.display_order) >= 0
  );
}

export function isPayment(value: unknown): value is Payment {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  const baseOk =
    hasOnlyKeys(candidate, [
      "id",
      "order_id",
      "currency",
      "amount_minor",
      "payment_method_code",
      "method_label_snapshot",
      "reference",
      "note",
      "exchange_rate_minor_per_usd",
      "received_at",
      "received_by",
      "revision",
      "idempotency_key",
      "created_at",
      "updated_at",
    ]) &&
    isBoundedNonEmptyString(candidate.id, 200) &&
    isBoundedNonEmptyString(candidate.order_id, PAYMENT_STRING_LIMITS.order_id) &&
    isPaymentCurrency(candidate.currency) &&
    Number.isSafeInteger(candidate.amount_minor) &&
    Number(candidate.amount_minor) > 0 &&
    (candidate.payment_method_code === null ||
      (typeof candidate.payment_method_code === "string" &&
        candidate.payment_method_code.length > 0 &&
        candidate.payment_method_code.length <= PAYMENT_STRING_LIMITS.method_code)) &&
    isBoundedNonEmptyString(
      candidate.method_label_snapshot,
      PAYMENT_STRING_LIMITS.method_label_snapshot,
    ) &&
    (candidate.reference === null ||
      (typeof candidate.reference === "string" &&
        candidate.reference.length <= PAYMENT_STRING_LIMITS.reference)) &&
    (candidate.note === null ||
      (typeof candidate.note === "string" &&
        candidate.note.length <= PAYMENT_STRING_LIMITS.note)) &&
    (candidate.exchange_rate_minor_per_usd === null ||
      (Number.isSafeInteger(candidate.exchange_rate_minor_per_usd) &&
        Number(candidate.exchange_rate_minor_per_usd) > 0)) &&
    isBoundedNonEmptyString(candidate.received_at, 100) &&
    isBoundedNonEmptyString(candidate.received_by, 200) &&
    Number.isSafeInteger(candidate.revision) &&
    Number(candidate.revision) >= 1 &&
    (candidate.idempotency_key === null ||
      (typeof candidate.idempotency_key === "string" &&
        candidate.idempotency_key.length <= PAYMENT_STRING_LIMITS.idempotency_key)) &&
    isBoundedNonEmptyString(candidate.created_at, 100) &&
    isBoundedNonEmptyString(candidate.updated_at, 100);
  if (!baseOk) return false;
  if (candidate.currency === "USD") {
    return candidate.exchange_rate_minor_per_usd === null;
  }
  return (
    Number.isSafeInteger(candidate.exchange_rate_minor_per_usd) &&
    Number(candidate.exchange_rate_minor_per_usd) > 0
  );
}

export function isCreatePaymentRequest(value: unknown): value is CreatePaymentRequest {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  if (
    !hasOnlyKeys(candidate, [
      "order_id",
      "currency",
      "amount_minor",
      "method_code",
      "reference",
      "note",
      "exchange_rate_minor_per_usd",
      "idempotency_key",
    ]) ||
    !isBoundedNonEmptyString(candidate.order_id, PAYMENT_STRING_LIMITS.order_id) ||
    !isPaymentCurrency(candidate.currency) ||
    !Number.isSafeInteger(candidate.amount_minor) ||
    Number(candidate.amount_minor) <= 0
  ) {
    return false;
  }
  if (
    candidate.method_code !== undefined &&
    candidate.method_code !== null &&
    !isBoundedNonEmptyString(candidate.method_code, PAYMENT_STRING_LIMITS.method_code)
  ) {
    return false;
  }
  if (
    candidate.reference !== undefined &&
    candidate.reference !== null &&
    (typeof candidate.reference !== "string" ||
      candidate.reference.length > PAYMENT_STRING_LIMITS.reference)
  ) {
    return false;
  }
  if (
    candidate.note !== undefined &&
    candidate.note !== null &&
    (typeof candidate.note !== "string" || candidate.note.length > PAYMENT_STRING_LIMITS.note)
  ) {
    return false;
  }
  if (
    candidate.exchange_rate_minor_per_usd !== undefined &&
    candidate.exchange_rate_minor_per_usd !== null &&
    (!Number.isSafeInteger(candidate.exchange_rate_minor_per_usd) ||
      Number(candidate.exchange_rate_minor_per_usd) <= 0)
  ) {
    return false;
  }
  if (candidate.currency === "VES") {
    if (
      candidate.exchange_rate_minor_per_usd === undefined ||
      candidate.exchange_rate_minor_per_usd === null ||
      !Number.isSafeInteger(candidate.exchange_rate_minor_per_usd) ||
      Number(candidate.exchange_rate_minor_per_usd) <= 0
    ) {
      return false;
    }
  } else if (
    candidate.exchange_rate_minor_per_usd !== undefined &&
    candidate.exchange_rate_minor_per_usd !== null
  ) {
    return false;
  }
  if (
    candidate.idempotency_key !== undefined &&
    candidate.idempotency_key !== null &&
    (typeof candidate.idempotency_key !== "string" ||
      candidate.idempotency_key.length === 0 ||
      candidate.idempotency_key.length > PAYMENT_STRING_LIMITS.idempotency_key)
  ) {
    return false;
  }
  return true;
}

export function isPaymentListResponse(value: unknown): value is PaymentListResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["payments", "request_id"]) &&
    typeof candidate.request_id === "string" &&
    Array.isArray(candidate.payments) &&
    candidate.payments.every(isPayment)
  );
}

export function isPaymentResponse(value: unknown): value is PaymentResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["payment", "request_id"]) &&
    typeof candidate.request_id === "string" &&
    isPayment(candidate.payment)
  );
}

export function isPaymentMethodListResponse(value: unknown): value is PaymentMethodListResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["methods", "request_id"]) &&
    typeof candidate.request_id === "string" &&
    Array.isArray(candidate.methods) &&
    candidate.methods.every(isPaymentMethod)
  );
}

export function isOrderBalanceResponse(value: unknown): value is OrderBalanceResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  const balance = candidate.balance as Record<string, unknown> | undefined;
  return (
    hasOnlyKeys(candidate, ["order_id", "balance", "request_id"]) &&
    !!balance &&
    hasOnlyKeys(balance, ["total_minor", "paid_minor", "balance_minor", "currency"]) &&
    typeof candidate.request_id === "string" &&
    typeof candidate.order_id === "string" &&
    balance.currency === "USD" &&
    Number.isSafeInteger(balance.total_minor) &&
    Number(balance.total_minor) >= 0 &&
    Number.isSafeInteger(balance.paid_minor) &&
    Number(balance.paid_minor) >= 0 &&
    Number.isSafeInteger(balance.balance_minor) &&
    Number(balance.balance_minor) >= 0 &&
    Number(balance.paid_minor) <= Number(balance.total_minor) &&
    Number(balance.balance_minor) === Number(balance.total_minor) - Number(balance.paid_minor)
  );
}

function isBoundedNonEmptyString(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= limit;
}

function hasOnlyKeys(candidate: Record<string, unknown>, allowed: readonly string[]): boolean {
  return Object.keys(candidate).every((key) => allowed.includes(key));
}
