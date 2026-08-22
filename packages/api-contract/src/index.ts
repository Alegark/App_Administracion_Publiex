import { normalizeCustomerPhone } from "./customer-phone";
import { normalizeCategorySlug, normalizeProductSlug } from "./category-slug";

export { normalizeCustomerPhone };
export { normalizeCategorySlug };
export { normalizeProductSlug };

export const API_V1_PREFIX = "/api/v1" as const;
export const HEALTH_ENDPOINT = `${API_V1_PREFIX}/health` as const;
export const SESSION_ENDPOINT = `${API_V1_PREFIX}/session` as const;
export const CONTROL_ENDPOINT = `${API_V1_PREFIX}/control` as const;
export const CONTROL_SETTINGS_ENDPOINT = `${API_V1_PREFIX}/control/settings` as const;
export const CUSTOMERS_ENDPOINT = `${API_V1_PREFIX}/customers` as const;
export const CATEGORIES_ENDPOINT = `${API_V1_PREFIX}/categories` as const;
export const PRODUCTS_ENDPOINT = `${API_V1_PREFIX}/products` as const;
export const MARKETING_CAMPAIGNS_ENDPOINT = `${API_V1_PREFIX}/marketing/campaigns` as const;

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

export function productEndpoint(id: string): string {
  return `${PRODUCTS_ENDPOINT}/${encodeURIComponent(id)}`;
}

export function marketingCampaignEndpoint(id: string): string {
  return `${MARKETING_CAMPAIGNS_ENDPOINT}/${encodeURIComponent(id)}`;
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

export const PRODUCT_STRING_LIMITS = {
  name: 200,
  slug: 200,
  description: 4000,
  lead_time_note: 500,
  measurements_text: 500,
  acrylic_color: 100,
  category_id: 200,
  keyword: 200,
} as const;

/**
 * Canonical form used only for validating and enforcing keyword uniqueness.
 * The original value remains available to the administrator and is persisted
 * separately from this normalized representation.
 */
export function normalizeProductKeyword(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export type LeadTimeBasis = "calendar_days" | "business_days" | "unspecified";

export type ProductWebAvailability = "available" | "made_to_order";

export interface ProductVariantInput {
  readonly sort_order: number;
  readonly name: string;
  readonly price_minor_usd: number;
  readonly measurements_text?: string | null;
  readonly acrylic_thickness_mm?: number | null;
  readonly acrylic_color?: string | null;
  readonly is_active?: boolean;
}

export interface QuantityDiscountInput {
  readonly sort_order: number;
  readonly minimum_quantity: number;
  readonly amount_off_minor_usd: number;
  readonly is_active?: boolean;
}

export interface ProductKeyword {
  readonly product_id: string;
  readonly sort_order: number;
  readonly value: string;
  readonly normalized_value: string;
}

export interface CreateProductRequest {
  readonly name: string;
  readonly slug?: string;
  readonly category_id: string;
  readonly description?: string | null;
  readonly base_price_minor_usd: number;
  readonly lead_time_min_days?: number | null;
  readonly lead_time_max_days?: number | null;
  readonly lead_time_basis?: LeadTimeBasis;
  readonly lead_time_note?: string | null;
  readonly is_active?: boolean;
  readonly is_web_visible?: boolean;
  readonly web_available_quantity?: number | null;
  readonly variants?: readonly ProductVariantInput[];
  readonly quantity_discounts?: readonly QuantityDiscountInput[];
  readonly keywords?: readonly string[];
}

export interface PatchProductRequest {
  readonly name?: string;
  readonly slug?: string;
  readonly category_id?: string;
  readonly description?: string | null;
  readonly base_price_minor_usd?: number;
  readonly lead_time_min_days?: number | null;
  readonly lead_time_max_days?: number | null;
  readonly lead_time_basis?: LeadTimeBasis;
  readonly lead_time_note?: string | null;
  readonly is_active?: boolean;
  readonly is_web_visible?: boolean;
  readonly web_available_quantity?: number | null;
  readonly variants?: readonly ProductVariantInput[];
  readonly quantity_discounts?: readonly QuantityDiscountInput[];
  readonly keywords?: readonly string[];
}

export interface ProductVariant {
  readonly id: string;
  readonly product_id: string;
  readonly sort_order: number;
  readonly name: string;
  readonly price_minor_usd: number;
  readonly measurements_text: string | null;
  readonly acrylic_thickness_mm: number | null;
  readonly acrylic_color: string | null;
  readonly is_active: boolean;
}

export interface QuantityDiscount {
  readonly id: string;
  readonly product_id: string;
  readonly sort_order: number;
  readonly minimum_quantity: number;
  readonly amount_off_minor_usd: number;
  readonly is_active: boolean;
}

export interface Product {
  readonly id: string;
  readonly legacy_id: number | null;
  readonly category_id: string;
  readonly name: string;
  readonly slug: string;
  readonly description: string | null;
  readonly base_price_minor_usd: number;
  readonly lead_time_min_days: number | null;
  readonly lead_time_max_days: number | null;
  readonly lead_time_basis: LeadTimeBasis;
  readonly lead_time_note: string | null;
  readonly is_active: boolean;
  readonly is_web_visible: boolean;
  readonly web_available_quantity: number | null;
  readonly revision: number;
  readonly created_at: string;
  readonly updated_at: string;
  readonly variants: readonly ProductVariant[];
  readonly quantity_discounts: readonly QuantityDiscount[];
  readonly keywords: readonly ProductKeyword[];
}

export interface ProductSummary {
  readonly id: string;
  readonly category_id: string;
  readonly name: string;
  readonly slug: string;
  readonly base_price_minor_usd: number;
  readonly is_active: boolean;
  readonly is_web_visible: boolean;
  readonly web_available_quantity: number | null;
  readonly revision: number;
  readonly created_at: string;
  readonly updated_at: string;
  readonly variant_count: number;
}

export interface ProductListQuery {
  readonly q?: string;
  readonly category_id?: string;
  readonly is_active?: boolean;
  readonly is_web_visible?: boolean;
  readonly web_availability?: ProductWebAvailability;
  readonly limit: number;
  readonly offset: number;
}

export interface ProductListResponse {
  readonly products: readonly ProductSummary[];
  readonly total: number;
  readonly limit: number;
  readonly offset: number;
  readonly request_id: string;
}

export interface ProductResponse {
  readonly product: Product;
  readonly request_id: string;
}

export type ProductMediaStatus = "ready" | "pending_delete" | "delete_failed";

export const PRODUCT_MEDIA_STRING_LIMITS = {
  r2_key: 1024,
  bucket_scope: 100,
  mime_type: 100,
  checksum_sha256: 64,
  original_filename: 512,
  alt_text: 1000,
} as const;

export interface MediaObject {
  readonly id: string;
  readonly r2_key: string;
  readonly bucket_scope: string;
  readonly mime_type: string;
  readonly size_bytes: number;
  readonly width: number;
  readonly height: number;
  readonly checksum_sha256: string;
  readonly original_filename: string;
  readonly status: ProductMediaStatus;
  readonly created_by: string;
  readonly created_at: string;
  readonly updated_at: string;
  readonly deleted_at: string | null;
}

export interface ProductMedia {
  readonly product_id: string;
  readonly media_id: string;
  readonly sort_order: number;
  readonly is_cover: boolean;
  readonly alt_text: string | null;
  readonly media: MediaObject;
}

export interface AttachProductMediaRequest {
  readonly product_id: string;
  readonly r2_key: string;
  readonly bucket_scope: string;
  readonly mime_type: string;
  readonly size_bytes: number;
  readonly width: number;
  readonly height: number;
  readonly checksum_sha256: string;
  readonly original_filename: string;
  readonly alt_text?: string | null;
}

export type CreateProductMediaRequest = AttachProductMediaRequest;
export type ProductMediaMetadata = AttachProductMediaRequest;

export interface ProductMediaListResponse {
  readonly media: readonly ProductMedia[];
  readonly request_id: string;
}

export interface ProductMediaResponse {
  readonly media: ProductMedia;
  readonly request_id: string;
}

export type MarketingCampaignChannel = "email";
export type MarketingCampaignStatus = "draft";
export type MarketingCampaignSelection = "all" | "manual";

export const MARKETING_CAMPAIGN_STRING_LIMITS = {
  name: 160,
  subject: 200,
  message: 20_000,
} as const;

export interface MarketingCampaignRecipient {
  readonly campaign_id: string;
  readonly customer_id: string;
  readonly name_snapshot: string;
  readonly email_snapshot: string;
  readonly status: MarketingCampaignStatus;
  readonly error: string | null;
}

export interface MarketingCampaignSummary {
  readonly id: string;
  readonly name: string;
  readonly subject: string;
  readonly channel: MarketingCampaignChannel;
  readonly status: MarketingCampaignStatus;
  readonly selection: MarketingCampaignSelection;
  readonly recipient_count: number;
  readonly revision: number;
  readonly created_by: string;
  readonly updated_by: string;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface MarketingCampaign extends MarketingCampaignSummary {
  readonly message: string;
  readonly recipients: readonly MarketingCampaignRecipient[];
}

export interface CreateMarketingCampaignRequest {
  readonly name: string;
  readonly subject: string;
  readonly message: string;
  readonly selection: MarketingCampaignSelection;
  readonly customer_ids?: readonly string[];
}

export interface PatchMarketingCampaignRequest {
  readonly name?: string;
  readonly subject?: string;
  readonly message?: string;
  readonly selection?: MarketingCampaignSelection;
  readonly customer_ids?: readonly string[];
}

export interface MarketingCampaignListResponse {
  readonly campaigns: readonly MarketingCampaignSummary[];
  readonly request_id: string;
}

export interface MarketingCampaignResponse {
  readonly campaign: MarketingCampaign;
  readonly request_id: string;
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

export function isLeadTimeBasis(value: unknown): value is LeadTimeBasis {
  return value === "calendar_days" || value === "business_days" || value === "unspecified";
}

export function isProductWebAvailability(value: unknown): value is ProductWebAvailability {
  return value === "available" || value === "made_to_order";
}

export function isProductMediaStatus(value: unknown): value is ProductMediaStatus {
  return value === "ready" || value === "pending_delete" || value === "delete_failed";
}

export function isSha256(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

export function isMediaObject(value: unknown): value is MediaObject {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "id",
      "r2_key",
      "bucket_scope",
      "mime_type",
      "size_bytes",
      "width",
      "height",
      "checksum_sha256",
      "original_filename",
      "status",
      "created_by",
      "created_at",
      "updated_at",
      "deleted_at",
    ]) &&
    typeof candidate.id === "string" &&
    typeof candidate.r2_key === "string" &&
    withinLimit(candidate.r2_key, PRODUCT_MEDIA_STRING_LIMITS.r2_key) &&
    typeof candidate.bucket_scope === "string" &&
    withinLimit(candidate.bucket_scope, PRODUCT_MEDIA_STRING_LIMITS.bucket_scope) &&
    typeof candidate.mime_type === "string" &&
    withinLimit(candidate.mime_type, PRODUCT_MEDIA_STRING_LIMITS.mime_type) &&
    isNonNullableInteger(candidate.size_bytes, 1) &&
    isNonNullableInteger(candidate.width, 1) &&
    isNonNullableInteger(candidate.height, 1) &&
    isSha256(candidate.checksum_sha256) &&
    typeof candidate.original_filename === "string" &&
    withinLimit(candidate.original_filename, PRODUCT_MEDIA_STRING_LIMITS.original_filename) &&
    isProductMediaStatus(candidate.status) &&
    typeof candidate.created_by === "string" &&
    typeof candidate.created_at === "string" &&
    typeof candidate.updated_at === "string" &&
    ((candidate.status === "ready" && candidate.deleted_at === null) ||
      ((candidate.status === "pending_delete" || candidate.status === "delete_failed") &&
        typeof candidate.deleted_at === "string"))
  );
}

export function isAttachProductMediaRequest(value: unknown): value is AttachProductMediaRequest {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "product_id",
      "r2_key",
      "bucket_scope",
      "mime_type",
      "size_bytes",
      "width",
      "height",
      "checksum_sha256",
      "original_filename",
      "alt_text",
    ]) &&
    typeof candidate.product_id === "string" &&
    candidate.product_id.trim().length > 0 &&
    typeof candidate.r2_key === "string" &&
    withinLimit(candidate.r2_key, PRODUCT_MEDIA_STRING_LIMITS.r2_key) &&
    typeof candidate.bucket_scope === "string" &&
    withinLimit(candidate.bucket_scope, PRODUCT_MEDIA_STRING_LIMITS.bucket_scope) &&
    typeof candidate.mime_type === "string" &&
    withinLimit(candidate.mime_type, PRODUCT_MEDIA_STRING_LIMITS.mime_type) &&
    isNonNullableInteger(candidate.size_bytes, 1) &&
    isNonNullableInteger(candidate.width, 1) &&
    isNonNullableInteger(candidate.height, 1) &&
    isSha256(candidate.checksum_sha256) &&
    typeof candidate.original_filename === "string" &&
    withinLimit(candidate.original_filename, PRODUCT_MEDIA_STRING_LIMITS.original_filename) &&
    (candidate.alt_text === undefined ||
      candidate.alt_text === null ||
      (typeof candidate.alt_text === "string" &&
        candidate.alt_text.length <= PRODUCT_MEDIA_STRING_LIMITS.alt_text))
  );
}

export const isCreateProductMediaRequest = isAttachProductMediaRequest;

export function isProductMedia(value: unknown): value is ProductMedia {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "product_id",
      "media_id",
      "sort_order",
      "is_cover",
      "alt_text",
      "media",
    ]) &&
    typeof candidate.product_id === "string" &&
    typeof candidate.media_id === "string" &&
    isNonNullableInteger(candidate.sort_order, 0) &&
    typeof candidate.is_cover === "boolean" &&
    (candidate.alt_text === null ||
      (typeof candidate.alt_text === "string" &&
        candidate.alt_text.length <= PRODUCT_MEDIA_STRING_LIMITS.alt_text)) &&
    isMediaObject(candidate.media)
  );
}

export function isProductMediaResponse(value: unknown): value is ProductMediaResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["media", "request_id"]) &&
    typeof candidate.request_id === "string" &&
    isProductMedia(candidate.media)
  );
}

export function isProductMediaListResponse(value: unknown): value is ProductMediaListResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["media", "request_id"]) &&
    typeof candidate.request_id === "string" &&
    Array.isArray(candidate.media) &&
    candidate.media.every(isProductMedia)
  );
}

export function isMarketingCampaignSelection(value: unknown): value is MarketingCampaignSelection {
  return value === "all" || value === "manual";
}

function isMarketingCampaignText(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= limit;
}

function isCustomerIdList(value: unknown, required: boolean): value is readonly string[] {
  if (value === undefined && !required) return true;
  if (!Array.isArray(value) || (required && value.length === 0)) return false;
  const ids = value as unknown[];
  return (
    ids.every((id) => typeof id === "string" && id.trim().length > 0) &&
    new Set(ids.map((id) => (id as string).trim())).size === ids.length
  );
}

export function isCreateMarketingCampaignRequest(
  value: unknown,
): value is CreateMarketingCampaignRequest {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  if (
    !hasOnlyKeys(candidate, ["name", "subject", "message", "selection", "customer_ids"]) ||
    !isMarketingCampaignText(candidate.name, MARKETING_CAMPAIGN_STRING_LIMITS.name) ||
    !isMarketingCampaignText(candidate.subject, MARKETING_CAMPAIGN_STRING_LIMITS.subject) ||
    !isMarketingCampaignText(candidate.message, MARKETING_CAMPAIGN_STRING_LIMITS.message) ||
    !isMarketingCampaignSelection(candidate.selection)
  ) {
    return false;
  }
  if (
    candidate.selection === "all" &&
    candidate.customer_ids !== undefined &&
    (!Array.isArray(candidate.customer_ids) || candidate.customer_ids.length > 0)
  ) {
    return false;
  }
  return isCustomerIdList(candidate.customer_ids, candidate.selection === "manual");
}

export function isPatchMarketingCampaignRequest(
  value: unknown,
): value is PatchMarketingCampaignRequest {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  const keys = Object.keys(candidate);
  if (
    keys.length === 0 ||
    !hasOnlyKeys(candidate, ["name", "subject", "message", "selection", "customer_ids"])
  ) {
    return false;
  }
  if (
    (candidate.name !== undefined &&
      !isMarketingCampaignText(candidate.name, MARKETING_CAMPAIGN_STRING_LIMITS.name)) ||
    (candidate.subject !== undefined &&
      !isMarketingCampaignText(candidate.subject, MARKETING_CAMPAIGN_STRING_LIMITS.subject)) ||
    (candidate.message !== undefined &&
      !isMarketingCampaignText(candidate.message, MARKETING_CAMPAIGN_STRING_LIMITS.message)) ||
    (candidate.selection !== undefined && !isMarketingCampaignSelection(candidate.selection))
  ) {
    return false;
  }
  if (candidate.customer_ids !== undefined && !isCustomerIdList(candidate.customer_ids, false)) {
    return false;
  }
  if (
    candidate.selection === "all" &&
    candidate.customer_ids !== undefined &&
    Array.isArray(candidate.customer_ids) &&
    candidate.customer_ids.length > 0
  ) {
    return false;
  }
  return !(candidate.selection === "manual" && !isCustomerIdList(candidate.customer_ids, true));
}

export function isMarketingCampaignRecipient(value: unknown): value is MarketingCampaignRecipient {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "campaign_id",
      "customer_id",
      "name_snapshot",
      "email_snapshot",
      "status",
      "error",
    ]) &&
    typeof candidate.campaign_id === "string" &&
    typeof candidate.customer_id === "string" &&
    isMarketingCampaignText(candidate.name_snapshot, 500) &&
    typeof candidate.email_snapshot === "string" &&
    isEmail(candidate.email_snapshot) &&
    candidate.status === "draft" &&
    (candidate.error === null || typeof candidate.error === "string")
  );
}

export function isMarketingCampaignSummary(value: unknown): value is MarketingCampaignSummary {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "id",
      "name",
      "subject",
      "channel",
      "status",
      "selection",
      "recipient_count",
      "revision",
      "created_by",
      "updated_by",
      "created_at",
      "updated_at",
    ]) &&
    typeof candidate.id === "string" &&
    isMarketingCampaignText(candidate.name, MARKETING_CAMPAIGN_STRING_LIMITS.name) &&
    isMarketingCampaignText(candidate.subject, MARKETING_CAMPAIGN_STRING_LIMITS.subject) &&
    candidate.channel === "email" &&
    candidate.status === "draft" &&
    isMarketingCampaignSelection(candidate.selection) &&
    isNonNullableInteger(candidate.recipient_count, 0) &&
    isNonNullableInteger(candidate.revision, 1) &&
    typeof candidate.created_by === "string" &&
    typeof candidate.updated_by === "string" &&
    typeof candidate.created_at === "string" &&
    typeof candidate.updated_at === "string"
  );
}

export function isMarketingCampaign(value: unknown): value is MarketingCampaign {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  const { message, recipients, ...summary } = candidate;
  return (
    hasOnlyKeys(candidate, [
      "id",
      "name",
      "subject",
      "channel",
      "status",
      "selection",
      "recipient_count",
      "revision",
      "created_by",
      "updated_by",
      "created_at",
      "updated_at",
      "message",
      "recipients",
    ]) &&
    isMarketingCampaignSummary(summary) &&
    isMarketingCampaignText(message, MARKETING_CAMPAIGN_STRING_LIMITS.message) &&
    Array.isArray(recipients) &&
    recipients.every(isMarketingCampaignRecipient) &&
    candidate.recipient_count === recipients.length
  );
}

export function isMarketingCampaignListResponse(
  value: unknown,
): value is MarketingCampaignListResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["campaigns", "request_id"]) &&
    typeof candidate.request_id === "string" &&
    Array.isArray(candidate.campaigns) &&
    candidate.campaigns.every(isMarketingCampaignSummary)
  );
}

export function isMarketingCampaignResponse(value: unknown): value is MarketingCampaignResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["campaign", "request_id"]) &&
    typeof candidate.request_id === "string" &&
    isMarketingCampaign(candidate.campaign)
  );
}

function isNonNullableInteger(value: unknown, min: number): boolean {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min;
}

function isNullableInteger(value: unknown, min: number): boolean {
  return value === null || isNonNullableInteger(value, min);
}

function isProductVariantInput(value: unknown): value is ProductVariantInput {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "sort_order",
      "name",
      "price_minor_usd",
      "measurements_text",
      "acrylic_thickness_mm",
      "acrylic_color",
      "is_active",
    ]) &&
    isNonNullableInteger(candidate.sort_order, 0) &&
    typeof candidate.name === "string" &&
    withinLimit(candidate.name, PRODUCT_STRING_LIMITS.name) &&
    isNonNullableInteger(candidate.price_minor_usd, 0) &&
    (candidate.measurements_text === undefined ||
      candidate.measurements_text === null ||
      (typeof candidate.measurements_text === "string" &&
        withinLimit(candidate.measurements_text, PRODUCT_STRING_LIMITS.measurements_text))) &&
    (candidate.acrylic_thickness_mm === undefined ||
      isNullableInteger(candidate.acrylic_thickness_mm, 0)) &&
    (candidate.acrylic_color === undefined ||
      candidate.acrylic_color === null ||
      (typeof candidate.acrylic_color === "string" &&
        withinLimit(candidate.acrylic_color, PRODUCT_STRING_LIMITS.acrylic_color))) &&
    (candidate.is_active === undefined || typeof candidate.is_active === "boolean")
  );
}

function isQuantityDiscountInput(value: unknown): value is QuantityDiscountInput {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "sort_order",
      "minimum_quantity",
      "amount_off_minor_usd",
      "is_active",
    ]) &&
    isNonNullableInteger(candidate.sort_order, 0) &&
    isNonNullableInteger(candidate.minimum_quantity, 1) &&
    isNonNullableInteger(candidate.amount_off_minor_usd, 0) &&
    (candidate.is_active === undefined || typeof candidate.is_active === "boolean")
  );
}

function isProductKeywordInput(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    withinLimit(value, PRODUCT_STRING_LIMITS.keyword)
  );
}

function isProductRequestLike(
  value: unknown,
  nullable: boolean,
): value is CreateProductRequest | PatchProductRequest {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  const allowed = new Set([
    "name",
    "slug",
    "category_id",
    "description",
    "base_price_minor_usd",
    "lead_time_min_days",
    "lead_time_max_days",
    "lead_time_basis",
    "lead_time_note",
    "is_active",
    "is_web_visible",
    "web_available_quantity",
    "variants",
    "quantity_discounts",
    "keywords",
  ]);
  if (Object.keys(candidate).some((key) => !allowed.has(key))) return false;

  if (
    candidate.name !== undefined &&
    (typeof candidate.name !== "string" || !withinLimit(candidate.name, PRODUCT_STRING_LIMITS.name))
  ) {
    return false;
  }
  if (
    candidate.slug !== undefined &&
    (typeof candidate.slug !== "string" ||
      !withinLimit(candidate.slug, PRODUCT_STRING_LIMITS.slug) ||
      normalizeProductSlug(candidate.slug) === null)
  ) {
    return false;
  }
  if (
    candidate.category_id !== undefined &&
    (typeof candidate.category_id !== "string" ||
      !withinLimit(candidate.category_id, PRODUCT_STRING_LIMITS.category_id))
  ) {
    return false;
  }
  if (
    candidate.description !== undefined &&
    candidate.description !== null &&
    (typeof candidate.description !== "string" ||
      !withinLimit(candidate.description, PRODUCT_STRING_LIMITS.description))
  ) {
    return false;
  }
  if (
    candidate.base_price_minor_usd !== undefined &&
    !isNonNullableInteger(candidate.base_price_minor_usd, 0)
  ) {
    return false;
  }
  if (
    candidate.lead_time_min_days !== undefined &&
    !isNullableInteger(candidate.lead_time_min_days, 0)
  ) {
    return false;
  }
  if (
    candidate.lead_time_max_days !== undefined &&
    !isNullableInteger(candidate.lead_time_max_days, 0)
  ) {
    return false;
  }
  if (candidate.lead_time_basis !== undefined && !isLeadTimeBasis(candidate.lead_time_basis)) {
    return false;
  }
  if (
    candidate.lead_time_note !== undefined &&
    candidate.lead_time_note !== null &&
    (typeof candidate.lead_time_note !== "string" ||
      !withinLimit(candidate.lead_time_note, PRODUCT_STRING_LIMITS.lead_time_note))
  ) {
    return false;
  }
  if (candidate.is_active !== undefined && typeof candidate.is_active !== "boolean") {
    return false;
  }
  if (candidate.is_web_visible !== undefined && typeof candidate.is_web_visible !== "boolean") {
    return false;
  }
  if (
    candidate.web_available_quantity !== undefined &&
    !isNullableInteger(candidate.web_available_quantity, 0)
  ) {
    return false;
  }
  if (
    candidate.variants !== undefined &&
    (!Array.isArray(candidate.variants) || !candidate.variants.every(isProductVariantInput))
  ) {
    return false;
  }
  if (
    candidate.quantity_discounts !== undefined &&
    (!Array.isArray(candidate.quantity_discounts) ||
      !candidate.quantity_discounts.every(isQuantityDiscountInput))
  ) {
    return false;
  }
  if (candidate.keywords !== undefined) {
    if (!Array.isArray(candidate.keywords) || !candidate.keywords.every(isProductKeywordInput)) {
      return false;
    }
    const normalizedKeywords = candidate.keywords.map((keyword) =>
      normalizeProductKeyword(keyword),
    );
    if (
      normalizedKeywords.some((keyword) => keyword.length === 0) ||
      new Set(normalizedKeywords).size !== normalizedKeywords.length
    ) {
      return false;
    }
  }

  if (!nullable) {
    if (
      typeof candidate.name !== "string" ||
      typeof candidate.category_id !== "string" ||
      !isNonNullableInteger(candidate.base_price_minor_usd, 0)
    ) {
      return false;
    }
  }
  return true;
}

export function isCreateProductRequest(value: unknown): value is CreateProductRequest {
  return isProductRequestLike(value, false);
}

export function isPatchProductRequest(value: unknown): value is PatchProductRequest {
  if (!value || typeof value !== "object") return false;
  return (
    Object.keys(value as Record<string, unknown>).length > 0 && isProductRequestLike(value, true)
  );
}

function isProductVariant(value: unknown): value is ProductVariant {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "id",
      "product_id",
      "sort_order",
      "name",
      "price_minor_usd",
      "measurements_text",
      "acrylic_thickness_mm",
      "acrylic_color",
      "is_active",
    ]) &&
    typeof candidate.id === "string" &&
    typeof candidate.product_id === "string" &&
    isNonNullableInteger(candidate.sort_order, 0) &&
    typeof candidate.name === "string" &&
    withinLimit(candidate.name, PRODUCT_STRING_LIMITS.name) &&
    isNonNullableInteger(candidate.price_minor_usd, 0) &&
    (candidate.measurements_text === null ||
      (typeof candidate.measurements_text === "string" &&
        withinLimit(candidate.measurements_text, PRODUCT_STRING_LIMITS.measurements_text))) &&
    isNullableInteger(candidate.acrylic_thickness_mm, 0) &&
    (candidate.acrylic_color === null ||
      (typeof candidate.acrylic_color === "string" &&
        withinLimit(candidate.acrylic_color, PRODUCT_STRING_LIMITS.acrylic_color))) &&
    typeof candidate.is_active === "boolean"
  );
}

function isQuantityDiscount(value: unknown): value is QuantityDiscount {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "id",
      "product_id",
      "sort_order",
      "minimum_quantity",
      "amount_off_minor_usd",
      "is_active",
    ]) &&
    typeof candidate.id === "string" &&
    typeof candidate.product_id === "string" &&
    isNonNullableInteger(candidate.sort_order, 0) &&
    isNonNullableInteger(candidate.minimum_quantity, 1) &&
    isNonNullableInteger(candidate.amount_off_minor_usd, 0) &&
    typeof candidate.is_active === "boolean"
  );
}

function isProductKeyword(value: unknown): value is ProductKeyword {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["product_id", "sort_order", "value", "normalized_value"]) &&
    typeof candidate.product_id === "string" &&
    isNonNullableInteger(candidate.sort_order, 0) &&
    typeof candidate.value === "string" &&
    candidate.value.trim().length > 0 &&
    withinLimit(candidate.value, PRODUCT_STRING_LIMITS.keyword) &&
    typeof candidate.normalized_value === "string" &&
    candidate.normalized_value === normalizeProductKeyword(candidate.value) &&
    candidate.normalized_value.length > 0 &&
    withinLimit(candidate.normalized_value, PRODUCT_STRING_LIMITS.keyword)
  );
}

export function isProduct(value: unknown): value is Product {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "id",
      "legacy_id",
      "category_id",
      "name",
      "slug",
      "description",
      "base_price_minor_usd",
      "lead_time_min_days",
      "lead_time_max_days",
      "lead_time_basis",
      "lead_time_note",
      "is_active",
      "is_web_visible",
      "web_available_quantity",
      "revision",
      "created_at",
      "updated_at",
      "variants",
      "quantity_discounts",
      "keywords",
    ]) &&
    typeof candidate.id === "string" &&
    (candidate.legacy_id === null ||
      (Number.isSafeInteger(candidate.legacy_id) && Number(candidate.legacy_id) >= 0)) &&
    typeof candidate.category_id === "string" &&
    typeof candidate.name === "string" &&
    withinLimit(candidate.name, PRODUCT_STRING_LIMITS.name) &&
    typeof candidate.slug === "string" &&
    normalizeProductSlug(candidate.slug) === candidate.slug &&
    (candidate.description === null ||
      (typeof candidate.description === "string" &&
        withinLimit(candidate.description, PRODUCT_STRING_LIMITS.description))) &&
    isNonNullableInteger(candidate.base_price_minor_usd, 0) &&
    isNullableInteger(candidate.lead_time_min_days, 0) &&
    isNullableInteger(candidate.lead_time_max_days, 0) &&
    isLeadTimeBasis(candidate.lead_time_basis) &&
    (candidate.lead_time_note === null ||
      (typeof candidate.lead_time_note === "string" &&
        withinLimit(candidate.lead_time_note, PRODUCT_STRING_LIMITS.lead_time_note))) &&
    typeof candidate.is_active === "boolean" &&
    typeof candidate.is_web_visible === "boolean" &&
    isNullableInteger(candidate.web_available_quantity, 0) &&
    isNonNullableInteger(candidate.revision, 1) &&
    typeof candidate.created_at === "string" &&
    typeof candidate.updated_at === "string" &&
    Array.isArray(candidate.variants) &&
    candidate.variants.every(isProductVariant) &&
    Array.isArray(candidate.quantity_discounts) &&
    candidate.quantity_discounts.every(isQuantityDiscount) &&
    Array.isArray(candidate.keywords) &&
    candidate.keywords.every(isProductKeyword) &&
    new Set((candidate.keywords as ProductKeyword[]).map((keyword) => keyword.normalized_value))
      .size === candidate.keywords.length
  );
}

export function isProductResponse(value: unknown): value is ProductResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["product", "request_id"]) &&
    typeof candidate.request_id === "string" &&
    isProduct(candidate.product)
  );
}

export function isProductSummary(value: unknown): value is ProductSummary {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "id",
      "category_id",
      "name",
      "slug",
      "base_price_minor_usd",
      "is_active",
      "is_web_visible",
      "web_available_quantity",
      "revision",
      "created_at",
      "updated_at",
      "variant_count",
    ]) &&
    typeof candidate.id === "string" &&
    typeof candidate.category_id === "string" &&
    typeof candidate.name === "string" &&
    withinLimit(candidate.name, PRODUCT_STRING_LIMITS.name) &&
    typeof candidate.slug === "string" &&
    normalizeProductSlug(candidate.slug) === candidate.slug &&
    isNonNullableInteger(candidate.base_price_minor_usd, 0) &&
    typeof candidate.is_active === "boolean" &&
    typeof candidate.is_web_visible === "boolean" &&
    isNullableInteger(candidate.web_available_quantity, 0) &&
    isNonNullableInteger(candidate.revision, 1) &&
    typeof candidate.created_at === "string" &&
    typeof candidate.updated_at === "string" &&
    isNonNullableInteger(candidate.variant_count, 0)
  );
}

export function isProductListResponse(value: unknown): value is ProductListResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["products", "total", "limit", "offset", "request_id"]) &&
    typeof candidate.request_id === "string" &&
    Array.isArray(candidate.products) &&
    candidate.products.every(isProductSummary) &&
    isNonNullableInteger(candidate.total, 0) &&
    isNonNullableInteger(candidate.limit, 1) &&
    Number(candidate.limit) <= 100 &&
    isNonNullableInteger(candidate.offset, 0)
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

export function parseProductListQuery(params: URLSearchParams): ProductListQuery | undefined {
  const allowed = new Set([
    "q",
    "category_id",
    "is_active",
    "is_web_visible",
    "web_availability",
    "limit",
    "offset",
  ]);
  const seen = new Set<string>();
  for (const key of params.keys()) {
    if (!allowed.has(key) || seen.has(key)) return undefined;
    seen.add(key);
  }

  const rawQ = params.get("q");
  const q = rawQ === null ? undefined : rawQ.trim();
  if (q !== undefined && q.length > 100) return undefined;

  const rawCategoryId = params.get("category_id");
  const categoryId = rawCategoryId === null ? undefined : rawCategoryId.trim();
  if (
    categoryId !== undefined &&
    (categoryId.length === 0 || categoryId.length > PRODUCT_STRING_LIMITS.category_id)
  ) {
    return undefined;
  }

  const isActive = parseBooleanParam(params.get("is_active"));
  const isWebVisible = parseBooleanParam(params.get("is_web_visible"));
  if (
    (params.has("is_active") && isActive === undefined) ||
    (params.has("is_web_visible") && isWebVisible === undefined)
  ) {
    return undefined;
  }

  const rawWebAvailability = params.get("web_availability");
  const webAvailability =
    rawWebAvailability === null || rawWebAvailability === "" ? undefined : rawWebAvailability;
  if (webAvailability !== undefined && !isProductWebAvailability(webAvailability)) {
    return undefined;
  }

  const limit = parseIntegerParam(params.get("limit"), 50);
  const offset = parseIntegerParam(params.get("offset"), 0);
  if (limit === undefined || limit < 1 || limit > 100 || offset === undefined || offset < 0) {
    return undefined;
  }

  return {
    q: q || undefined,
    category_id: categoryId,
    is_active: isActive,
    is_web_visible: isWebVisible,
    web_availability: webAvailability,
    limit,
    offset,
  };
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

function parseBooleanParam(value: string | null): boolean | undefined {
  if (value === null) return undefined;
  if (value === "true") return true;
  if (value === "false") return false;
  return undefined;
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
