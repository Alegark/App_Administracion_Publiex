import { normalizeCustomerPhone } from "./customer-phone";
import { normalizeCategorySlug } from "./category-slug";
import { normalizeProductKeyword, normalizeProductSlug } from "./product-slug";

export { normalizeCustomerPhone };
export { normalizeCategorySlug };
export { normalizeProductKeyword, normalizeProductSlug };

export const API_V1_PREFIX = "/api/v1" as const;
export const HEALTH_ENDPOINT = `${API_V1_PREFIX}/health` as const;
export const SESSION_ENDPOINT = `${API_V1_PREFIX}/session` as const;
export const CONTROL_ENDPOINT = `${API_V1_PREFIX}/control` as const;
export const CONTROL_SETTINGS_ENDPOINT = `${API_V1_PREFIX}/control/settings` as const;
export const CUSTOMERS_ENDPOINT = `${API_V1_PREFIX}/customers` as const;
export const CATEGORIES_ENDPOINT = `${API_V1_PREFIX}/categories` as const;
export const PRODUCTS_ENDPOINT = `${API_V1_PREFIX}/products` as const;
export const BANNERS_ENDPOINT = `${API_V1_PREFIX}/banners` as const;
export const MEDIA_ENDPOINT = `${API_V1_PREFIX}/media` as const;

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

export function productMediaEndpoint(id: string): string {
  return `${productEndpoint(id)}/media`;
}

export function productMediaItemEndpoint(productId: string, mediaId: string): string {
  return `${productMediaEndpoint(productId)}/${encodeURIComponent(mediaId)}`;
}

export function bannerEndpoint(id: string): string {
  return `${BANNERS_ENDPOINT}/${encodeURIComponent(id)}`;
}

export function bannerMediaEndpoint(id: string): string {
  return `${bannerEndpoint(id)}/media`;
}

export function bannerMediaItemEndpoint(bannerId: string, mediaId: string): string {
  return `${bannerMediaEndpoint(bannerId)}/${encodeURIComponent(mediaId)}`;
}

export function mediaEndpoint(id: string): string {
  return `${MEDIA_ENDPOINT}/${encodeURIComponent(id)}`;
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

export type ProductLeadTimeBasis = "calendar_days" | "business_days" | "unspecified";
export type ProductVisibilityFilter = "all" | "web" | "internal";
export type ProductAvailabilityFilter = "all" | "encargo";

export const PRODUCT_STRING_LIMITS = {
  name: 200,
  slug: 200,
  description: 4000,
  lead_time_note: 500,
  variant_name: 200,
  measurements_text: 300,
  acrylic_color: 100,
  keyword: 100,
} as const;

export const PRODUCT_COLLECTION_LIMITS = {
  variants: 50,
  keywords: 50,
  quantity_discounts: 20,
} as const;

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

export interface ProductKeyword {
  readonly product_id: string;
  readonly sort_order: number;
  readonly value: string;
  readonly normalized_value: string;
}

export interface QuantityDiscount {
  readonly id: string;
  readonly product_id: string;
  readonly sort_order: number;
  readonly minimum_quantity: number;
  readonly amount_off_minor_usd: number;
  readonly is_active: boolean;
}

export interface ProductSummary {
  readonly id: string;
  readonly legacy_id: number | null;
  readonly category_id: string;
  readonly category_name: string;
  readonly name: string;
  readonly slug: string;
  readonly base_price_minor_usd: number;
  readonly is_active: boolean;
  readonly is_web_visible: boolean;
  readonly web_available_quantity: number | null;
  readonly variant_count: number;
  readonly keyword_count: number;
  readonly quantity_discount_count: number;
  readonly revision: number;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface Product extends ProductSummary {
  readonly description: string | null;
  readonly lead_time_min_days: number | null;
  readonly lead_time_max_days: number | null;
  readonly lead_time_basis: ProductLeadTimeBasis;
  readonly lead_time_note: string | null;
  readonly variants: readonly ProductVariant[];
  readonly keywords: readonly ProductKeyword[];
  readonly quantity_discounts: readonly QuantityDiscount[];
}

export interface ProductVariantInput {
  readonly id?: string;
  readonly name: string;
  readonly price_minor_usd: number;
  readonly measurements_text?: string | null;
  readonly acrylic_thickness_mm?: number | null;
  readonly acrylic_color?: string | null;
  readonly is_active?: boolean;
}

export interface QuantityDiscountInput {
  readonly id?: string;
  readonly minimum_quantity: number;
  readonly amount_off_minor_usd: number;
  readonly is_active?: boolean;
}

export interface CreateProductRequest {
  readonly category_id: string;
  readonly name: string;
  readonly slug?: string;
  readonly description?: string | null;
  readonly base_price_minor_usd: number;
  readonly lead_time_min_days?: number | null;
  readonly lead_time_max_days?: number | null;
  readonly lead_time_basis?: ProductLeadTimeBasis;
  readonly lead_time_note?: string | null;
  readonly is_active?: boolean;
  readonly is_web_visible?: boolean;
  readonly web_available_quantity?: number | null;
  readonly variants?: readonly ProductVariantInput[];
  readonly keywords?: readonly string[];
  readonly quantity_discounts?: readonly QuantityDiscountInput[];
}

export interface PatchProductRequest {
  readonly category_id?: string;
  readonly name?: string;
  readonly slug?: string;
  readonly description?: string | null;
  readonly base_price_minor_usd?: number;
  readonly lead_time_min_days?: number | null;
  readonly lead_time_max_days?: number | null;
  readonly lead_time_basis?: ProductLeadTimeBasis;
  readonly lead_time_note?: string | null;
  readonly is_active?: boolean;
  readonly is_web_visible?: boolean;
  readonly web_available_quantity?: number | null;
  readonly variants?: readonly ProductVariantInput[];
  readonly keywords?: readonly string[];
  readonly quantity_discounts?: readonly QuantityDiscountInput[];
}

export interface ProductListQuery {
  readonly q?: string;
  readonly visibility: ProductVisibilityFilter;
  readonly availability: ProductAvailabilityFilter;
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

export type MediaStatus = "ready" | "deleted" | "error";

export interface MediaObject {
  readonly id: string;
  readonly r2_key: string;
  readonly mime_type: string;
  readonly size_bytes: number;
  readonly width: number | null;
  readonly height: number | null;
  readonly checksum_sha256: string;
  readonly original_filename: string;
  readonly status: MediaStatus;
  readonly alt_text: string | null;
  readonly sort_order: number;
  readonly is_cover: boolean;
  readonly url: string;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface ProductMediaResponse {
  readonly media: readonly MediaObject[];
  readonly request_id: string;
}

export interface PatchMediaRequest {
  readonly sort_order?: number;
  readonly is_cover?: boolean;
  readonly alt_text?: string | null;
}

export interface Banner {
  readonly id: string;
  readonly legacy_id: string | null;
  readonly title: string;
  readonly product_id: string | null;
  readonly link_url: string | null;
  readonly position: number;
  readonly is_active: boolean;
  readonly revision: number;
  readonly media: readonly MediaObject[];
  readonly created_at: string;
  readonly updated_at: string;
}

export interface BannerListResponse {
  readonly banners: readonly Banner[];
  readonly request_id: string;
}

export interface BannerResponse {
  readonly banner: Banner;
  readonly request_id: string;
}

export interface CreateBannerRequest {
  readonly title: string;
  readonly product_id?: string | null;
  readonly link_url?: string | null;
  readonly position?: number;
  readonly is_active?: boolean;
}

export interface PatchBannerRequest {
  readonly title?: string;
  readonly product_id?: string | null;
  readonly link_url?: string | null;
  readonly position?: number;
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

export function isCreateProductRequest(value: unknown): value is CreateProductRequest {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  if (
    !hasOnlyKeys(candidate, [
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
      "variants",
      "keywords",
      "quantity_discounts",
    ])
  ) {
    return false;
  }

  return (
    typeof candidate.category_id === "string" &&
    candidate.category_id.trim().length > 0 &&
    validProductFields(candidate, false) &&
    validProductCollections(candidate)
  );
}

export function isPatchProductRequest(value: unknown): value is PatchProductRequest {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  if (Object.keys(candidate).length === 0) return false;
  if (
    !hasOnlyKeys(candidate, [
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
      "variants",
      "keywords",
      "quantity_discounts",
    ])
  ) {
    return false;
  }

  return validProductFields(candidate, true) && validProductCollections(candidate);
}

export function parseProductListQuery(params: URLSearchParams): ProductListQuery | undefined {
  const rawQ = params.get("q");
  const q = rawQ === null ? undefined : rawQ.trim();
  if (q !== undefined && q.length > 100) return undefined;

  const visibility = params.get("visibility") ?? "all";
  const availability = params.get("availability") ?? "all";
  if (visibility !== "all" && visibility !== "web" && visibility !== "internal") return undefined;
  if (availability !== "all" && availability !== "encargo") return undefined;

  const limit = parseIntegerParam(params.get("limit"), 50);
  const offset = parseIntegerParam(params.get("offset"), 0);
  if (limit === undefined || limit < 1 || limit > 100 || offset === undefined || offset < 0) {
    return undefined;
  }

  return {
    q: q || undefined,
    visibility,
    availability,
    limit,
    offset,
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

export function isProductVariant(value: unknown): value is ProductVariant {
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
    isNonNegativeInteger(candidate.sort_order) &&
    typeof candidate.name === "string" &&
    withinLimit(candidate.name, PRODUCT_STRING_LIMITS.variant_name) &&
    isNonNegativeInteger(candidate.price_minor_usd) &&
    (candidate.measurements_text === undefined ||
      isNullableBoundedString(
        candidate.measurements_text,
        PRODUCT_STRING_LIMITS.measurements_text,
      )) &&
    (candidate.acrylic_thickness_mm === undefined ||
      isNullableNonNegativeInteger(candidate.acrylic_thickness_mm)) &&
    (candidate.acrylic_color === undefined ||
      isNullableBoundedString(candidate.acrylic_color, PRODUCT_STRING_LIMITS.acrylic_color)) &&
    typeof candidate.is_active === "boolean"
  );
}

export function isProductKeyword(value: unknown): value is ProductKeyword {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["product_id", "sort_order", "value", "normalized_value"]) &&
    typeof candidate.product_id === "string" &&
    isNonNegativeInteger(candidate.sort_order) &&
    typeof candidate.value === "string" &&
    withinLimit(candidate.value, PRODUCT_STRING_LIMITS.keyword) &&
    typeof candidate.normalized_value === "string" &&
    withinLimit(candidate.normalized_value, PRODUCT_STRING_LIMITS.keyword) &&
    normalizeProductKeyword(candidate.value) === candidate.normalized_value
  );
}

export function isQuantityDiscount(value: unknown): value is QuantityDiscount {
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
    isNonNegativeInteger(candidate.sort_order) &&
    isPositiveInteger(candidate.minimum_quantity) &&
    isNonNegativeInteger(candidate.amount_off_minor_usd) &&
    typeof candidate.is_active === "boolean"
  );
}

export function isProductSummary(value: unknown): value is ProductSummary {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "id",
      "legacy_id",
      "category_id",
      "category_name",
      "name",
      "slug",
      "base_price_minor_usd",
      "is_active",
      "is_web_visible",
      "web_available_quantity",
      "variant_count",
      "keyword_count",
      "quantity_discount_count",
      "revision",
      "created_at",
      "updated_at",
    ]) && isProductSummaryFields(candidate)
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
      "category_name",
      "name",
      "slug",
      "base_price_minor_usd",
      "is_active",
      "is_web_visible",
      "web_available_quantity",
      "variant_count",
      "keyword_count",
      "quantity_discount_count",
      "revision",
      "created_at",
      "updated_at",
      "description",
      "lead_time_min_days",
      "lead_time_max_days",
      "lead_time_basis",
      "lead_time_note",
      "variants",
      "keywords",
      "quantity_discounts",
    ]) &&
    isProductSummaryFields(candidate) &&
    isNullableBoundedString(candidate.description, PRODUCT_STRING_LIMITS.description) &&
    isNullableNonNegativeInteger(candidate.lead_time_min_days) &&
    isNullableNonNegativeInteger(candidate.lead_time_max_days) &&
    isProductLeadTimeBasis(candidate.lead_time_basis) &&
    isNullableBoundedString(candidate.lead_time_note, PRODUCT_STRING_LIMITS.lead_time_note) &&
    Array.isArray(candidate.variants) &&
    candidate.variants.length <= PRODUCT_COLLECTION_LIMITS.variants &&
    candidate.variants.every(isProductVariant) &&
    Array.isArray(candidate.keywords) &&
    candidate.keywords.length <= PRODUCT_COLLECTION_LIMITS.keywords &&
    candidate.keywords.every(isProductKeyword) &&
    Array.isArray(candidate.quantity_discounts) &&
    candidate.quantity_discounts.length <= PRODUCT_COLLECTION_LIMITS.quantity_discounts &&
    candidate.quantity_discounts.every(isQuantityDiscount)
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

export function isProductListResponse(value: unknown): value is ProductListResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["products", "total", "limit", "offset", "request_id"]) &&
    typeof candidate.request_id === "string" &&
    Array.isArray(candidate.products) &&
    candidate.products.every(isProductSummary) &&
    isNonNegativeInteger(candidate.total) &&
    Number.isSafeInteger(candidate.limit) &&
    Number(candidate.limit) >= 1 &&
    Number(candidate.limit) <= 100 &&
    isNonNegativeInteger(candidate.offset)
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

function isProductSummaryFields(candidate: Record<string, unknown>): boolean {
  return (
    typeof candidate.id === "string" &&
    isNullableNonNegativeInteger(candidate.legacy_id) &&
    typeof candidate.category_id === "string" &&
    typeof candidate.category_name === "string" &&
    withinLimit(candidate.category_name, CATEGORY_STRING_LIMITS.name) &&
    typeof candidate.name === "string" &&
    withinLimit(candidate.name, PRODUCT_STRING_LIMITS.name) &&
    typeof candidate.slug === "string" &&
    normalizeProductSlug(candidate.slug) === candidate.slug &&
    isNonNegativeInteger(candidate.base_price_minor_usd) &&
    typeof candidate.is_active === "boolean" &&
    typeof candidate.is_web_visible === "boolean" &&
    isNullableNonNegativeInteger(candidate.web_available_quantity) &&
    isNonNegativeInteger(candidate.variant_count) &&
    isNonNegativeInteger(candidate.keyword_count) &&
    isNonNegativeInteger(candidate.quantity_discount_count) &&
    isPositiveInteger(candidate.revision) &&
    typeof candidate.created_at === "string" &&
    typeof candidate.updated_at === "string"
  );
}

function validProductFields(candidate: Record<string, unknown>, nullable: boolean): boolean {
  if (
    (!nullable &&
      (typeof candidate.name !== "string" ||
        !withinLimit(candidate.name, PRODUCT_STRING_LIMITS.name))) ||
    ("name" in candidate &&
      (typeof candidate.name !== "string" ||
        !withinLimit(candidate.name, PRODUCT_STRING_LIMITS.name)))
  ) {
    return false;
  }
  if (
    "slug" in candidate &&
    (typeof candidate.slug !== "string" ||
      !withinLimit(candidate.slug, PRODUCT_STRING_LIMITS.slug) ||
      normalizeProductSlug(candidate.slug) === null)
  ) {
    return false;
  }
  if (
    "description" in candidate &&
    !isNullableOrBoundedString(candidate.description, PRODUCT_STRING_LIMITS.description, nullable)
  ) {
    return false;
  }
  if (
    "base_price_minor_usd" in candidate &&
    !isNonNegativeInteger(candidate.base_price_minor_usd)
  ) {
    return false;
  }
  for (const field of ["lead_time_min_days", "lead_time_max_days"] as const) {
    if (field in candidate && !isNullableNonNegativeInteger(candidate[field])) return false;
  }
  if ("lead_time_basis" in candidate && !isProductLeadTimeBasis(candidate.lead_time_basis)) {
    return false;
  }
  if (
    "lead_time_note" in candidate &&
    !isNullableOrBoundedString(
      candidate.lead_time_note,
      PRODUCT_STRING_LIMITS.lead_time_note,
      nullable,
    )
  ) {
    return false;
  }
  if (
    "category_id" in candidate &&
    (typeof candidate.category_id !== "string" || candidate.category_id.trim().length === 0)
  ) {
    return false;
  }
  if ("is_active" in candidate && typeof candidate.is_active !== "boolean") return false;
  if ("is_web_visible" in candidate && typeof candidate.is_web_visible !== "boolean") return false;
  if (
    "web_available_quantity" in candidate &&
    !isNullableNonNegativeInteger(candidate.web_available_quantity)
  ) {
    return false;
  }
  if (!nullable && !isNonNegativeInteger(candidate.base_price_minor_usd)) return false;
  return true;
}

function validProductCollections(candidate: Record<string, unknown>): boolean {
  if ("variants" in candidate) {
    if (
      !Array.isArray(candidate.variants) ||
      candidate.variants.length > PRODUCT_COLLECTION_LIMITS.variants
    ) {
      return false;
    }
    if (!candidate.variants.every(isProductVariantInput)) return false;
  }
  if ("keywords" in candidate) {
    if (
      !Array.isArray(candidate.keywords) ||
      candidate.keywords.length > PRODUCT_COLLECTION_LIMITS.keywords
    ) {
      return false;
    }
    if (
      !candidate.keywords.every(
        (keyword) =>
          typeof keyword === "string" && withinLimit(keyword, PRODUCT_STRING_LIMITS.keyword),
      )
    ) {
      return false;
    }
  }
  if ("quantity_discounts" in candidate) {
    if (
      !Array.isArray(candidate.quantity_discounts) ||
      candidate.quantity_discounts.length > PRODUCT_COLLECTION_LIMITS.quantity_discounts
    ) {
      return false;
    }
    if (!candidate.quantity_discounts.every(isQuantityDiscountInput)) return false;
  }
  return true;
}

function isProductVariantInput(value: unknown): value is ProductVariantInput {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "id",
      "name",
      "price_minor_usd",
      "measurements_text",
      "acrylic_thickness_mm",
      "acrylic_color",
      "is_active",
    ]) &&
    (candidate.id === undefined || typeof candidate.id === "string") &&
    typeof candidate.name === "string" &&
    withinLimit(candidate.name, PRODUCT_STRING_LIMITS.variant_name) &&
    isNonNegativeInteger(candidate.price_minor_usd) &&
    (candidate.measurements_text === undefined ||
      isNullableBoundedString(
        candidate.measurements_text,
        PRODUCT_STRING_LIMITS.measurements_text,
      )) &&
    (candidate.acrylic_thickness_mm === undefined ||
      isNullableNonNegativeInteger(candidate.acrylic_thickness_mm)) &&
    (candidate.acrylic_color === undefined ||
      isNullableBoundedString(candidate.acrylic_color, PRODUCT_STRING_LIMITS.acrylic_color)) &&
    (candidate.is_active === undefined || typeof candidate.is_active === "boolean")
  );
}

function isQuantityDiscountInput(value: unknown): value is QuantityDiscountInput {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["id", "minimum_quantity", "amount_off_minor_usd", "is_active"]) &&
    (candidate.id === undefined || typeof candidate.id === "string") &&
    isPositiveInteger(candidate.minimum_quantity) &&
    isNonNegativeInteger(candidate.amount_off_minor_usd) &&
    (candidate.is_active === undefined || typeof candidate.is_active === "boolean")
  );
}

function isProductLeadTimeBasis(value: unknown): value is ProductLeadTimeBasis {
  return value === "calendar_days" || value === "business_days" || value === "unspecified";
}

function isNonNegativeInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

function isPositiveInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) > 0;
}

function isNullableNonNegativeInteger(value: unknown): value is number | null {
  return value === null || isNonNegativeInteger(value);
}

function isNullableBoundedString(value: unknown, limit: number): value is string | null {
  return value === null || (typeof value === "string" && value.length <= limit);
}

function isNullableOrBoundedString(value: unknown, limit: number, nullable: boolean): boolean {
  if (value === null) return nullable;
  return typeof value === "string" && value.length <= limit;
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

export function isPatchMediaRequest(value: unknown): value is PatchMediaRequest {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  const keys = Object.keys(candidate);
  if (keys.length === 0 || !hasOnlyKeys(candidate, ["sort_order", "is_cover", "alt_text"])) {
    return false;
  }
  return (
    (candidate.sort_order === undefined || isNonNegativeInteger(candidate.sort_order)) &&
    (candidate.is_cover === undefined || typeof candidate.is_cover === "boolean") &&
    (candidate.alt_text === undefined ||
      candidate.alt_text === null ||
      (typeof candidate.alt_text === "string" && candidate.alt_text.length <= 500))
  );
}

export function isCreateBannerRequest(value: unknown): value is CreateBannerRequest {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["title", "product_id", "link_url", "position", "is_active"]) &&
    typeof candidate.title === "string" &&
    candidate.title.trim().length > 0 &&
    candidate.title.length <= 200 &&
    (candidate.product_id === undefined ||
      candidate.product_id === null ||
      typeof candidate.product_id === "string") &&
    (candidate.link_url === undefined ||
      candidate.link_url === null ||
      (typeof candidate.link_url === "string" && candidate.link_url.length <= 1000)) &&
    (candidate.position === undefined || isNonNegativeInteger(candidate.position)) &&
    (candidate.is_active === undefined || typeof candidate.is_active === "boolean")
  );
}

export function isPatchBannerRequest(value: unknown): value is PatchBannerRequest {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  const keys = Object.keys(candidate);
  return (
    keys.length > 0 &&
    hasOnlyKeys(candidate, ["title", "product_id", "link_url", "position", "is_active"]) &&
    (candidate.title === undefined ||
      (typeof candidate.title === "string" &&
        candidate.title.trim().length > 0 &&
        candidate.title.length <= 200)) &&
    (candidate.product_id === undefined ||
      candidate.product_id === null ||
      typeof candidate.product_id === "string") &&
    (candidate.link_url === undefined ||
      candidate.link_url === null ||
      (typeof candidate.link_url === "string" && candidate.link_url.length <= 1000)) &&
    (candidate.position === undefined || isNonNegativeInteger(candidate.position)) &&
    (candidate.is_active === undefined || typeof candidate.is_active === "boolean")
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
