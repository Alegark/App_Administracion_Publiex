import { normalizeCustomerPhone } from "./customer-phone";
import { normalizeCategorySlug } from "./category-slug";

export { normalizeCustomerPhone };
export { normalizeCategorySlug };

export const API_V1_PREFIX = "/api/v1" as const;
export const HEALTH_ENDPOINT = `${API_V1_PREFIX}/health` as const;
export const SESSION_ENDPOINT = `${API_V1_PREFIX}/session` as const;
export const CONTROL_ENDPOINT = `${API_V1_PREFIX}/control` as const;
export const CONTROL_SETTINGS_ENDPOINT = `${API_V1_PREFIX}/control/settings` as const;
export const CUSTOMERS_ENDPOINT = `${API_V1_PREFIX}/customers` as const;
export const CATEGORIES_ENDPOINT = `${API_V1_PREFIX}/categories` as const;

export function customerEndpoint(id: string): string {
  return `${CUSTOMERS_ENDPOINT}/${encodeURIComponent(id)}`;
}

export function customerNotesEndpoint(customerId: string): string {
  return `${CUSTOMERS_ENDPOINT}/${encodeURIComponent(customerId)}/notes`;
}

export function customerNoteEndpoint(customerId: string, noteId: string): string {
  return `${CUSTOMERS_ENDPOINT}/${encodeURIComponent(customerId)}/notes/${encodeURIComponent(
    noteId,
  )}`;
}

export function categoryEndpoint(id: string): string {
  return `${CATEGORIES_ENDPOINT}/${encodeURIComponent(id)}`;
}

export type HealthStatus = "ok" | "degraded";

export interface HealthResponse {
  readonly service: "publiex-admin";
  readonly status: HealthStatus;
  readonly version: string;
  readonly request_id: string;
}

export type SessionRole = "owner_admin";

export interface SessionResponse {
  readonly user: {
    readonly id: string;
    readonly display_name: string;
    readonly roles: readonly SessionRole[];
  };
  readonly request_id: string;
}

export interface ControlResponse {
  readonly authorized: true;
  readonly request_id: string;
}

export interface ControlSettingsWriteRequest {
  readonly key: string;
  readonly value: string;
}

export interface ControlSettingsResponse {
  readonly key: string;
  readonly value: string;
  readonly revision: number;
  readonly request_id: string;
}

export type CustomerType = "persona" | "empresa";
export type CustomerDocumentType = "cedula" | "rif";
export const CUSTOMER_STRING_LIMITS = {
  name: 200,
  legal_name: 300,
  trade_name: 300,
  document_number: 100,
  phone: 50,
  email: 320,
  address: 500,
  city: 120,
} as const;
export const CUSTOMER_NOTE_TEXT_LIMIT = 4000;

export interface CustomerSummary {
  readonly id: string;
  readonly type: CustomerType;
  readonly name: string | null;
  readonly legal_name: string | null;
  readonly trade_name: string | null;
  readonly phone: string | null;
  readonly revision: number;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface Customer {
  readonly id: string;
  readonly type: CustomerType;
  readonly name: string | null;
  readonly legal_name: string | null;
  readonly trade_name: string | null;
  readonly document_type: CustomerDocumentType | null;
  readonly document_number: string | null;
  readonly phone: string | null;
  readonly whatsapp_available: boolean;
  readonly whatsapp_phone: string | null;
  readonly email: string | null;
  readonly address: string | null;
  readonly city: string | null;
  readonly revision: number;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface CreateCustomerRequest {
  readonly type: CustomerType;
  readonly name?: string;
  readonly legal_name?: string;
  readonly trade_name?: string;
  readonly document_type?: CustomerDocumentType;
  readonly document_number?: string;
  readonly phone?: string;
  readonly whatsapp_available?: boolean;
  readonly email?: string;
  readonly address?: string;
  readonly city?: string;
}

export interface CustomerListResponse {
  readonly customers: readonly CustomerSummary[];
  readonly total: number;
  readonly limit: number;
  readonly offset: number;
  readonly request_id: string;
}

export interface CustomerResponse {
  readonly customer: Customer;
  readonly request_id: string;
}

export interface PatchCustomerRequest {
  readonly name?: string | null;
  readonly legal_name?: string | null;
  readonly trade_name?: string | null;
  readonly document_type?: CustomerDocumentType | null;
  readonly document_number?: string | null;
  readonly phone?: string | null;
  readonly whatsapp_available?: boolean;
  readonly email?: string | null;
  readonly address?: string | null;
  readonly city?: string | null;
}

export interface CustomerListQuery {
  readonly q?: string;
  readonly type?: CustomerType;
  readonly limit: number;
  readonly offset: number;
}

export interface CustomerNote {
  readonly id: string;
  readonly customer_id: string;
  readonly text: string;
  readonly is_important: boolean;
  readonly revision: number;
  readonly created_by: string;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface CreateCustomerNoteRequest {
  readonly text: string;
  readonly is_important?: boolean;
}

export interface PatchCustomerNoteRequest {
  readonly text?: string;
  readonly is_important?: boolean;
}

export interface CustomerNotesResponse {
  readonly notes: readonly CustomerNote[];
  readonly request_id: string;
}

export interface CustomerNoteResponse {
  readonly note: CustomerNote;
  readonly request_id: string;
}

export const CATEGORY_STRING_LIMITS = {
  name: 200,
  slug: 200,
} as const;

export interface Category {
  readonly id: string;
  readonly legacy_id: number | null;
  readonly name: string;
  readonly slug: string;
  readonly is_active: boolean;
  readonly revision: number;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface CategoryListResponse {
  readonly categories: readonly Category[];
  readonly request_id: string;
}

export interface CategoryResponse {
  readonly category: Category;
  readonly request_id: string;
}

export interface CreateCategoryRequest {
  readonly name: string;
  readonly slug?: string;
}

export interface PatchCategoryRequest {
  readonly name?: string;
  readonly slug?: string;
  readonly is_active?: boolean;
}

export type ApiErrorCode =
  | "NOT_FOUND"
  | "METHOD_NOT_ALLOWED"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "VALIDATION_ERROR"
  | "PRECONDITION_REQUIRED"
  | "IDEMPOTENCY_CONFLICT"
  | "REVISION_CONFLICT"
  | "SERVICE_UNAVAILABLE"
  | "INTERNAL";

export interface ApiErrorBody {
  readonly error: {
    readonly code: ApiErrorCode;
    readonly message: string;
    readonly request_id: string;
  };
}

export function isHealthResponse(value: unknown): value is HealthResponse {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Record<string, unknown>;
  return (
    candidate.service === "publiex-admin" &&
    (candidate.status === "ok" || candidate.status === "degraded") &&
    typeof candidate.version === "string" &&
    typeof candidate.request_id === "string"
  );
}

export function isCreateCategoryRequest(value: unknown): value is CreateCategoryRequest {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["name", "slug"]) &&
    typeof candidate.name === "string" &&
    withinLimit(candidate.name, CATEGORY_STRING_LIMITS.name) &&
    (candidate.slug === undefined ||
      (typeof candidate.slug === "string" &&
        withinLimit(candidate.slug, CATEGORY_STRING_LIMITS.slug) &&
        normalizeCategorySlug(candidate.slug) !== null))
  );
}

export function isPatchCategoryRequest(value: unknown): value is PatchCategoryRequest {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  const keys = Object.keys(candidate);
  return (
    keys.length > 0 &&
    hasOnlyKeys(candidate, ["name", "slug", "is_active"]) &&
    (candidate.name === undefined ||
      (typeof candidate.name === "string" &&
        withinLimit(candidate.name, CATEGORY_STRING_LIMITS.name))) &&
    (candidate.slug === undefined ||
      (typeof candidate.slug === "string" &&
        withinLimit(candidate.slug, CATEGORY_STRING_LIMITS.slug) &&
        normalizeCategorySlug(candidate.slug) !== null)) &&
    (candidate.is_active === undefined || typeof candidate.is_active === "boolean")
  );
}

export function isSessionResponse(value: unknown): value is SessionResponse {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Record<string, unknown>;
  const user = candidate.user as Record<string, unknown> | undefined;
  if (!user || typeof user !== "object") return false;

  return (
    typeof candidate.request_id === "string" &&
    typeof user.id === "string" &&
    typeof user.display_name === "string" &&
    Array.isArray(user.roles) &&
    user.roles.every((role) => role === "owner_admin")
  );
}

export function isControlSettingsWriteRequest(
  value: unknown,
): value is ControlSettingsWriteRequest {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Record<string, unknown>;
  return typeof candidate.key === "string" && typeof candidate.value === "string";
}

export function isCustomerType(value: unknown): value is CustomerType {
  return value === "persona" || value === "empresa";
}

export function isCategory(value: unknown): value is Category {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "id",
      "legacy_id",
      "name",
      "slug",
      "is_active",
      "revision",
      "created_at",
      "updated_at",
    ]) &&
    typeof candidate.id === "string" &&
    (candidate.legacy_id === null ||
      (Number.isSafeInteger(candidate.legacy_id) && Number(candidate.legacy_id) >= 0)) &&
    typeof candidate.name === "string" &&
    withinLimit(candidate.name, CATEGORY_STRING_LIMITS.name) &&
    typeof candidate.slug === "string" &&
    normalizeCategorySlug(candidate.slug) === candidate.slug &&
    typeof candidate.is_active === "boolean" &&
    Number.isSafeInteger(candidate.revision) &&
    Number(candidate.revision) >= 1 &&
    typeof candidate.created_at === "string" &&
    typeof candidate.updated_at === "string"
  );
}

export function isCategoryResponse(value: unknown): value is CategoryResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["category", "request_id"]) &&
    typeof candidate.request_id === "string" &&
    isCategory(candidate.category)
  );
}

export function isCategoryListResponse(value: unknown): value is CategoryListResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["categories", "request_id"]) &&
    typeof candidate.request_id === "string" &&
    Array.isArray(candidate.categories) &&
    candidate.categories.every(isCategory)
  );
}

export function isCreateCustomerRequest(value: unknown): value is CreateCustomerRequest {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Record<string, unknown>;
  if (!isCustomerType(candidate.type)) return false;

  if (candidate.type === "persona") {
    if (
      typeof candidate.name !== "string" ||
      !withinLimit(candidate.name, CUSTOMER_STRING_LIMITS.name)
    ) {
      return false;
    }
  } else if (
    typeof candidate.legal_name !== "string" ||
    !withinLimit(candidate.legal_name, CUSTOMER_STRING_LIMITS.legal_name)
  ) {
    return false;
  }

  return validCustomerFields(candidate, false);
}

export function isPatchCustomerRequest(value: unknown): value is PatchCustomerRequest {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  if ("id" in candidate || "type" in candidate) return false;
  if (Object.keys(candidate).length === 0) return false;
  return validCustomerFields(candidate, true);
}

export function isCreateCustomerNoteRequest(value: unknown): value is CreateCustomerNoteRequest {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    Object.keys(candidate).every((key) => key === "text" || key === "is_important") &&
    typeof candidate.text === "string" &&
    candidate.text.trim().length > 0 &&
    candidate.text.length <= CUSTOMER_NOTE_TEXT_LIMIT &&
    (candidate.is_important === undefined || typeof candidate.is_important === "boolean")
  );
}

export function isPatchCustomerNoteRequest(value: unknown): value is PatchCustomerNoteRequest {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  const keys = Object.keys(candidate);
  return (
    keys.length > 0 &&
    keys.every((key) => key === "text" || key === "is_important") &&
    (candidate.text === undefined ||
      (typeof candidate.text === "string" &&
        candidate.text.trim().length > 0 &&
        candidate.text.length <= CUSTOMER_NOTE_TEXT_LIMIT)) &&
    (candidate.is_important === undefined || typeof candidate.is_important === "boolean")
  );
}

export function isCustomerNotesResponse(value: unknown): value is CustomerNotesResponse {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["notes", "request_id"]) &&
    typeof candidate.request_id === "string" &&
    Array.isArray(candidate.notes) &&
    candidate.notes.every(isCustomerNote)
  );
}

export function isCustomerNoteResponse(value: unknown): value is CustomerNoteResponse {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["note", "request_id"]) &&
    typeof candidate.request_id === "string" &&
    isCustomerNote(candidate.note)
  );
}

export function parseCustomerListQuery(params: URLSearchParams): CustomerListQuery | undefined {
  const rawQ = params.get("q");
  const q = rawQ === null ? undefined : rawQ.trim();
  if (q !== undefined && q.length > 100) return undefined;

  const rawType = params.get("type");
  const type = rawType === null || rawType === "" ? undefined : rawType;
  if (type !== undefined && !isCustomerType(type)) return undefined;

  const limit = parseIntegerParam(params.get("limit"), 50);
  const offset = parseIntegerParam(params.get("offset"), 0);
  if (limit === undefined || limit < 1 || limit > 100 || offset === undefined || offset < 0) {
    return undefined;
  }

  return { q: q || undefined, type: type as CustomerType | undefined, limit, offset };
}

export function isCustomer(value: unknown): value is Customer {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "id",
      "type",
      "name",
      "legal_name",
      "trade_name",
      "document_type",
      "document_number",
      "phone",
      "whatsapp_available",
      "whatsapp_phone",
      "email",
      "address",
      "city",
      "revision",
      "created_at",
      "updated_at",
    ]) &&
    typeof candidate.id === "string" &&
    isCustomerType(candidate.type) &&
    isNullableString(candidate.name) &&
    isNullableString(candidate.legal_name) &&
    isNullableString(candidate.trade_name) &&
    isNullableDocumentType(candidate.document_type) &&
    isNullableString(candidate.document_number) &&
    isNullableString(candidate.phone) &&
    typeof candidate.whatsapp_available === "boolean" &&
    isNullableString(candidate.whatsapp_phone) &&
    isNullableString(candidate.email) &&
    isNullableString(candidate.address) &&
    isNullableString(candidate.city) &&
    Number.isSafeInteger(candidate.revision) &&
    Number(candidate.revision) >= 1 &&
    typeof candidate.created_at === "string" &&
    typeof candidate.updated_at === "string"
  );
}

export function isCustomerListResponse(value: unknown): value is CustomerListResponse {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.request_id === "string" &&
    Array.isArray(candidate.customers) &&
    candidate.customers.every(isCustomerSummary) &&
    Number.isSafeInteger(candidate.total) &&
    Number(candidate.total) >= 0 &&
    Number.isSafeInteger(candidate.limit) &&
    Number(candidate.limit) >= 1 &&
    Number(candidate.limit) <= 100 &&
    Number.isSafeInteger(candidate.offset) &&
    Number(candidate.offset) >= 0
  );
}

function parseIntegerParam(value: string | null, fallback: number): number | undefined {
  if (value === null || value === "") return fallback;
  if (!/^\d+$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : undefined;
}

function withinLimit(value: string, limit: number): boolean {
  return value.trim().length > 0 && value.length <= limit;
}

function validCustomerFields(candidate: Record<string, unknown>, nullable: boolean): boolean {
  const fields = Object.keys(CUSTOMER_STRING_LIMITS) as Array<keyof typeof CUSTOMER_STRING_LIMITS>;
  const allowed = new Set(["type", "whatsapp_available", ...fields]);
  if (Object.keys(candidate).some((key) => !allowed.has(key))) return false;
  for (const field of fields) {
    if (!(field in candidate)) continue;
    const value = candidate[field];
    if (value === null && nullable) continue;
    if (typeof value !== "string" || !withinLimit(value, CUSTOMER_STRING_LIMITS[field]))
      return false;
  }
  if ("whatsapp_available" in candidate && typeof candidate.whatsapp_available !== "boolean") {
    return false;
  }
  if (
    "phone" in candidate &&
    candidate.phone !== null &&
    candidate.phone !== undefined &&
    (typeof candidate.phone !== "string" || normalizeCustomerPhone(candidate.phone) === undefined)
  ) {
    return false;
  }
  if ("document_type" in candidate) {
    const type = candidate.document_type;
    if (type !== null && type !== undefined && type !== "cedula" && type !== "rif") return false;
  }
  if ("email" in candidate && candidate.email !== null && candidate.email !== undefined) {
    if (typeof candidate.email !== "string" || !isEmail(candidate.email)) return false;
  }
  if (!nullable) {
    const hasType = "document_type" in candidate;
    const hasNumber = "document_number" in candidate;
    if (hasType !== hasNumber) return false;
  }
  return true;
}

function isEmail(value: string): boolean {
  return (
    value.length <= CUSTOMER_STRING_LIMITS.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
  );
}

function isCustomerSummary(value: unknown): value is CustomerSummary {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "id",
      "type",
      "name",
      "legal_name",
      "trade_name",
      "phone",
      "revision",
      "created_at",
      "updated_at",
    ]) &&
    typeof candidate.id === "string" &&
    isCustomerType(candidate.type) &&
    isNullableString(candidate.name) &&
    isNullableString(candidate.legal_name) &&
    isNullableString(candidate.trade_name) &&
    isNullableString(candidate.phone) &&
    Number.isSafeInteger(candidate.revision) &&
    Number(candidate.revision) >= 1 &&
    typeof candidate.created_at === "string" &&
    typeof candidate.updated_at === "string"
  );
}

function isCustomerNote(value: unknown): value is CustomerNote {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "id",
      "customer_id",
      "text",
      "is_important",
      "revision",
      "created_by",
      "created_at",
      "updated_at",
    ]) &&
    typeof candidate.id === "string" &&
    typeof candidate.customer_id === "string" &&
    typeof candidate.text === "string" &&
    typeof candidate.is_important === "boolean" &&
    Number.isSafeInteger(candidate.revision) &&
    Number(candidate.revision) >= 1 &&
    typeof candidate.created_by === "string" &&
    typeof candidate.created_at === "string" &&
    typeof candidate.updated_at === "string"
  );
}

export function isCustomerResponse(value: unknown): value is CustomerResponse {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["customer", "request_id"]) &&
    typeof candidate.request_id === "string" &&
    isCustomer(candidate.customer)
  );
}

function hasOnlyKeys(candidate: Record<string, unknown>, allowed: readonly string[]): boolean {
  return Object.keys(candidate).every((key) => allowed.includes(key));
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isNullableDocumentType(value: unknown): value is CustomerDocumentType | null {
  return value === null || value === "cedula" || value === "rif";
}
