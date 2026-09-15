import { normalizeCustomerPhone } from "./customer-phone";
import { normalizeCategorySlug, normalizeProductSlug } from "./category-slug";
import { isMillimeters } from "./catalog-thickness";
import {
  isMarketingAudienceFilter,
  type MarketingAudienceFilter,
} from "./marketing-audience-validators";
import { WEBSITE_BANNERS_ENDPOINT } from "./banner-validators";

export {
  API_ERROR_CODES,
  API_ERROR_LIMITS,
  API_VALIDATION_RULES,
  isApiErrorBody,
  isApiErrorCode,
  isApiValidationIssue,
  type ApiError,
  type ApiErrorBody,
  type ApiErrorCode,
  type ApiValidationIssue,
  type ApiValidationRule,
} from "./api-errors";

export { normalizeCustomerPhone };
export { normalizeCategorySlug };
export { normalizeProductSlug };
export {
  PUBLIC_QUOTE_CHECKOUT_ENDPOINT,
  PUBLIC_QUOTE_CHECKOUT_SCOPE,
  PUBLIC_QUOTE_CHECKOUT_LIMITS,
  isPublicQuoteCheckoutRequest,
  isPublicQuoteCheckoutLine,
  isPublicQuoteCheckoutResult,
  type PublicQuoteCheckoutDisplayCurrency,
  type PublicQuoteCheckoutErrorCode,
  type PublicQuoteCheckoutItem,
  type PublicQuoteCheckoutLine,
  type PublicQuoteCheckoutRequest,
  type PublicQuoteCheckoutResult,
} from "./public-quote-checkout";
export {
  isMillimeters,
  micrometersToMillimeters,
  millimetersToMicrometers,
} from "./catalog-thickness";

export {
  PAYMENT_STRING_LIMITS,
  isPayment,
  isPaymentMethod,
  isPaymentCurrency,
  isCreatePaymentRequest,
  isPaymentListResponse,
  isPaymentListItem,
  isPaymentPageResponse,
  parsePaymentListQuery,
  isPaymentResponse,
  isPaymentMethodListResponse,
  isOrderBalanceResponse,
  type Payment,
  type PaymentMethod,
  type PaymentCurrency,
  type CreatePaymentRequest,
  type PaymentListResponse,
  type PaymentListItem,
  type PaymentListQuery,
  type PaymentPageResponse,
  type PaymentResponse,
  type PaymentMethodListResponse,
  type OrderBalanceSnapshot,
  type OrderBalanceResponse,
} from "./payment-validators";

export {
  isCreateReceiptRequest,
  isReceipt,
  isReceiptItem,
  isReceiptResponse,
  type CreateReceiptRequest,
  type Receipt,
  type ReceiptItem,
  type ReceiptResponse,
} from "./receipt-validators";

export {
  isDocumentFile,
  isDocumentFileListResponse,
  isDocumentFileResponse,
  type DocumentFile,
  type DocumentFileListResponse,
  type DocumentFileResponse,
  type DocumentFileStatus,
  type DocumentFileType,
} from "./document-file-validators";

export {
  COMPANY_PROFILE_ENDPOINT,
  DOCUMENT_SETTINGS_ENDPOINT,
  COMPANY_PROFILE_LIMITS,
  DOCUMENT_SETTINGS_LIMITS,
  isCompanyProfileResponse,
  isDocumentSettingsResponse,
  isUpdateCompanyProfileRequest,
  isUpdateDocumentSettingsRequest,
  validateCompanyProfileRequest,
  validateDocumentSettingsRequest,
  type CompanyProfile,
  type CompanyProfileResponse,
  type UpdateCompanyProfileRequest,
  type DocumentType,
  type DocumentSequence,
  type DocumentSequenceInput,
  type DocumentSettings,
  type DocumentSettingsResponse,
  type UpdateDocumentSettingsRequest,
} from "./settings-validators";

export {
  PAYMENT_METHOD_SETTINGS_LIMITS,
  REMINDER_SETTINGS_LIMITS,
  isPaymentMethodSettingsResponse,
  isReminderSettingsResponse,
  isUpdatePaymentMethodSettingsRequest,
  isUpdateReminderSettingsRequest,
  validatePaymentMethodSettingsRequest,
  validateReminderSettingsRequest,
  type PaymentMethodAccount,
  type PaymentMethodAdmin,
  type PaymentMethodSettings,
  type PaymentMethodSettingsResponse,
  type ReminderSettings,
  type ReminderSettingsResponse,
  type UpdatePaymentMethodAccountRequest,
  type UpdatePaymentMethodRequest,
  type UpdatePaymentMethodSettingsRequest,
  type UpdateReminderSettingsRequest,
} from "./payment-settings-validators";

export {
  EXPORT_SETTINGS_LIMITS,
  isExportSettingsResponse,
  isUpdateExportSettingsRequest,
  validateExportSettingsRequest,
  type ExportSettings,
  type ExportSettingsResponse,
  type UpdateExportSettingsRequest,
} from "./export-settings-validators";

export {
  QUOTE_RETENTION_GRACE_OPTIONS,
  QUOTE_RETENTION_MONTH_OPTIONS,
  QUOTE_RETENTION_SETTINGS_ENDPOINT,
  isQuoteRetentionGraceDays,
  isQuoteRetentionMonths,
  isQuoteRetentionSettingsResponse,
  isUpdateQuoteRetentionSettingsRequest,
  validateQuoteRetentionSettingsRequest,
  type QuoteRetentionGraceDays,
  type QuoteRetentionMonths,
  type QuoteRetentionSettings,
  type QuoteRetentionSettingsResponse,
  type UpdateQuoteRetentionSettingsRequest,
} from "./quote-retention-validators";

export {
  WEBSITE_ENDPOINT,
  WEBSITE_RATE_ENDPOINT,
  WEBSITE_PUBLICATION_ENDPOINT,
  WEBSITE_STRING_LIMITS,
  isUpdateWebsitePublicationRequest,
  isUpdateWebsiteRateRequest,
  isWebsiteOverviewResponse,
  isWebsitePublicationResponse,
  isWebsiteRateResponse,
  validateWebsiteRateRequest,
  type UpdateWebsitePublicationRequest,
  type UpdateWebsiteRateRequest,
  type WebsiteOverviewResponse,
  type WebsitePublication,
  type WebsitePublicationResponse,
  type WebsitePublicationStatus,
  type WebsiteRate,
  type WebsiteRateHistoryEntry,
  type WebsiteRateResponse,
} from "./website-validators";

export {
  WEBSITE_BANNERS_ENDPOINT,
  WEBSITE_BANNERS_ORDER_ENDPOINT,
  WEBSITE_BANNER_LIMITS,
  isCreateWebsiteBannerRequest,
  isPatchWebsiteBannerRequest,
  isReorderWebsiteBannersRequest,
  isWebsiteBannerListResponse,
  isWebsiteBannerOrderResponse,
  isWebsiteBannerResponse,
  type CreateWebsiteBannerRequest,
  type PatchWebsiteBannerRequest,
  type ReorderWebsiteBannersRequest,
  type WebsiteBanner,
  type WebsiteBannerListResponse,
  type WebsiteBannerOrderResponse,
  type WebsiteBannerResponse,
} from "./banner-validators";

export {
  CATALOG_ENDPOINT,
  CATALOG_CATEGORIES_ENDPOINT,
  CATALOG_PRODUCTS_ENDPOINT,
  CATALOG_EXCHANGE_RATE_ENDPOINT,
  CATALOG_BANNERS_ENDPOINT,
  CATALOG_LIMITS,
  isCatalogBannerListResponse,
  isCatalogCategoryListResponse,
  isCatalogExchangeRateResponse,
  isCatalogProductListResponse,
  isCatalogProductResponse,
  parseCatalogProductListQuery,
  type CatalogCategory,
  type CatalogCategoryListResponse,
  type CatalogBanner,
  type CatalogBannerListResponse,
  type CatalogExchangeRate,
  type CatalogExchangeRateResponse,
  type CatalogLeadTimeBasis,
  type CatalogProductDetail,
  type CatalogProductImage,
  type CatalogProductListQuery,
  type CatalogProductListResponse,
  type CatalogProductResponse,
  type CatalogProductSummary,
  type CatalogProductVariant,
  type CatalogQuantityDiscount,
} from "./catalog-validators";

export {
  isDashboardResponse,
  parseDashboardQuery,
  type DashboardActivity,
  type DashboardActivityKind,
  type DashboardAttentionAction,
  type DashboardAttentionItem,
  type DashboardAttentionKey,
  type DashboardAttentionTarget,
  type DashboardDailySale,
  type DashboardMetrics,
  type DashboardOpportunity,
  type DashboardPendingOrder,
  type DashboardPeriod,
  type DashboardQuery,
  type DashboardResponse,
} from "./dashboard-validators";

export {
  REPORTS_ENDPOINT,
  isReportResponse,
  parseReportQuery,
  type CustomersReportKpis,
  type CustomersReportResponse,
  type CustomersReportRow,
  type PaymentsReportKpis,
  type PaymentsReportResponse,
  type PaymentsReportRow,
  type ProductsReportKpis,
  type ProductsReportResponse,
  type ProductsReportRow,
  type ReportFilters,
  type ReportKind,
  type ReportPaymentCurrency,
  type ReportPeriod,
  type ReportQuery,
  type ReportResponse,
  type SalesReportComparison,
  type SalesReportKpis,
  type SalesReportResponse,
  type SalesReportRow,
  type SalesReportSeriesPoint,
} from "./report-validators";

export {
  ANALYTICS_LIMITS,
  CATALOG_ANALYTICS_EVENTS_ENDPOINT,
  WEBSITE_ANALYTICS_ENDPOINT,
  isCatalogAnalyticsEventResponse,
  isCreateCatalogAnalyticsEventRequest,
  isWebsiteAnalyticsResponse,
  parseWebsiteAnalyticsQuery,
  type AnalyticsEventType,
  type AnalyticsSourceStatus,
  type CatalogAnalyticsEventResponse,
  type CreateCatalogAnalyticsEventRequest,
  type WebsiteAnalyticsCommerce,
  type WebsiteAnalyticsDailyPoint,
  type WebsiteAnalyticsQuery,
  type WebsiteAnalyticsRange,
  type WebsiteAnalyticsResponse,
  type WebsiteAnalyticsSource,
  type WebsiteAnalyticsTopProduct,
  type WebsiteAnalyticsTraffic,
  type WebsiteAnalyticsTrafficDailyPoint,
} from "./analytics-validators";

export {
  MARKETING_AUDIENCE_LIMITS,
  isMarketingAudienceResponse,
  isMarketingAudienceFilter,
  marketingAudienceFilterFromQuery,
  parseMarketingAudienceQuery,
  type MarketingAudienceCustomer,
  type MarketingAudienceFilter,
  type MarketingAudienceQuery,
  type MarketingAudienceResponse,
  type MarketingAudienceSegment,
} from "./marketing-audience-validators";

export {
  isMarketingEmailConsent,
  isMarketingEmailConsentListResponse,
  isMarketingEmailConsentResponse,
  isMarketingEmailConsentStatus,
  isMarketingCampaignResults,
  isMarketingCampaignResultsResponse,
  isMarketingEmailPrepareResponse,
  isMarketingEmailDispatch,
  isMarketingEmailDispatchResponse,
  isArmMarketingEmailDispatchRequest,
  isUpdateMarketingEmailConsentRequest,
  parseMarketingEmailConsentQuery,
  MARKETING_EMAIL_LIMITS,
  type MarketingEmailConsent,
  type MarketingEmailConsentListResponse,
  type MarketingEmailConsentResponse,
  type MarketingEmailConsentStatus,
  type MarketingEmailConsentQuery,
  type MarketingEmailPrepareResponse,
  type MarketingEmailDispatch,
  type MarketingEmailDispatchResponse,
  type MarketingEmailDispatchState,
  type ArmMarketingEmailDispatchRequest,
  type MarketingCampaignResults,
  type MarketingCampaignResultsResponse,
  type UpdateMarketingEmailConsentRequest,
} from "./marketing-email-validators";

export {
  GOOGLE_CONTACTS_ENDPOINT,
  GOOGLE_CONTACTS_STATUS_ENDPOINT,
  GOOGLE_CONTACTS_OAUTH_START_ENDPOINT,
  GOOGLE_CONTACTS_DISCONNECT_ENDPOINT,
  GOOGLE_CONTACTS_SYNC_ENDPOINT,
  GOOGLE_CONTACTS_RUNS_ENDPOINT,
  GOOGLE_CONTACTS_PROPOSALS_ENDPOINT,
  GOOGLE_CONTACTS_CONFIRM_ENDPOINT,
  GOOGLE_CONTACTS_CALLBACK_ENDPOINT,
  GOOGLE_CONTACTS_PERMISSION,
  GOOGLE_CONTACTS_SCOPE,
  GOOGLE_CONTACTS_SYNC_INTERVAL_HOURS,
  GOOGLE_CONTACTS_LIMITS,
  isGoogleContactsConnectionStatus,
  isGoogleContactsErrorCode,
  isGoogleContactPhone,
  isGoogleContactProposal,
  isGoogleContactsConnectionSnapshot,
  isGoogleContactsStatusResponse,
  isGoogleContactsOAuthStartResponse,
  isGoogleContactsDisconnectRequest,
  isGoogleContactsSyncRunSummary,
  isGoogleContactsSyncResponse,
  isGoogleContactsRunResponse,
  isGoogleContactsProposalListResponse,
  parseGoogleContactsProposalQuery,
  isConfirmGoogleContactProposal,
  isGoogleContactsConfirmRequest,
  isGoogleContactsConfirmResponse,
  type GoogleContactsConnectionStatus,
  type GoogleContactsSyncTrigger,
  type GoogleContactsSyncRunStatus,
  type GoogleContactProposalAction,
  type GoogleContactProposalClassification,
  type GoogleContactProposalDecision,
  type GoogleContactPhoneNormalizationStatus,
  type GoogleContactsErrorCode,
  type GoogleContactPhone,
  type GoogleContactProposal,
  type GoogleContactsConnectionSnapshot,
  type GoogleContactsStatusResponse,
  type GoogleContactsOAuthStartResponse,
  type GoogleContactsDisconnectRequest,
  type GoogleContactsSyncRunSummary,
  type GoogleContactsSyncResponse,
  type GoogleContactsRunResponse,
  type GoogleContactsProposalListResponse,
  type GoogleContactsProposalQuery,
  type ConfirmGoogleContactProposal,
  type GoogleContactsConfirmRequest,
  type GoogleContactsConfirmResult,
  type GoogleContactsConfirmResponse,
} from "./google-contacts";

export {
  MARKETING_TEMPLATES_ENDPOINT,
  MARKETING_TEMPLATE_LIMITS,
  isCreateMarketingTemplateRequest,
  isMarketingTemplate,
  isMarketingTemplateListResponse,
  isMarketingTemplateResponse,
  isPatchMarketingTemplateRequest,
  marketingTemplateEndpoint,
  type CreateMarketingTemplateRequest,
  type MarketingTemplate,
  type MarketingTemplateListResponse,
  type MarketingTemplateResponse,
  type PatchMarketingTemplateRequest,
} from "./marketing-template-validators";

export const API_V1_PREFIX = "/api/v1" as const;
export const HEALTH_ENDPOINT = `${API_V1_PREFIX}/health` as const;
export const SESSION_ENDPOINT = `${API_V1_PREFIX}/session` as const;
export const CONTROL_ENDPOINT = `${API_V1_PREFIX}/control` as const;
export const CONTROL_SETTINGS_ENDPOINT = `${API_V1_PREFIX}/control/settings` as const;
export const REMINDER_SETTINGS_ENDPOINT = `${API_V1_PREFIX}/control/reminders` as const;
export const PAYMENT_METHOD_SETTINGS_ENDPOINT = `${API_V1_PREFIX}/control/payment-methods` as const;
export const EXPORT_SETTINGS_ENDPOINT = `${API_V1_PREFIX}/control/exports` as const;
export const CUSTOMERS_ENDPOINT = `${API_V1_PREFIX}/customers` as const;
export const CATEGORIES_ENDPOINT = `${API_V1_PREFIX}/categories` as const;
export const PRODUCTS_ENDPOINT = `${API_V1_PREFIX}/products` as const;
export const PRODUCT_KEYWORDS_ENDPOINT = `${PRODUCTS_ENDPOINT}/keywords` as const;
export const MARKETING_CAMPAIGNS_ENDPOINT = `${API_V1_PREFIX}/marketing/campaigns` as const;
export const MARKETING_AUDIENCE_ENDPOINT = `${API_V1_PREFIX}/marketing/audience` as const;
export const MARKETING_EMAIL_CONSENTS_ENDPOINT =
  `${API_V1_PREFIX}/marketing/email-consents` as const;
export const QUOTES_ENDPOINT = `${API_V1_PREFIX}/quotes` as const;
export const ORDERS_ENDPOINT = `${API_V1_PREFIX}/orders` as const;
export const PAYMENTS_ENDPOINT = `${API_V1_PREFIX}/payments` as const;
export const PAYMENT_METHODS_ENDPOINT = `${PAYMENTS_ENDPOINT}/methods` as const;
export const DASHBOARD_ENDPOINT = `${API_V1_PREFIX}/dashboard` as const;
export const DOCUMENT_FILES_ENDPOINT = `${API_V1_PREFIX}/documents` as const;

export function customerEndpoint(id: string): string {
  return `${CUSTOMERS_ENDPOINT}/${encodeURIComponent(id)}`;
}

export function customerInsightsEndpoint(customerId: string): string {
  return `${customerEndpoint(customerId)}/insights`;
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

export function productMediaEndpoint(productId: string): string {
  return `${productEndpoint(productId)}/media`;
}

export function productMediaOrderEndpoint(productId: string): string {
  return `${productMediaEndpoint(productId)}/order`;
}

export function productMediaItemEndpoint(productId: string, mediaId: string): string {
  return `${productMediaEndpoint(productId)}/${encodeURIComponent(mediaId)}`;
}

export function productMediaCoverEndpoint(productId: string, mediaId: string): string {
  return `${productMediaItemEndpoint(productId, mediaId)}/cover`;
}

export function productMediaContentEndpoint(productId: string, mediaId: string): string {
  return `${productMediaItemEndpoint(productId, mediaId)}/content`;
}

export function websiteBannerMediaEndpoint(bannerId: string): string {
  return `${WEBSITE_BANNERS_ENDPOINT}/${encodeURIComponent(bannerId)}/media`;
}

export function websiteBannerMediaItemEndpoint(bannerId: string, mediaId: string): string {
  return `${websiteBannerMediaEndpoint(bannerId)}/${encodeURIComponent(mediaId)}`;
}

export function websiteBannerMediaContentEndpoint(bannerId: string, mediaId: string): string {
  return `${websiteBannerMediaItemEndpoint(bannerId, mediaId)}/content`;
}

export function marketingCampaignEndpoint(id: string): string {
  return `${MARKETING_CAMPAIGNS_ENDPOINT}/${encodeURIComponent(id)}`;
}

export function marketingEmailConsentEndpoint(customerId: string): string {
  return `${MARKETING_EMAIL_CONSENTS_ENDPOINT}/${encodeURIComponent(customerId)}`;
}

export function marketingEmailPrepareEndpoint(campaignId: string): string {
  return `${marketingCampaignEndpoint(campaignId)}/prepare-email`;
}

export function marketingEmailDispatchEndpoint(campaignId: string): string {
  return `${marketingCampaignEndpoint(campaignId)}/dispatch`;
}

export function marketingEmailPauseEndpoint(campaignId: string): string {
  return `${marketingCampaignEndpoint(campaignId)}/pause-email`;
}

export function marketingCampaignResultsEndpoint(campaignId: string): string {
  return `${marketingCampaignEndpoint(campaignId)}/results`;
}

export type QuoteAction = "close" | "reopen" | "renumber";

export function quoteEndpoint(id: string): string {
  return `${QUOTES_ENDPOINT}/${encodeURIComponent(id)}`;
}

export function quoteActionEndpoint(id: string, action: QuoteAction): string {
  return `${quoteEndpoint(id)}/${action}`;
}

export function orderEndpoint(id: string): string {
  return `${ORDERS_ENDPOINT}/${encodeURIComponent(id)}`;
}

export type OrderAction = "status" | "cut-requested";

export function orderActionEndpoint(id: string, action: OrderAction): string {
  return `${orderEndpoint(id)}/${action}`;
}

export function orderReceiptEndpoint(id: string): string {
  return `${orderEndpoint(id)}/receipts`;
}

export function orderFromQuoteEndpoint(quoteId: string): string {
  return `${ORDERS_ENDPOINT}/from-quote/${encodeURIComponent(quoteId)}`;
}

export function documentFilesEndpoint(documentType: string, documentId: string): string {
  return `${DOCUMENT_FILES_ENDPOINT}/${encodeURIComponent(documentType)}/${encodeURIComponent(documentId)}/files`;
}

export function documentFileEndpoint(
  documentType: string,
  documentId: string,
  fileId: string,
): string {
  return `${documentFilesEndpoint(documentType, documentId)}/${encodeURIComponent(fileId)}`;
}

export function documentFileContentEndpoint(
  documentType: string,
  documentId: string,
  fileId: string,
): string {
  return `${documentFileEndpoint(documentType, documentId, fileId)}/content`;
}

export function paymentEndpoint(id: string): string {
  return `${PAYMENTS_ENDPOINT}/${encodeURIComponent(id)}`;
}

export function orderPaymentsEndpoint(orderId: string): string {
  return `${PAYMENTS_ENDPOINT}/by-order/${encodeURIComponent(orderId)}`;
}

export function orderPaymentsBalanceEndpoint(orderId: string): string {
  return `${orderPaymentsEndpoint(orderId)}/balance`;
}

export type HealthStatus = "ok" | "degraded";

export interface HealthResponse {
  readonly service: "publiex-admin";
  readonly status: HealthStatus;
  readonly version: string;
  readonly request_id: string;
}

/** Stable role codes are extensible so future employee roles do not require a
 * breaking contract change in the shell. The Worker remains the authority. */
export type SessionRole = "owner_admin" | (string & {});
export type SessionPermission = "admin.access" | (string & {});

export interface SessionResponse {
  readonly user: {
    readonly id: string;
    readonly display_name: string;
    readonly roles: readonly SessionRole[];
    /** Optional during the rolling deploy from the legacy Access-only Worker. */
    readonly permissions?: readonly SessionPermission[];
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
export const CUSTOMER_INSIGHTS_LIMITS = {
  frequent_products: 5,
} as const;

export interface CustomerSummary {
  readonly id: string;
  readonly type: CustomerType;
  readonly name: string | null;
  readonly legal_name: string | null;
  readonly trade_name: string | null;
  readonly phone: string | null;
  /** Number of non-deleted orders currently associated with the customer. */
  readonly order_count: number;
  /** Sum of order totals in USD cents. */
  readonly total_spend_minor: number;
  /** Sum of outstanding order balances in USD cents. */
  readonly balance_minor: number;
  /** Latest order business date, or null when the customer has no orders. */
  readonly last_purchase_date: string | null;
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

export type CustomerBalanceFilter = "positive";
export type CustomerInactiveMonths = 3 | 6 | 12;

export interface CustomerListQuery {
  readonly q?: string;
  readonly type?: CustomerType;
  /** Restrict the list to customers with an outstanding balance. */
  readonly balance?: CustomerBalanceFilter;
  /** Calendar inactivity preset resolved against the Worker clock. */
  readonly inactive_months?: CustomerInactiveMonths;
  /** Explicit last-purchase cutoff for a custom inactivity filter. */
  readonly inactive_before?: string;
  /** Minimum historical spend in USD cents. */
  readonly min_spend_minor?: number;
  /** Minimum number of associated orders. */
  readonly min_orders?: number;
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

export interface CustomerProductInsight {
  readonly product_name: string;
  readonly units_purchased: number;
  readonly order_count: number;
}

export interface CustomerInsights {
  /** Sum of item quantities across all associated orders for this customer. */
  readonly units_purchased: number;
  /** Most frequently purchased product snapshots, ordered by units then orders. */
  readonly frequent_products: readonly CustomerProductInsight[];
  /** Most recently updated active important note, when one exists. */
  readonly important_note: CustomerNote | null;
}

export interface CustomerInsightsResponse {
  readonly insights: CustomerInsights;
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
  /** Metadata mínima para cargar la portada mediante la ruta privada de media. */
  readonly cover_media?: ProductCoverSummary | null;
}

export interface ProductCoverSummary {
  readonly media_id: string;
  readonly alt_text: string | null;
  readonly width: number;
  readonly height: number;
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

export interface ProductKeywordSuggestion {
  readonly value: string;
  readonly normalized_value: string;
  readonly usage_count: number;
}

export interface ProductKeywordSuggestionsQuery {
  readonly q: string;
  readonly limit: number;
}

export interface ProductKeywordSuggestionsResponse {
  readonly keywords: readonly ProductKeywordSuggestion[];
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

export const PRODUCT_MEDIA_MAX_ITEMS = 50 as const;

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

export interface ReorderProductMediaRequest {
  readonly media_ids: readonly string[];
}

export interface UpdateProductMediaRequest {
  readonly alt_text: string | null;
}

export type MarketingCampaignChannel = "email";
export type MarketingCampaignStatus = "draft";
export type MarketingCampaignSelection = "all" | "segment" | "manual";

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
  /** Filtros congelados cuando `selection` es `segment`. */
  readonly audience_filter?: MarketingAudienceFilter | null;
}

export interface CreateMarketingCampaignRequest {
  readonly name: string;
  readonly subject: string;
  readonly message: string;
  readonly selection: MarketingCampaignSelection;
  readonly customer_ids?: readonly string[];
  readonly audience_filter?: MarketingAudienceFilter | null;
}

export interface PatchMarketingCampaignRequest {
  readonly name?: string;
  readonly subject?: string;
  readonly message?: string;
  readonly selection?: MarketingCampaignSelection;
  readonly customer_ids?: readonly string[];
  readonly audience_filter?: MarketingAudienceFilter | null;
}

export interface MarketingCampaignListResponse {
  readonly campaigns: readonly MarketingCampaignSummary[];
  readonly request_id: string;
}

export interface MarketingCampaignResponse {
  readonly campaign: MarketingCampaign;
  readonly request_id: string;
}

export type QuoteStatus = "open" | "converted" | "closed";

export const QUOTE_STRING_LIMITS = {
  customer_name_snapshot: 200,
  contact_phone_snapshot: 50,
  contact_email_snapshot: 320,
  document_snapshot: 120,
  address_snapshot: 500,
  category_name_snapshot: 200,
  product_name_snapshot: 300,
  variant_name_snapshot: 300,
  description_snapshot: 2000,
  notes: 5000,
} as const;

export interface QuoteItemInput {
  readonly sort_order: number;
  readonly product_id?: string | null;
  readonly product_variant_id?: string | null;
  readonly category_name_snapshot?: string | null;
  readonly product_name_snapshot?: string | null;
  readonly variant_name_snapshot?: string | null;
  readonly description_snapshot?: string | null;
  readonly quantity: number;
  readonly listed_unit_price_minor?: number;
  readonly applied_unit_price_minor?: number;
  readonly quantity_discount_per_unit_minor?: number;
  readonly manual_line_discount_minor?: number;
  readonly is_custom?: boolean;
}

export interface CreateQuoteRequest {
  readonly currency: "USD";
  readonly business_date: string;
  readonly expires_at?: string | null;
  readonly customer_id?: string | null;
  readonly customer_name_snapshot?: string | null;
  readonly contact_phone_snapshot?: string | null;
  readonly contact_email_snapshot?: string | null;
  readonly document_snapshot?: string | null;
  readonly address_snapshot?: string | null;
  readonly payment_terms_snapshot?: string | null;
  readonly delivery_terms_snapshot?: string | null;
  readonly conditions_snapshot?: string | null;
  readonly notes?: string | null;
  readonly general_discount_minor: number;
  readonly tax_enabled: boolean;
  readonly tax_rate_basis_points: number;
  readonly items: readonly QuoteItemInput[];
}

export type PatchQuoteRequest = CreateQuoteRequest;

export interface QuoteItem {
  readonly id: string;
  readonly quote_id: string;
  readonly sort_order: number;
  readonly product_id: string | null;
  readonly product_variant_id: string | null;
  readonly category_name_snapshot: string;
  readonly product_name_snapshot: string;
  readonly variant_name_snapshot: string | null;
  readonly description_snapshot: string | null;
  readonly quantity: number;
  readonly listed_unit_price_minor: number;
  readonly applied_unit_price_minor: number;
  readonly quantity_discount_per_unit_minor: number;
  readonly manual_line_discount_minor: number;
  readonly gross_minor: number;
  readonly quantity_discount_total_minor: number;
  readonly manual_line_discount_total_minor: number;
  readonly allocated_general_discount_minor: number;
  readonly taxable_minor: number;
  readonly tax_minor: number;
  readonly line_total_minor: number;
  readonly is_custom: boolean;
  readonly created_at: string;
}

export interface QuoteSummary {
  readonly id: string;
  readonly document_number: string;
  readonly status: QuoteStatus;
  readonly currency: "USD";
  readonly business_date: string;
  readonly items_subtotal_minor: number;
  readonly general_discount_minor: number;
  readonly tax_minor: number;
  readonly total_minor: number;
  readonly revision: number;
  readonly created_by: string;
  readonly updated_by: string;
  readonly created_at: string;
  readonly updated_at: string;
  readonly item_count: number;
  /** Snapshot visible only to authenticated administrative list consumers. */
  readonly customer_name_snapshot?: string | null;
  /** Origin of the quote; absent only in legacy response fixtures. */
  readonly source?: "admin" | "web";
}

export interface Quote extends QuoteSummary {
  readonly expires_at: string | null;
  readonly customer_id: string | null;
  readonly customer_name_snapshot: string | null;
  readonly contact_phone_snapshot: string | null;
  readonly contact_email_snapshot: string | null;
  readonly document_snapshot: string | null;
  readonly address_snapshot: string | null;
  readonly tax_enabled: boolean;
  readonly tax_rate_basis_points: number;
  readonly payment_terms_snapshot: string | null;
  readonly delivery_terms_snapshot: string | null;
  readonly conditions_snapshot: string | null;
  readonly notes: string | null;
  readonly converted_order_id: string | null;
  readonly closed_at: string | null;
  readonly close_reason: string | null;
  readonly items: readonly QuoteItem[];
}

export interface QuoteListResponse {
  readonly quotes: readonly QuoteSummary[];
  readonly request_id: string;
}

export interface QuoteListQuery {
  readonly customer_id?: string;
  readonly q?: string;
  /** Inclusive lower bound over the semantic quote creation timestamp. */
  readonly created_from?: string;
}

export interface QuoteResponse {
  readonly quote: Quote;
  readonly request_id: string;
}

export interface CloseQuoteRequest {
  readonly reason?: string | null;
}

export interface RenumberQuoteRequest {
  readonly new_number: number;
  readonly reason: string;
}

export type OrderStatus = "pending" | "done" | "delivered";

export type OrderItemInput = QuoteItemInput;

export interface CreateOrderRequest extends CreateQuoteRequest {
  readonly cut_requested?: boolean;
}

export type PatchOrderRequest = CreateOrderRequest;

export interface OrderItem extends Omit<QuoteItem, "quote_id"> {
  readonly order_id: string;
}

export interface OrderSummary {
  readonly id: string;
  readonly document_number: string;
  readonly source_quote_id: string | null;
  readonly status: OrderStatus;
  readonly cut_requested: boolean;
  readonly currency: "USD";
  readonly business_date: string;
  readonly items_subtotal_minor: number;
  readonly general_discount_minor: number;
  readonly tax_minor: number;
  readonly total_minor: number;
  readonly paid_minor: number;
  readonly balance_minor: number;
  readonly revision: number;
  readonly created_by: string;
  readonly updated_by: string;
  readonly created_at: string;
  readonly updated_at: string;
  readonly item_count: number;
  /** Snapshot visible only to authenticated administrative list consumers. */
  readonly customer_name_snapshot?: string | null;
}

export interface Order extends OrderSummary {
  readonly expires_at: string | null;
  readonly customer_id: string | null;
  readonly customer_name_snapshot: string | null;
  readonly contact_phone_snapshot: string | null;
  readonly contact_email_snapshot: string | null;
  readonly document_snapshot: string | null;
  readonly address_snapshot: string | null;
  readonly tax_enabled: boolean;
  readonly tax_rate_basis_points: number;
  readonly payment_terms_snapshot: string | null;
  readonly delivery_terms_snapshot: string | null;
  readonly conditions_snapshot: string | null;
  readonly notes: string | null;
  readonly items: readonly OrderItem[];
}

export interface OrderListResponse {
  readonly orders: readonly OrderSummary[];
  readonly request_id: string;
}

export interface OrderListQuery {
  readonly customer_id?: string;
  readonly q?: string;
}

export interface OrderResponse {
  readonly order: Order;
  readonly request_id: string;
}

export interface SetOrderStatusRequest {
  readonly status: OrderStatus;
}

export interface SetOrderCutRequestedRequest {
  readonly requested: boolean;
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

export function isReorderProductMediaRequest(value: unknown): value is ReorderProductMediaRequest {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  if (!hasOnlyKeys(candidate, ["media_ids"]) || !Array.isArray(candidate.media_ids)) {
    return false;
  }
  const ids = candidate.media_ids;
  return (
    ids.length <= PRODUCT_MEDIA_MAX_ITEMS &&
    ids.every((id) => typeof id === "string" && id.trim().length > 0) &&
    new Set(ids.map((id) => (id as string).trim())).size === ids.length
  );
}

export function isUpdateProductMediaRequest(value: unknown): value is UpdateProductMediaRequest {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["alt_text"]) &&
    (candidate.alt_text === null ||
      (typeof candidate.alt_text === "string" &&
        candidate.alt_text.length <= PRODUCT_MEDIA_STRING_LIMITS.alt_text))
  );
}

export function isMarketingCampaignSelection(value: unknown): value is MarketingCampaignSelection {
  return value === "all" || value === "segment" || value === "manual";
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
    !hasOnlyKeys(candidate, [
      "name",
      "subject",
      "message",
      "selection",
      "customer_ids",
      "audience_filter",
    ]) ||
    !isMarketingCampaignText(candidate.name, MARKETING_CAMPAIGN_STRING_LIMITS.name) ||
    !isMarketingCampaignText(candidate.subject, MARKETING_CAMPAIGN_STRING_LIMITS.subject) ||
    !isMarketingCampaignText(candidate.message, MARKETING_CAMPAIGN_STRING_LIMITS.message) ||
    !isMarketingCampaignSelection(candidate.selection)
  ) {
    return false;
  }
  const audienceFilterValid =
    candidate.audience_filter === undefined ||
    candidate.audience_filter === null ||
    isMarketingAudienceFilter(candidate.audience_filter);
  if (!audienceFilterValid) return false;
  if (
    candidate.selection === "segment" &&
    (!isMarketingAudienceFilter(candidate.audience_filter) ||
      (candidate.audience_filter.segment === "all" &&
        candidate.audience_filter.min_spend_minor === 0 &&
        candidate.audience_filter.min_orders === 0))
  ) {
    return false;
  }
  if (
    candidate.selection !== "segment" &&
    candidate.audience_filter !== undefined &&
    candidate.audience_filter !== null
  ) {
    return false;
  }
  if (
    candidate.selection !== "manual" &&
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
    !hasOnlyKeys(candidate, [
      "name",
      "subject",
      "message",
      "selection",
      "customer_ids",
      "audience_filter",
    ])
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
  if (
    candidate.audience_filter !== undefined &&
    candidate.audience_filter !== null &&
    !isMarketingAudienceFilter(candidate.audience_filter)
  ) {
    return false;
  }
  if (
    candidate.selection === "segment" &&
    (!isMarketingAudienceFilter(candidate.audience_filter) ||
      (candidate.audience_filter.segment === "all" &&
        candidate.audience_filter.min_spend_minor === 0 &&
        candidate.audience_filter.min_orders === 0))
  ) {
    return false;
  }
  if (
    candidate.selection !== undefined &&
    candidate.selection !== "segment" &&
    candidate.audience_filter !== undefined &&
    candidate.audience_filter !== null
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
      "audience_filter",
    ]) &&
    isMarketingCampaignSummary(summary) &&
    isMarketingCampaignText(message, MARKETING_CAMPAIGN_STRING_LIMITS.message) &&
    (candidate.audience_filter === undefined ||
      candidate.audience_filter === null ||
      isMarketingAudienceFilter(candidate.audience_filter)) &&
    (candidate.selection !== "segment" || isMarketingAudienceFilter(candidate.audience_filter)) &&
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

function isQuoteStatus(value: unknown): value is QuoteStatus {
  return value === "open" || value === "converted" || value === "closed";
}

function isCalendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year ?? 0, (month ?? 0) - 1, day ?? 0));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === (month ?? 0) - 1 &&
    date.getUTCDate() === day
  );
}

function isQuoteText(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= limit;
}

function isOptionalQuoteText(value: unknown, limit: number): boolean {
  return value === undefined || value === null || isQuoteText(value, limit);
}

function isQuoteItemInput(value: unknown): value is QuoteItemInput {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  if (
    !hasOnlyKeys(candidate, [
      "sort_order",
      "product_id",
      "product_variant_id",
      "category_name_snapshot",
      "product_name_snapshot",
      "variant_name_snapshot",
      "description_snapshot",
      "quantity",
      "listed_unit_price_minor",
      "applied_unit_price_minor",
      "quantity_discount_per_unit_minor",
      "manual_line_discount_minor",
      "is_custom",
    ]) ||
    !isNonNullableInteger(candidate.sort_order, 0) ||
    !isNonNullableInteger(candidate.quantity, 1) ||
    (candidate.product_id !== undefined &&
      candidate.product_id !== null &&
      !isQuoteText(candidate.product_id, 120)) ||
    (candidate.product_variant_id !== undefined &&
      candidate.product_variant_id !== null &&
      !isQuoteText(candidate.product_variant_id, 120)) ||
    !isOptionalQuoteText(
      candidate.category_name_snapshot,
      QUOTE_STRING_LIMITS.category_name_snapshot,
    ) ||
    !isOptionalQuoteText(
      candidate.product_name_snapshot,
      QUOTE_STRING_LIMITS.product_name_snapshot,
    ) ||
    !isOptionalQuoteText(
      candidate.variant_name_snapshot,
      QUOTE_STRING_LIMITS.variant_name_snapshot,
    ) ||
    !isOptionalQuoteText(
      candidate.description_snapshot,
      QUOTE_STRING_LIMITS.description_snapshot,
    ) ||
    !isOptionalNonNegativeInteger(candidate.listed_unit_price_minor) ||
    !isOptionalNonNegativeInteger(candidate.applied_unit_price_minor) ||
    !isOptionalNonNegativeInteger(candidate.quantity_discount_per_unit_minor) ||
    !isOptionalNonNegativeInteger(candidate.manual_line_discount_minor) ||
    (candidate.is_custom !== undefined && typeof candidate.is_custom !== "boolean")
  ) {
    return false;
  }
  if (candidate.is_custom === true) {
    return (
      (candidate.product_id === undefined || candidate.product_id === null) &&
      (candidate.product_variant_id === undefined || candidate.product_variant_id === null) &&
      isQuoteText(candidate.category_name_snapshot, QUOTE_STRING_LIMITS.category_name_snapshot) &&
      isQuoteText(candidate.product_name_snapshot, QUOTE_STRING_LIMITS.product_name_snapshot) &&
      isNonNegativeInteger(candidate.listed_unit_price_minor)
    );
  }
  return isQuoteText(candidate.product_id, 120);
}

function isOptionalNonNegativeInteger(value: unknown): boolean {
  return value === undefined || isNonNegativeInteger(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isQuoteRequestLike(value: unknown): value is CreateQuoteRequest {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  if (
    !hasOnlyKeys(candidate, [
      "currency",
      "business_date",
      "expires_at",
      "customer_id",
      "customer_name_snapshot",
      "contact_phone_snapshot",
      "contact_email_snapshot",
      "document_snapshot",
      "address_snapshot",
      "payment_terms_snapshot",
      "delivery_terms_snapshot",
      "conditions_snapshot",
      "notes",
      "general_discount_minor",
      "tax_enabled",
      "tax_rate_basis_points",
      "items",
    ]) ||
    candidate.currency !== "USD" ||
    !isCalendarDate(candidate.business_date) ||
    !isOptionalCalendarDate(candidate.expires_at) ||
    (candidate.customer_id !== undefined &&
      candidate.customer_id !== null &&
      !isQuoteText(candidate.customer_id, 120)) ||
    !isOptionalQuoteText(
      candidate.customer_name_snapshot,
      QUOTE_STRING_LIMITS.customer_name_snapshot,
    ) ||
    !isOptionalQuoteText(
      candidate.contact_phone_snapshot,
      QUOTE_STRING_LIMITS.contact_phone_snapshot,
    ) ||
    !isOptionalQuoteText(
      candidate.contact_email_snapshot,
      QUOTE_STRING_LIMITS.contact_email_snapshot,
    ) ||
    !isOptionalQuoteText(candidate.document_snapshot, QUOTE_STRING_LIMITS.document_snapshot) ||
    !isOptionalQuoteText(candidate.address_snapshot, QUOTE_STRING_LIMITS.address_snapshot) ||
    !isOptionalQuoteText(candidate.payment_terms_snapshot, 1000) ||
    !isOptionalQuoteText(candidate.delivery_terms_snapshot, 1000) ||
    !isOptionalQuoteText(candidate.conditions_snapshot, 5000) ||
    !isOptionalQuoteText(candidate.notes, QUOTE_STRING_LIMITS.notes) ||
    !isNonNegativeInteger(candidate.general_discount_minor) ||
    typeof candidate.tax_enabled !== "boolean" ||
    !isNonNegativeInteger(candidate.tax_rate_basis_points) ||
    Number(candidate.tax_rate_basis_points) > 10_000 ||
    !Array.isArray(candidate.items) ||
    candidate.items.length === 0 ||
    !candidate.items.every(isQuoteItemInput)
  ) {
    return false;
  }
  const items = candidate.items as readonly QuoteItemInput[];
  if (new Set(items.map((item) => item.sort_order)).size !== items.length) return false;
  if (candidate.customer_id === undefined || candidate.customer_id === null) {
    if (
      candidate.contact_email_snapshot !== undefined &&
      candidate.contact_email_snapshot !== null &&
      !isEmail(String(candidate.contact_email_snapshot))
    ) {
      return false;
    }
    const name = candidate.customer_name_snapshot;
    if (name === undefined || name === null) {
      return (
        (candidate.contact_phone_snapshot === undefined ||
          candidate.contact_phone_snapshot === null) &&
        (candidate.contact_email_snapshot === undefined ||
          candidate.contact_email_snapshot === null) &&
        (candidate.document_snapshot === undefined || candidate.document_snapshot === null) &&
        (candidate.address_snapshot === undefined || candidate.address_snapshot === null)
      );
    }
  }
  return true;
}

function isOptionalCalendarDate(value: unknown): boolean {
  return value === undefined || value === null || isCalendarDate(value);
}

export function isCreateQuoteRequest(value: unknown): value is CreateQuoteRequest {
  return isQuoteRequestLike(value);
}

export function isPatchQuoteRequest(value: unknown): value is PatchQuoteRequest {
  return isQuoteRequestLike(value);
}

export function isQuoteItem(value: unknown): value is QuoteItem {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "id",
      "quote_id",
      "sort_order",
      "product_id",
      "product_variant_id",
      "category_name_snapshot",
      "product_name_snapshot",
      "variant_name_snapshot",
      "description_snapshot",
      "quantity",
      "listed_unit_price_minor",
      "applied_unit_price_minor",
      "quantity_discount_per_unit_minor",
      "manual_line_discount_minor",
      "gross_minor",
      "quantity_discount_total_minor",
      "manual_line_discount_total_minor",
      "allocated_general_discount_minor",
      "taxable_minor",
      "tax_minor",
      "line_total_minor",
      "is_custom",
      "created_at",
    ]) &&
    isQuoteText(candidate.id, 120) &&
    isQuoteText(candidate.quote_id, 120) &&
    isNonNullableInteger(candidate.sort_order, 0) &&
    (candidate.product_id === null || isQuoteText(candidate.product_id, 120)) &&
    (candidate.product_variant_id === null || isQuoteText(candidate.product_variant_id, 120)) &&
    isQuoteText(candidate.category_name_snapshot, QUOTE_STRING_LIMITS.category_name_snapshot) &&
    isQuoteText(candidate.product_name_snapshot, QUOTE_STRING_LIMITS.product_name_snapshot) &&
    (candidate.variant_name_snapshot === null ||
      isQuoteText(candidate.variant_name_snapshot, QUOTE_STRING_LIMITS.variant_name_snapshot)) &&
    (candidate.description_snapshot === null ||
      isQuoteText(candidate.description_snapshot, QUOTE_STRING_LIMITS.description_snapshot)) &&
    isNonNullableInteger(candidate.quantity, 1) &&
    isNonNegativeInteger(candidate.listed_unit_price_minor) &&
    isNonNegativeInteger(candidate.applied_unit_price_minor) &&
    isNonNegativeInteger(candidate.quantity_discount_per_unit_minor) &&
    isNonNegativeInteger(candidate.manual_line_discount_minor) &&
    isNonNegativeInteger(candidate.gross_minor) &&
    isNonNegativeInteger(candidate.quantity_discount_total_minor) &&
    isNonNegativeInteger(candidate.manual_line_discount_total_minor) &&
    isNonNegativeInteger(candidate.allocated_general_discount_minor) &&
    isNonNegativeInteger(candidate.taxable_minor) &&
    isNonNegativeInteger(candidate.tax_minor) &&
    isNonNegativeInteger(candidate.line_total_minor) &&
    typeof candidate.is_custom === "boolean" &&
    typeof candidate.created_at === "string"
  );
}

export function isQuoteSummary(value: unknown): value is QuoteSummary {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "id",
      "document_number",
      "status",
      "currency",
      "business_date",
      "items_subtotal_minor",
      "general_discount_minor",
      "tax_minor",
      "total_minor",
      "revision",
      "created_by",
      "updated_by",
      "created_at",
      "updated_at",
      "item_count",
      "customer_name_snapshot",
      "source",
    ]) &&
    isQuoteText(candidate.id, 120) &&
    isQuoteText(candidate.document_number, 120) &&
    isQuoteStatus(candidate.status) &&
    candidate.currency === "USD" &&
    isCalendarDate(candidate.business_date) &&
    isNonNegativeInteger(candidate.items_subtotal_minor) &&
    isNonNegativeInteger(candidate.general_discount_minor) &&
    isNonNegativeInteger(candidate.tax_minor) &&
    isNonNegativeInteger(candidate.total_minor) &&
    isNonNullableInteger(candidate.revision, 1) &&
    isQuoteText(candidate.created_by, 120) &&
    isQuoteText(candidate.updated_by, 120) &&
    typeof candidate.created_at === "string" &&
    typeof candidate.updated_at === "string" &&
    isNonNegativeInteger(candidate.item_count) &&
    (candidate.source === undefined ||
      candidate.source === "admin" ||
      candidate.source === "web") &&
    (candidate.customer_name_snapshot === undefined ||
      candidate.customer_name_snapshot === null ||
      isQuoteText(candidate.customer_name_snapshot, QUOTE_STRING_LIMITS.customer_name_snapshot))
  );
}

export function isQuote(value: unknown): value is Quote {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  const summaryKeys = [
    "id",
    "document_number",
    "status",
    "currency",
    "business_date",
    "items_subtotal_minor",
    "general_discount_minor",
    "tax_minor",
    "total_minor",
    "revision",
    "created_by",
    "updated_by",
    "created_at",
    "updated_at",
    "item_count",
    "customer_name_snapshot",
    "source",
  ];
  if (
    !hasOnlyKeys(candidate, [
      ...summaryKeys,
      "expires_at",
      "customer_id",
      "contact_phone_snapshot",
      "contact_email_snapshot",
      "document_snapshot",
      "address_snapshot",
      "tax_enabled",
      "tax_rate_basis_points",
      "payment_terms_snapshot",
      "delivery_terms_snapshot",
      "conditions_snapshot",
      "notes",
      "converted_order_id",
      "closed_at",
      "close_reason",
      "items",
    ])
  )
    return false;
  const summary = Object.fromEntries(summaryKeys.map((key) => [key, candidate[key]]));
  return (
    isQuoteSummary(summary) &&
    (candidate.expires_at === null || isCalendarDate(candidate.expires_at)) &&
    (candidate.customer_id === null || isQuoteText(candidate.customer_id, 120)) &&
    (candidate.customer_name_snapshot === null ||
      isQuoteText(candidate.customer_name_snapshot, QUOTE_STRING_LIMITS.customer_name_snapshot)) &&
    (candidate.contact_phone_snapshot === null ||
      isQuoteText(candidate.contact_phone_snapshot, QUOTE_STRING_LIMITS.contact_phone_snapshot)) &&
    (candidate.contact_email_snapshot === null ||
      isEmail(String(candidate.contact_email_snapshot))) &&
    (candidate.customer_id !== null ||
      candidate.customer_name_snapshot !== null ||
      (candidate.contact_phone_snapshot === null &&
        candidate.contact_email_snapshot === null &&
        candidate.document_snapshot === null &&
        candidate.address_snapshot === null)) &&
    (candidate.document_snapshot === null ||
      isQuoteText(candidate.document_snapshot, QUOTE_STRING_LIMITS.document_snapshot)) &&
    (candidate.address_snapshot === null ||
      isQuoteText(candidate.address_snapshot, QUOTE_STRING_LIMITS.address_snapshot)) &&
    typeof candidate.tax_enabled === "boolean" &&
    isNonNegativeInteger(candidate.tax_rate_basis_points) &&
    Number(candidate.tax_rate_basis_points) <= 10_000 &&
    (candidate.payment_terms_snapshot === null ||
      typeof candidate.payment_terms_snapshot === "string") &&
    (candidate.delivery_terms_snapshot === null ||
      typeof candidate.delivery_terms_snapshot === "string") &&
    (candidate.conditions_snapshot === null || typeof candidate.conditions_snapshot === "string") &&
    (candidate.notes === null || isQuoteText(candidate.notes, QUOTE_STRING_LIMITS.notes)) &&
    (candidate.converted_order_id === null || isQuoteText(candidate.converted_order_id, 120)) &&
    (candidate.closed_at === null || typeof candidate.closed_at === "string") &&
    (candidate.close_reason === null || isQuoteText(candidate.close_reason, 1000)) &&
    Array.isArray(candidate.items) &&
    candidate.items.length > 0 &&
    candidate.items.every(isQuoteItem) &&
    candidate.item_count === candidate.items.length &&
    ((candidate.status === "closed" && candidate.closed_at !== null) ||
      (candidate.status !== "closed" && candidate.closed_at === null)) &&
    ((candidate.status === "converted" && candidate.converted_order_id !== null) ||
      (candidate.status !== "converted" && candidate.converted_order_id === null))
  );
}

export function isQuoteListResponse(value: unknown): value is QuoteListResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["quotes", "request_id"]) &&
    typeof candidate.request_id === "string" &&
    Array.isArray(candidate.quotes) &&
    candidate.quotes.every(isQuoteSummary)
  );
}

export function isQuoteResponse(value: unknown): value is QuoteResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["quote", "request_id"]) &&
    typeof candidate.request_id === "string" &&
    isQuote(candidate.quote)
  );
}

export function isCloseQuoteRequest(value: unknown): value is CloseQuoteRequest {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["reason"]) &&
    (candidate.reason === undefined ||
      candidate.reason === null ||
      isQuoteText(candidate.reason, 1000))
  );
}

export function isRenumberQuoteRequest(value: unknown): value is RenumberQuoteRequest {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["new_number", "reason"]) &&
    typeof candidate.new_number === "number" &&
    Number.isSafeInteger(candidate.new_number) &&
    candidate.new_number > 0 &&
    candidate.new_number < Number.MAX_SAFE_INTEGER &&
    isQuoteText(candidate.reason, 1000) &&
    ![...candidate.reason].some((character) => {
      const codePoint = character.codePointAt(0) ?? 0;
      return codePoint <= 0x1f || codePoint === 0x7f;
    })
  );
}

function isOrderStatus(value: unknown): value is OrderStatus {
  return value === "pending" || value === "done" || value === "delivered";
}

function isOrderRequestLike(value: unknown): value is CreateOrderRequest {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  if (
    !hasOnlyKeys(candidate, [
      "currency",
      "business_date",
      "expires_at",
      "customer_id",
      "customer_name_snapshot",
      "contact_phone_snapshot",
      "contact_email_snapshot",
      "document_snapshot",
      "address_snapshot",
      "payment_terms_snapshot",
      "delivery_terms_snapshot",
      "conditions_snapshot",
      "notes",
      "general_discount_minor",
      "tax_enabled",
      "tax_rate_basis_points",
      "cut_requested",
      "items",
    ])
  )
    return false;
  if (candidate.cut_requested !== undefined && typeof candidate.cut_requested !== "boolean") {
    return false;
  }
  const quoteLike = { ...candidate };
  delete quoteLike.cut_requested;
  return isQuoteRequestLike(quoteLike);
}

export function isCreateOrderRequest(value: unknown): value is CreateOrderRequest {
  return isOrderRequestLike(value);
}

export function isPatchOrderRequest(value: unknown): value is PatchOrderRequest {
  return isOrderRequestLike(value);
}

export function isSetOrderStatusRequest(value: unknown): value is SetOrderStatusRequest {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return hasOnlyKeys(candidate, ["status"]) && isOrderStatus(candidate.status);
}

export function isSetOrderCutRequestedRequest(
  value: unknown,
): value is SetOrderCutRequestedRequest {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return hasOnlyKeys(candidate, ["requested"]) && typeof candidate.requested === "boolean";
}

export function isOrderItem(value: unknown): value is OrderItem {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "id",
      "order_id",
      "sort_order",
      "product_id",
      "product_variant_id",
      "category_name_snapshot",
      "product_name_snapshot",
      "variant_name_snapshot",
      "description_snapshot",
      "quantity",
      "listed_unit_price_minor",
      "applied_unit_price_minor",
      "quantity_discount_per_unit_minor",
      "manual_line_discount_minor",
      "gross_minor",
      "quantity_discount_total_minor",
      "manual_line_discount_total_minor",
      "allocated_general_discount_minor",
      "taxable_minor",
      "tax_minor",
      "line_total_minor",
      "is_custom",
      "created_at",
    ]) &&
    isQuoteText(candidate.id, 120) &&
    isQuoteText(candidate.order_id, 120) &&
    isNonNullableInteger(candidate.sort_order, 0) &&
    (candidate.product_id === null || isQuoteText(candidate.product_id, 120)) &&
    (candidate.product_variant_id === null || isQuoteText(candidate.product_variant_id, 120)) &&
    isQuoteText(candidate.category_name_snapshot, QUOTE_STRING_LIMITS.category_name_snapshot) &&
    isQuoteText(candidate.product_name_snapshot, QUOTE_STRING_LIMITS.product_name_snapshot) &&
    (candidate.variant_name_snapshot === null ||
      isQuoteText(candidate.variant_name_snapshot, QUOTE_STRING_LIMITS.variant_name_snapshot)) &&
    (candidate.description_snapshot === null ||
      isQuoteText(candidate.description_snapshot, QUOTE_STRING_LIMITS.description_snapshot)) &&
    isNonNullableInteger(candidate.quantity, 1) &&
    isNonNegativeInteger(candidate.listed_unit_price_minor) &&
    isNonNegativeInteger(candidate.applied_unit_price_minor) &&
    isNonNegativeInteger(candidate.quantity_discount_per_unit_minor) &&
    isNonNegativeInteger(candidate.manual_line_discount_minor) &&
    isNonNegativeInteger(candidate.gross_minor) &&
    isNonNegativeInteger(candidate.quantity_discount_total_minor) &&
    isNonNegativeInteger(candidate.manual_line_discount_total_minor) &&
    isNonNegativeInteger(candidate.allocated_general_discount_minor) &&
    isNonNegativeInteger(candidate.taxable_minor) &&
    isNonNegativeInteger(candidate.tax_minor) &&
    isNonNegativeInteger(candidate.line_total_minor) &&
    typeof candidate.is_custom === "boolean" &&
    typeof candidate.created_at === "string"
  );
}

function isOrderSummaryValue(value: unknown): value is OrderSummary {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "id",
      "document_number",
      "source_quote_id",
      "status",
      "cut_requested",
      "currency",
      "business_date",
      "items_subtotal_minor",
      "general_discount_minor",
      "tax_minor",
      "total_minor",
      "paid_minor",
      "balance_minor",
      "revision",
      "created_by",
      "updated_by",
      "created_at",
      "updated_at",
      "item_count",
      "customer_name_snapshot",
    ]) &&
    isQuoteText(candidate.id, 120) &&
    isQuoteText(candidate.document_number, 120) &&
    (candidate.source_quote_id === null || isQuoteText(candidate.source_quote_id, 120)) &&
    isOrderStatus(candidate.status) &&
    typeof candidate.cut_requested === "boolean" &&
    (candidate.status === "pending" || candidate.cut_requested === false) &&
    candidate.currency === "USD" &&
    isCalendarDate(candidate.business_date) &&
    isNonNegativeInteger(candidate.items_subtotal_minor) &&
    isNonNegativeInteger(candidate.general_discount_minor) &&
    isNonNegativeInteger(candidate.tax_minor) &&
    isNonNegativeInteger(candidate.total_minor) &&
    isNonNegativeInteger(candidate.paid_minor) &&
    isNonNegativeInteger(candidate.balance_minor) &&
    isNonNullableInteger(candidate.revision, 1) &&
    isQuoteText(candidate.created_by, 120) &&
    isQuoteText(candidate.updated_by, 120) &&
    typeof candidate.created_at === "string" &&
    typeof candidate.updated_at === "string" &&
    isNonNegativeInteger(candidate.item_count) &&
    (candidate.customer_name_snapshot === undefined ||
      candidate.customer_name_snapshot === null ||
      isQuoteText(candidate.customer_name_snapshot, QUOTE_STRING_LIMITS.customer_name_snapshot))
  );
}

export function isOrderSummary(value: unknown): value is OrderSummary {
  return isOrderSummaryValue(value);
}

export function isOrder(value: unknown): value is Order {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  const summaryKeys = [
    "id",
    "document_number",
    "source_quote_id",
    "status",
    "cut_requested",
    "currency",
    "business_date",
    "items_subtotal_minor",
    "general_discount_minor",
    "tax_minor",
    "total_minor",
    "paid_minor",
    "balance_minor",
    "revision",
    "created_by",
    "updated_by",
    "created_at",
    "updated_at",
    "item_count",
    "customer_name_snapshot",
  ];
  if (
    !hasOnlyKeys(candidate, [
      ...summaryKeys,
      "expires_at",
      "customer_id",
      "contact_phone_snapshot",
      "contact_email_snapshot",
      "document_snapshot",
      "address_snapshot",
      "tax_enabled",
      "tax_rate_basis_points",
      "payment_terms_snapshot",
      "delivery_terms_snapshot",
      "conditions_snapshot",
      "notes",
      "items",
    ])
  )
    return false;
  const summary = Object.fromEntries(summaryKeys.map((key) => [key, candidate[key]]));
  return (
    isOrderSummaryValue(summary) &&
    (candidate.expires_at === null || isCalendarDate(candidate.expires_at)) &&
    (candidate.customer_id === null || isQuoteText(candidate.customer_id, 120)) &&
    (candidate.customer_name_snapshot === null ||
      isQuoteText(candidate.customer_name_snapshot, QUOTE_STRING_LIMITS.customer_name_snapshot)) &&
    (candidate.contact_phone_snapshot === null ||
      isQuoteText(candidate.contact_phone_snapshot, QUOTE_STRING_LIMITS.contact_phone_snapshot)) &&
    (candidate.contact_email_snapshot === null ||
      isEmail(String(candidate.contact_email_snapshot))) &&
    (candidate.document_snapshot === null ||
      isQuoteText(candidate.document_snapshot, QUOTE_STRING_LIMITS.document_snapshot)) &&
    (candidate.address_snapshot === null ||
      isQuoteText(candidate.address_snapshot, QUOTE_STRING_LIMITS.address_snapshot)) &&
    (candidate.customer_id !== null ||
      candidate.customer_name_snapshot !== null ||
      (candidate.contact_phone_snapshot === null &&
        candidate.contact_email_snapshot === null &&
        candidate.document_snapshot === null &&
        candidate.address_snapshot === null)) &&
    typeof candidate.tax_enabled === "boolean" &&
    isNonNegativeInteger(candidate.tax_rate_basis_points) &&
    candidate.tax_rate_basis_points <= 10_000 &&
    (candidate.payment_terms_snapshot === null ||
      typeof candidate.payment_terms_snapshot === "string") &&
    (candidate.delivery_terms_snapshot === null ||
      typeof candidate.delivery_terms_snapshot === "string") &&
    (candidate.conditions_snapshot === null || typeof candidate.conditions_snapshot === "string") &&
    (candidate.notes === null || isQuoteText(candidate.notes, QUOTE_STRING_LIMITS.notes)) &&
    Array.isArray(candidate.items) &&
    candidate.items.length > 0 &&
    candidate.items.every(isOrderItem) &&
    candidate.item_count === candidate.items.length
  );
}

export function isOrderListResponse(value: unknown): value is OrderListResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["orders", "request_id"]) &&
    typeof candidate.request_id === "string" &&
    Array.isArray(candidate.orders) &&
    candidate.orders.every(isOrderSummaryValue)
  );
}

export function isOrderResponse(value: unknown): value is OrderResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["order", "request_id"]) &&
    typeof candidate.request_id === "string" &&
    isOrder(candidate.order)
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
      candidate.acrylic_thickness_mm === null ||
      isMillimeters(candidate.acrylic_thickness_mm)) &&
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
    (candidate.acrylic_thickness_mm === null || isMillimeters(candidate.acrylic_thickness_mm)) &&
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
      "cover_media",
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
    isNonNullableInteger(candidate.variant_count, 0) &&
    (candidate.cover_media === undefined ||
      candidate.cover_media === null ||
      isProductCoverSummary(candidate.cover_media))
  );
}

export function isProductCoverSummary(value: unknown): value is ProductCoverSummary {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["media_id", "alt_text", "width", "height"]) &&
    typeof candidate.media_id === "string" &&
    candidate.media_id.trim().length > 0 &&
    isNullableString(candidate.alt_text) &&
    (candidate.alt_text === null ||
      candidate.alt_text.length <= PRODUCT_MEDIA_STRING_LIMITS.alt_text) &&
    isNonNullableInteger(candidate.width, 1) &&
    isNonNullableInteger(candidate.height, 1)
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

export function isProductKeywordSuggestion(value: unknown): value is ProductKeywordSuggestion {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["value", "normalized_value", "usage_count"]) &&
    typeof candidate.value === "string" &&
    candidate.value.trim().length > 0 &&
    withinLimit(candidate.value, PRODUCT_STRING_LIMITS.keyword) &&
    typeof candidate.normalized_value === "string" &&
    candidate.normalized_value === normalizeProductKeyword(candidate.value) &&
    candidate.normalized_value.length > 0 &&
    withinLimit(candidate.normalized_value, PRODUCT_STRING_LIMITS.keyword) &&
    isNonNullableInteger(candidate.usage_count, 1)
  );
}

export function isProductKeywordSuggestionsResponse(
  value: unknown,
): value is ProductKeywordSuggestionsResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["keywords", "request_id"]) &&
    typeof candidate.request_id === "string" &&
    Array.isArray(candidate.keywords) &&
    candidate.keywords.every(isProductKeywordSuggestion)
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
    user.roles.every((role) => typeof role === "string" && role.length > 0 && role.length <= 64) &&
    (user.permissions === undefined ||
      (Array.isArray(user.permissions) &&
        user.permissions.every(
          (permission) =>
            typeof permission === "string" && permission.length > 0 && permission.length <= 100,
        )))
  );
}

export function isControlSettingsWriteRequest(
  value: unknown,
): value is ControlSettingsWriteRequest {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Record<string, unknown>;
  return (
    Object.keys(candidate).every((key) => key === "key" || key === "value") &&
    typeof candidate.key === "string" &&
    typeof candidate.value === "string"
  );
}

export function isControlSettingsResponse(value: unknown): value is ControlSettingsResponse {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["key", "value", "revision", "request_id"]) &&
    typeof candidate.key === "string" &&
    typeof candidate.value === "string" &&
    isNonNullableInteger(candidate.revision, 1) &&
    typeof candidate.request_id === "string"
  );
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

const CUSTOMER_LIST_QUERY_KEYS = new Set([
  "q",
  "type",
  "balance",
  "inactive_months",
  "inactive_before",
  "min_spend_minor",
  "min_orders",
  "limit",
  "offset",
]);

function hasUniqueCustomerListKeys(params: URLSearchParams): boolean {
  const seen = new Set<string>();
  for (const key of params.keys()) {
    if (!CUSTOMER_LIST_QUERY_KEYS.has(key) || seen.has(key)) return false;
    seen.add(key);
  }
  return true;
}

function parseBoundedIntegerParam(
  value: string | null,
  fallback: number,
  max: number,
): number | undefined {
  const parsed = parseIntegerParam(value, fallback);
  return parsed === undefined || parsed > max ? undefined : parsed;
}

function isCustomerInactiveMonths(value: number): value is CustomerInactiveMonths {
  return value === 3 || value === 6 || value === 12;
}

export function parseCustomerListQuery(params: URLSearchParams): CustomerListQuery | undefined {
  if (!hasUniqueCustomerListKeys(params)) return undefined;

  const rawQ = params.get("q");
  const q = rawQ === null ? undefined : rawQ.trim();
  if (q !== undefined && q.length > 100) return undefined;

  const rawType = params.get("type");
  const type = rawType === null || rawType === "" ? undefined : rawType;
  if (type !== undefined && !isCustomerType(type)) return undefined;

  const rawBalance = params.get("balance");
  const balance = rawBalance === null || rawBalance === "" ? undefined : rawBalance;
  if (balance !== undefined && balance !== "positive") return undefined;

  const rawInactiveMonths = params.get("inactive_months");
  const inactiveMonthsValue =
    rawInactiveMonths === null || rawInactiveMonths === ""
      ? undefined
      : parseIntegerParam(rawInactiveMonths, 0);
  if (
    rawInactiveMonths !== null &&
    rawInactiveMonths !== "" &&
    (inactiveMonthsValue === undefined || !isCustomerInactiveMonths(inactiveMonthsValue))
  ) {
    return undefined;
  }

  const rawInactiveBefore = params.get("inactive_before");
  const inactiveBefore =
    rawInactiveBefore === null || rawInactiveBefore === "" ? undefined : rawInactiveBefore;
  if (inactiveBefore !== undefined && !isCalendarDate(inactiveBefore)) return undefined;
  if (inactiveMonthsValue !== undefined && inactiveBefore !== undefined) return undefined;

  const rawMinSpend = params.get("min_spend_minor");
  const minSpend = parseBoundedIntegerParam(rawMinSpend, 0, 1_000_000_000_000);
  if (minSpend === undefined) return undefined;

  const rawMinOrders = params.get("min_orders");
  const minOrders = parseBoundedIntegerParam(rawMinOrders, 0, 1_000_000);
  if (minOrders === undefined) return undefined;

  const limit = parseIntegerParam(params.get("limit"), 50);
  const offset = parseIntegerParam(params.get("offset"), 0);
  if (limit === undefined || limit < 1 || limit > 100 || offset === undefined || offset < 0) {
    return undefined;
  }

  return {
    q: q || undefined,
    type: type as CustomerType | undefined,
    ...(balance ? { balance: balance as CustomerBalanceFilter } : {}),
    ...(inactiveMonthsValue !== undefined
      ? { inactive_months: inactiveMonthsValue as CustomerInactiveMonths }
      : {}),
    ...(inactiveBefore ? { inactive_before: inactiveBefore } : {}),
    ...(params.has("min_spend_minor") ? { min_spend_minor: minSpend } : {}),
    ...(params.has("min_orders") ? { min_orders: minOrders } : {}),
    limit,
    offset,
  };
}

interface ScopedDocumentListQuery {
  readonly customer_id?: string;
  readonly q?: string;
}

function parseScopedDocumentListQuery(
  params: URLSearchParams,
  options: { readonly allowCreatedFrom?: boolean } = {},
): ScopedDocumentListQuery | undefined {
  const keys = [...params.keys()];
  const allowed = new Set([
    "customer_id",
    "q",
    ...(options.allowCreatedFrom ? ["created_from"] : []),
  ]);
  const counts = new Map<string, number>();
  for (const key of keys) {
    if (!allowed.has(key)) return undefined;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  if ([...counts.values()].some((count) => count > 1)) return undefined;

  const raw = params.get("customer_id");
  const customerId = raw === null ? undefined : raw.trim();
  if (customerId !== undefined && !isQuoteText(customerId, 120)) return undefined;

  const rawQ = params.get("q");
  const q = rawQ === null ? undefined : rawQ.trim();
  if (q !== undefined && q.length > 100) return undefined;

  const result: { customer_id?: string; q?: string; created_from?: string } = {};
  if (customerId) result.customer_id = customerId;
  if (q) result.q = q;
  if (options.allowCreatedFrom) {
    const rawCreatedFrom = params.get("created_from");
    if (rawCreatedFrom !== null) {
      const createdFrom = rawCreatedFrom.trim();
      const parsed = Date.parse(createdFrom);
      if (
        createdFrom.length === 0 ||
        createdFrom.length > 64 ||
        !createdFrom.includes("T") ||
        !Number.isFinite(parsed)
      ) {
        return undefined;
      }
      result.created_from = new Date(parsed).toISOString();
    }
  }
  return result;
}

export function parseOrderListQuery(params: URLSearchParams): OrderListQuery | undefined {
  return parseScopedDocumentListQuery(params);
}

export function parseQuoteListQuery(params: URLSearchParams): QuoteListQuery | undefined {
  const query = parseScopedDocumentListQuery(params, { allowCreatedFrom: true });
  return query as QuoteListQuery | undefined;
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

export function parseProductKeywordSuggestionsQuery(
  params: URLSearchParams,
): ProductKeywordSuggestionsQuery | undefined {
  const allowed = new Set(["q", "limit"]);
  const seen = new Set<string>();
  for (const key of params.keys()) {
    if (!allowed.has(key) || seen.has(key)) return undefined;
    seen.add(key);
  }

  const q = params.get("q")?.trim() ?? "";
  if (q.length < 2 || q.length > PRODUCT_STRING_LIMITS.keyword) return undefined;

  const limit = parseIntegerParam(params.get("limit"), 8);
  if (limit === undefined || limit < 1 || limit > 20) return undefined;

  return { q, limit };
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
      "order_count",
      "total_spend_minor",
      "balance_minor",
      "last_purchase_date",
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
    isNonNegativeInteger(candidate.order_count) &&
    isNonNegativeInteger(candidate.total_spend_minor) &&
    isNonNegativeInteger(candidate.balance_minor) &&
    (candidate.last_purchase_date === null || isCalendarDate(candidate.last_purchase_date)) &&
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

function isCustomerProductInsight(value: unknown): value is CustomerProductInsight {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["product_name", "units_purchased", "order_count"]) &&
    typeof candidate.product_name === "string" &&
    withinLimit(candidate.product_name, 300) &&
    isNonNegativeInteger(candidate.units_purchased) &&
    Number(candidate.units_purchased) > 0 &&
    isNonNegativeInteger(candidate.order_count) &&
    Number(candidate.order_count) > 0
  );
}

function isCustomerInsights(value: unknown): value is CustomerInsights {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["units_purchased", "frequent_products", "important_note"]) &&
    isNonNegativeInteger(candidate.units_purchased) &&
    Array.isArray(candidate.frequent_products) &&
    candidate.frequent_products.length <= CUSTOMER_INSIGHTS_LIMITS.frequent_products &&
    candidate.frequent_products.every(isCustomerProductInsight) &&
    (candidate.important_note === null || isCustomerNote(candidate.important_note))
  );
}

export function isCustomerInsightsResponse(value: unknown): value is CustomerInsightsResponse {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["insights", "request_id"]) &&
    typeof candidate.request_id === "string" &&
    isCustomerInsights(candidate.insights)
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
