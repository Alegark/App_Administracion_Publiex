import type { PaymentCurrency } from "./payment-validators";

export const REMINDER_SETTINGS_LIMITS = {
  order_done_not_delivered_days: { min: 1, max: 3650 },
  quote_review_days: { min: 1, max: 3650 },
  inactive_customer_months: { min: 1, max: 120 },
} as const;

export const PAYMENT_METHOD_SETTINGS_LIMITS = {
  method_code: 100,
  method_label: 200,
  account_id: 200,
  account_label: 200,
  account_details: 1000,
  updated_at: 64,
} as const;

export type ReminderSettings = {
  readonly order_done_not_delivered_days: number;
  readonly quote_review_days: number;
  readonly inactive_customer_months: number;
  readonly email_after_done_enabled: boolean;
  readonly revision: number;
  readonly updated_at: string;
};

export type ReminderSettingsResponse = ReminderSettings & { readonly request_id: string };
export type UpdateReminderSettingsRequest = Omit<ReminderSettings, "updated_at">;

export type PaymentMethodAdmin = {
  readonly code: string;
  readonly label: string;
  readonly currency: PaymentCurrency;
  readonly is_active: boolean;
  readonly display_order: number;
  readonly revision: number;
  readonly updated_at: string;
};

export type PaymentMethodAccount = {
  readonly id: string;
  readonly method_code: string;
  readonly label: string;
  readonly details: string;
  readonly is_active: boolean;
  readonly display_order: number;
  readonly revision: number;
  readonly created_at: string;
  readonly updated_at: string;
};

export type PaymentMethodSettings = {
  readonly methods: readonly PaymentMethodAdmin[];
  readonly accounts: readonly PaymentMethodAccount[];
};

export type PaymentMethodSettingsResponse = PaymentMethodSettings & { readonly request_id: string };
export type UpdatePaymentMethodRequest = Omit<PaymentMethodAdmin, "updated_at">;

export type UpdatePaymentMethodAccountRequest = {
  readonly id: string | null;
  readonly method_code: string;
  readonly label: string;
  readonly details: string;
  readonly is_active: boolean;
  readonly display_order: number;
  /** 0 means a new account that has not been persisted yet. */
  readonly revision: number;
};

export type UpdatePaymentMethodSettingsRequest = {
  readonly methods: readonly UpdatePaymentMethodRequest[];
  readonly accounts: readonly UpdatePaymentMethodAccountRequest[];
};

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const expected = new Set(keys);
  const actual = Object.keys(value);
  return actual.length === expected.size && actual.every((key) => expected.has(key));
}

function isString(value: unknown, maxLength: number): value is string {
  return typeof value === "string" && value.length <= maxLength;
}

function isNonEmptyString(value: unknown, maxLength: number): value is string {
  return isString(value, maxLength) && value.trim().length > 0;
}

function isRevision(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1;
}

function isInputRevision(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isDisplayOrder(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isPaymentCurrency(value: unknown): value is PaymentCurrency {
  return value === "USD" || value === "VES";
}

function isPaymentMethodCode(value: unknown): value is string {
  return (
    isNonEmptyString(value, PAYMENT_METHOD_SETTINGS_LIMITS.method_code) &&
    /^[A-Za-z0-9_-]+$/.test(value)
  );
}

function isThreshold(value: unknown, minimum: number, maximum: number): value is number {
  return (
    typeof value === "number" && Number.isSafeInteger(value) && value >= minimum && value <= maximum
  );
}

function hasControlCharacters(value: string): boolean {
  return [...value].some((character) => {
    const codePoint = character.codePointAt(0) ?? 0;
    return codePoint <= 0x1f || codePoint === 0x7f;
  });
}

const reminderKeys = [
  "order_done_not_delivered_days",
  "quote_review_days",
  "inactive_customer_months",
  "email_after_done_enabled",
  "revision",
] as const;
const reminderResponseKeys = [...reminderKeys, "updated_at", "request_id"] as const;

function isReminderShape(value: unknown, withResponseFields: boolean): boolean {
  const candidate = record(value);
  if (!candidate) return false;
  const keys = withResponseFields ? reminderResponseKeys : reminderKeys;
  if (!hasOnlyKeys(candidate, keys)) return false;
  return (
    isThreshold(
      candidate.order_done_not_delivered_days,
      REMINDER_SETTINGS_LIMITS.order_done_not_delivered_days.min,
      REMINDER_SETTINGS_LIMITS.order_done_not_delivered_days.max,
    ) &&
    isThreshold(
      candidate.quote_review_days,
      REMINDER_SETTINGS_LIMITS.quote_review_days.min,
      REMINDER_SETTINGS_LIMITS.quote_review_days.max,
    ) &&
    isThreshold(
      candidate.inactive_customer_months,
      REMINDER_SETTINGS_LIMITS.inactive_customer_months.min,
      REMINDER_SETTINGS_LIMITS.inactive_customer_months.max,
    ) &&
    typeof candidate.email_after_done_enabled === "boolean" &&
    isRevision(candidate.revision) &&
    (!withResponseFields ||
      (isString(candidate.updated_at, 64) && isString(candidate.request_id, 200)))
  );
}

export function isReminderSettingsResponse(value: unknown): value is ReminderSettingsResponse {
  return isReminderShape(value, true);
}

export function isUpdateReminderSettingsRequest(
  value: unknown,
): value is UpdateReminderSettingsRequest {
  return isReminderShape(value, false);
}

export function validateReminderSettingsRequest(value: unknown): string | undefined {
  return isUpdateReminderSettingsRequest(value)
    ? undefined
    : "La configuración de recordatorios no es válida.";
}

const methodKeys = ["code", "label", "currency", "is_active", "display_order", "revision"] as const;
const methodResponseKeys = [...methodKeys, "updated_at"] as const;
const accountKeys = [
  "id",
  "method_code",
  "label",
  "details",
  "is_active",
  "display_order",
  "revision",
] as const;
const accountResponseKeys = [...accountKeys, "created_at", "updated_at"] as const;

function isMethod(value: unknown, withResponseFields: boolean, allowNewRevision = false): boolean {
  const candidate = record(value);
  if (!candidate) return false;
  const keys = withResponseFields ? methodResponseKeys : methodKeys;
  if (!hasOnlyKeys(candidate, keys)) return false;
  const revisionOk = allowNewRevision
    ? isInputRevision(candidate.revision)
    : isRevision(candidate.revision);
  return (
    isPaymentMethodCode(candidate.code) &&
    isNonEmptyString(candidate.label, PAYMENT_METHOD_SETTINGS_LIMITS.method_label) &&
    isPaymentCurrency(candidate.currency) &&
    typeof candidate.is_active === "boolean" &&
    isDisplayOrder(candidate.display_order) &&
    revisionOk &&
    (!withResponseFields ||
      isString(candidate.updated_at, PAYMENT_METHOD_SETTINGS_LIMITS.updated_at))
  );
}

function isAccount(value: unknown, withResponseFields: boolean): boolean {
  const candidate = record(value);
  if (!candidate) return false;
  const keys = withResponseFields ? accountResponseKeys : accountKeys;
  if (!hasOnlyKeys(candidate, keys)) return false;
  const idOk = withResponseFields
    ? isNonEmptyString(candidate.id, PAYMENT_METHOD_SETTINGS_LIMITS.account_id)
    : candidate.id === null ||
      isNonEmptyString(candidate.id, PAYMENT_METHOD_SETTINGS_LIMITS.account_id);
  return (
    idOk &&
    isNonEmptyString(candidate.method_code, PAYMENT_METHOD_SETTINGS_LIMITS.method_code) &&
    isNonEmptyString(candidate.label, PAYMENT_METHOD_SETTINGS_LIMITS.account_label) &&
    isNonEmptyString(candidate.details, PAYMENT_METHOD_SETTINGS_LIMITS.account_details) &&
    typeof candidate.is_active === "boolean" &&
    isDisplayOrder(candidate.display_order) &&
    (withResponseFields ? isRevision(candidate.revision) : isInputRevision(candidate.revision)) &&
    (!withResponseFields ||
      (isString(candidate.created_at, PAYMENT_METHOD_SETTINGS_LIMITS.updated_at) &&
        isString(candidate.updated_at, PAYMENT_METHOD_SETTINGS_LIMITS.updated_at)))
  );
}

function uniqueValues(values: readonly Record<string, unknown>[], field: string): boolean {
  const set = new Set(values.map((value) => String(value[field])));
  return set.size === values.length;
}

export function isPaymentMethodSettingsResponse(
  value: unknown,
): value is PaymentMethodSettingsResponse {
  const candidate = record(value);
  if (!candidate || !hasOnlyKeys(candidate, ["methods", "accounts", "request_id"])) return false;
  if (!Array.isArray(candidate.methods) || !Array.isArray(candidate.accounts)) return false;
  const methods = candidate.methods as readonly Record<string, unknown>[];
  const accounts = candidate.accounts as readonly Record<string, unknown>[];
  return (
    isString(candidate.request_id, 200) &&
    methods.every((method) => isMethod(method, true)) &&
    accounts.every((account) => isAccount(account, true)) &&
    uniqueValues(methods, "code") &&
    uniqueValues(accounts, "id")
  );
}

export function isUpdatePaymentMethodSettingsRequest(
  value: unknown,
): value is UpdatePaymentMethodSettingsRequest {
  const candidate = record(value);
  if (!candidate || !hasOnlyKeys(candidate, ["methods", "accounts"])) return false;
  if (!Array.isArray(candidate.methods) || !Array.isArray(candidate.accounts)) return false;
  const methods = candidate.methods as readonly Record<string, unknown>[];
  const accounts = candidate.accounts as readonly Record<string, unknown>[];
  const accountIds = accounts
    .map((account) => account.id)
    .filter((id): id is string => typeof id === "string");
  return (
    methods.length > 0 &&
    methods.every((method) => isMethod(method, false, true)) &&
    accounts.every((account) => isAccount(account, false)) &&
    uniqueValues(methods, "code") &&
    new Set(accountIds).size === accountIds.length &&
    methods.every((method) => !hasControlCharacters(String(method.label))) &&
    accounts.every(
      (account) =>
        !hasControlCharacters(String(account.label)) &&
        !hasControlCharacters(String(account.details)),
    )
  );
}

export function validatePaymentMethodSettingsRequest(value: unknown): string | undefined {
  return isUpdatePaymentMethodSettingsRequest(value)
    ? undefined
    : "La configuración de métodos de pago no es válida.";
}
