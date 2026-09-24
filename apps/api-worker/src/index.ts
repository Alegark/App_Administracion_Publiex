import {
  CONTROL_ENDPOINT,
  CONTROL_SETTINGS_ENDPOINT,
  COMPANY_PROFILE_ENDPOINT,
  DOCUMENT_SETTINGS_ENDPOINT,
  DOCUMENT_FILES_ENDPOINT,
  REMINDER_SETTINGS_ENDPOINT,
  PAYMENT_METHOD_SETTINGS_ENDPOINT,
  EXPORT_SETTINGS_ENDPOINT,
  QUOTE_RETENTION_SETTINGS_ENDPOINT,
  DASHBOARD_ENDPOINT,
  CATEGORIES_ENDPOINT,
  CUSTOMERS_ENDPOINT,
  MARKETING_CAMPAIGNS_ENDPOINT,
  MARKETING_AUDIENCE_ENDPOINT,
  MARKETING_EMAIL_CONSENTS_ENDPOINT,
  MARKETING_TEMPLATES_ENDPOINT,
  PRODUCTS_ENDPOINT,
  PRODUCT_KEYWORDS_ENDPOINT,
  isReorderProductMediaRequest,
  isUpdateProductMediaRequest,
  HEALTH_ENDPOINT,
  SESSION_ENDPOINT,
  PAYMENTS_ENDPOINT,
  PAYMENT_METHODS_ENDPOINT,
  isControlSettingsWriteRequest,
  isUpdateCompanyProfileRequest,
  isUpdateDocumentSettingsRequest,
  validateCompanyProfileRequest,
  validateDocumentSettingsRequest,
  isUpdateReminderSettingsRequest,
  isUpdatePaymentMethodSettingsRequest,
  validateReminderSettingsRequest,
  validatePaymentMethodSettingsRequest,
  isUpdateExportSettingsRequest,
  validateExportSettingsRequest,
  isUpdateQuoteRetentionSettingsRequest,
  validateQuoteRetentionSettingsRequest,
  isCreateCategoryRequest,
  isCreateCustomerNoteRequest,
  isCreateCustomerRequest,
  isPatchCategoryRequest,
  isPatchCustomerNoteRequest,
  isPatchCustomerRequest,
  isCreateMarketingCampaignRequest,
  isPatchMarketingCampaignRequest,
  isUpdateMarketingEmailConsentRequest,
  isArmMarketingEmailDispatchRequest,
  parseMarketingEmailConsentQuery,
  isCreateMarketingTemplateRequest,
  isPatchMarketingTemplateRequest,
  parseCustomerListQuery,
  parseOrderListQuery,
  parseProductListQuery,
  parseProductKeywordSuggestionsQuery,
  parsePaymentListQuery,
  parseQuoteListQuery,
  isCreateProductRequest,
  isPatchProductRequest,
  QUOTES_ENDPOINT,
  isCloseQuoteRequest,
  isRenumberQuoteRequest,
  isCreateQuoteRequest,
  isPatchQuoteRequest,
  ORDERS_ENDPOINT,
  isCreateOrderRequest,
  isPatchOrderRequest,
  isSetOrderStatusRequest,
  isSetOrderCutRequestedRequest,
  isCreatePaymentRequest,
  type CreatePaymentRequest,
  API_ERROR_LIMITS,
  isApiValidationIssue,
  type ApiValidationIssue,
  isCreateReceiptRequest,
  parseDashboardQuery,
  parseReportQuery,
  parseMarketingAudienceQuery,
  REPORTS_ENDPOINT,
  CATALOG_ANALYTICS_EVENTS_ENDPOINT,
  WEBSITE_ANALYTICS_ENDPOINT,
  isCatalogAnalyticsEventResponse,
  isCreateCatalogAnalyticsEventRequest,
  isWebsiteAnalyticsResponse,
  parseWebsiteAnalyticsQuery,
  WEBSITE_ENDPOINT,
  WEBSITE_RATE_ENDPOINT,
  WEBSITE_PUBLICATION_ENDPOINT,
  WEBSITE_BANNERS_ENDPOINT,
  WEBSITE_BANNERS_ORDER_ENDPOINT,
  CATALOG_CATEGORIES_ENDPOINT,
  CATALOG_BANNERS_ENDPOINT,
  CATALOG_EXCHANGE_RATE_ENDPOINT,
  CATALOG_PRODUCTS_ENDPOINT,
  isCatalogBannerListResponse,
  isCatalogCategoryListResponse,
  isCatalogExchangeRateResponse,
  isCatalogProductListResponse,
  isCatalogProductResponse,
  parseCatalogProductListQuery,
  isCreateWebsiteBannerRequest,
  isPatchWebsiteBannerRequest,
  isReorderWebsiteBannersRequest,
  isUpdateWebsitePublicationRequest,
  isUpdateWebsiteRateRequest,
  validateWebsiteRateRequest,
  type CreateReceiptRequest,
  type WebsiteBanner,
  GOOGLE_CONTACTS_STATUS_ENDPOINT,
  GOOGLE_CONTACTS_OAUTH_START_ENDPOINT,
  GOOGLE_CONTACTS_DISCONNECT_ENDPOINT,
  GOOGLE_CONTACTS_SYNC_ENDPOINT,
  GOOGLE_CONTACTS_RUNS_ENDPOINT,
  GOOGLE_CONTACTS_PROPOSALS_ENDPOINT,
  GOOGLE_CONTACTS_CONFIRM_ENDPOINT,
  GOOGLE_CONTACTS_CALLBACK_ENDPOINT,
  isGoogleContactsDisconnectRequest,
  isGoogleContactsConfirmRequest,
  isGoogleContactsStatusResponse,
  isGoogleContactsOAuthStartResponse,
  isGoogleContactsSyncResponse,
  isGoogleContactsRunResponse,
  isGoogleContactsProposalListResponse,
  isGoogleContactsConfirmResponse,
  parseGoogleContactsProposalQuery,
} from "@publiex/api-contract";
import { QuoteCalculationError } from "@publiex/domain";
import { verifyAccessRequest } from "./access-auth";
import type { AccessAuthContext } from "./access-auth";
import {
  createAuth0LoginResponse,
  handleAuth0Callback,
  handleAuth0Logout,
  requestAuth0PasswordChange,
  resolveAuth0Session,
} from "./auth0";
import type { Auth0AuthContext, Auth0Identity } from "./auth0";
import {
  CategoryRepository,
  CategorySlugConflictError,
  CategoryValidationError,
} from "./category-repository";
import { CustomerNoteRepository } from "./customer-note-repository";
import { CustomerInsightsRepository } from "./customer-insights-repository";
import { CustomerRepository } from "./customer-repository";
import { MarketingCampaignRepository, MarketingValidationError } from "./marketing-repository";
import {
  MarketingTemplateRepository,
  MarketingTemplateValidationError,
} from "./marketing-template-repository";
import {
  EmailConsentRepository,
  EmailOutboxRepository,
  EmailPolicyValidationError,
  type EmailDeliveryProvider,
} from "./email-outbox";
import { GmailEmailProvider } from "./gmail-email-provider";
import {
  MarketingAudienceRepository,
  MarketingAudienceValidationError,
} from "./marketing-audience-repository";
import {
  QuoteNumberConflictError,
  QuoteRepository,
  QuoteTransitionError,
  QuoteValidationError,
} from "./quote-repository";
import {
  OrderConversionConflictError,
  OrderRepository,
  OrderTransitionError,
  OrderValidationError,
} from "./order-repository";
import {
  OrderDeliveredWithBalanceError,
  OrderNotFoundError,
  PaymentExceedsBalanceError,
  PaymentRepository,
  PaymentValidationError,
  UnsupportedCurrencyError,
} from "./payment-repository";
import { ReceiptRepository, ReceiptValidationError } from "./receipt-repository";
import {
  ExportSettingsRepository,
  ExportSettingsValidationError,
} from "./export-settings-repository";
import {
  ProductRepository,
  ProductSlugConflictError,
  ProductValidationError,
  DuplicateDiscountSortOrderError,
  DuplicateVariantSortOrderError,
} from "./product-repository";
import {
  ProductMediaAltTextError,
  ProductMediaOrderConflictError,
  ProductMediaRepository,
  ProductMediaSetError,
  ProductMediaValidationError,
} from "./product-media-repository";
import { isUuid, withIdempotency } from "./idempotency";
import {
  IdempotencyConflictError,
  RecordNotFoundError,
  RevisionConflictError,
  SettingsRepository,
  TursoUnavailableError,
} from "./turso";
import type { TursoClock, TursoExecutor } from "./turso";
import { createTursoExecutor } from "./turso-executor";
import { DashboardRepository, DashboardValidationError } from "./dashboard-repository";
import { ReportValidationError, ReportsRepository } from "./reports-repository";
import { AnalyticsRepository, AnalyticsValidationError } from "./analytics-repository";
import { createCloudflareTrafficProvider } from "./cloudflare-analytics";
import { CompanyProfileRepository, CompanyValidationError } from "./company-settings-repository";
import {
  DocumentSettingsRepository,
  DocumentSettingsValidationError,
} from "./document-settings-repository";
import {
  ReminderSettingsRepository,
  ReminderSettingsValidationError,
} from "./reminder-settings-repository";
import {
  PaymentMethodSettingsRepository,
  PaymentMethodSettingsValidationError,
} from "./payment-method-settings-repository";
import { WebsiteRepository, WebsiteValidationError } from "./website-repository";
import {
  QuoteRetentionRepository,
  QuoteRetentionValidationError,
  QUOTE_RETENTION_SYSTEM_ACTOR,
} from "./quote-retention-repository";
import {
  ADMIN_ACCESS_PERMISSION,
  hasInternalPermission,
  OWNER_ADMIN_ROLE,
  isOwnerGoogleContactsContext,
  resolveInternalAuthorization,
} from "./internal-auth";
import type { InternalAuthorizationContext } from "./internal-auth";
import {
  BannerMediaAlreadyAttachedError,
  BannerMediaKeyConflictError,
  type BannerMediaMutation,
  BannerRepository,
  BannerSetError,
  BannerValidationError,
} from "./banner-repository";
import { CatalogRepository, CatalogValidationError } from "./catalog-repository";
import {
  MEDIA_UPLOAD_MAX_BYTES,
  MediaUploadCompensationError,
  MediaUploadValidationError,
  prepareMediaUpload,
  uploadAndPersistMedia,
  type MediaObjectReader,
  type MediaObjectStore,
  type MediaUploadInput,
} from "./media-upload";
import { cleanupMediaAfterCommit, reconcileMediaDeletions } from "./media-cleanup";
import type { MediaDeletionTarget } from "./media-cleanup";
import { DocumentFileRepository, DocumentFileValidationError } from "./document-file-repository";
import {
  cleanupDocumentFileAfterCommit,
  reconcileDocumentFileDeletions,
} from "./document-file-cleanup";
import { API_SECURITY_HEADERS, isMutationOriginAllowed } from "./request-security";
import {
  clearOauthStateCookie,
  createGoogleAuthorizationUrl,
  createGoogleOAuthPkceVerifier,
  createGoogleOAuthState,
  decryptGoogleRefreshToken,
  encryptGoogleRefreshToken,
  exchangeGoogleOAuthCode,
  googleOAuthPkceChallenge,
  hashGoogleOAuthState,
  hashGoogleContactsSubject,
  oauthStateCookie,
  readOauthStateCookie,
  revokeGoogleToken,
  type FetchLike as GoogleOAuthFetchLike,
} from "./google-contacts-oauth";
import { GoogleContactsOAuthError } from "./google-contacts-oauth";
import {
  GoogleContactsProvider,
  GoogleContactsProviderError,
  type FetchLike as GoogleContactsFetchLike,
} from "./google-contacts-provider";
import { GoogleContactsRepository } from "./google-contacts-repository";
import { GoogleContactsSyncCoordinator } from "./google-contacts-sync";

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "cdn-cache-control": "no-store",
  ...API_SECURITY_HEADERS,
} as const;

const PAYMENTS_BY_ORDER_PREFIX = `${PAYMENTS_ENDPOINT}/by-order/`;

function json(body: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  for (const [name, value] of Object.entries(JSON_HEADERS)) headers.set(name, value);

  return Response.json(body, { ...init, headers });
}

function errorResponse(
  code:
    | "VALIDATION_ERROR"
    | "PAYMENT_EXCEEDS_BALANCE"
    | "PRECONDITION_REQUIRED"
    | "IDEMPOTENCY_CONFLICT"
    | "REVISION_CONFLICT"
    | "INVALID_TRANSITION"
    | "DOCUMENT_NUMBER_CONFLICT"
    | "NOT_FOUND"
    | "METHOD_NOT_ALLOWED"
    | "DOCUMENT_PERSISTENCE_DISABLED"
    | "SYNC_ALREADY_RUNNING"
    | "UNAUTHORIZED"
    | "FORBIDDEN"
    | "SERVICE_UNAVAILABLE"
    | "INTERNAL",
  message: string,
  requestId: string,
  status: number,
  issues?: readonly ApiValidationIssue[],
): Response {
  const safeIssues =
    code === "VALIDATION_ERROR"
      ? issues?.filter(isApiValidationIssue).slice(0, API_ERROR_LIMITS.max_issues)
      : undefined;
  const safeMessage = message.trim().slice(0, API_ERROR_LIMITS.message) || "Solicitud no válida.";
  return json(
    {
      error: {
        code,
        message: safeMessage,
        request_id: requestId,
        ...(safeIssues && safeIssues.length > 0 ? { issues: safeIssues } : {}),
      },
    },
    { status },
  );
}

function dashboardQueryIssues(params: URLSearchParams): readonly ApiValidationIssue[] {
  const keys = [...params.keys()];
  if (keys.some((key) => key !== "month")) {
    return [
      {
        field: "query",
        rule: "unsupported",
        message: "Solo se admite el parámetro month.",
      },
    ];
  }
  if (keys.filter((key) => key === "month").length > 1) {
    return [
      {
        field: "month",
        rule: "conflict",
        message: "El parámetro month no puede repetirse.",
      },
    ];
  }
  return [
    {
      field: "month",
      rule: "format",
      message: "Usa el formato AAAA-MM, por ejemplo 2026-08.",
    },
  ];
}

function hasOnlyQueryKeys(params: URLSearchParams, allowedKeys: readonly string[]): boolean {
  const allowed = new Set(allowedKeys);
  const seen = new Set<string>();
  for (const key of params.keys()) {
    if (!allowed.has(key) || seen.has(key)) return false;
    seen.add(key);
  }
  return true;
}

function unexpectedQueryResponse(
  request: Request,
  url: URL,
  requestId: string,
  allowedKeys: readonly string[] = [],
): Response | undefined {
  if (request.method !== "GET" || hasOnlyQueryKeys(url.searchParams, allowedKeys)) {
    return undefined;
  }
  return errorResponse(
    "VALIDATION_ERROR",
    "Los parametros de la consulta no son validos.",
    requestId,
    400,
    [
      {
        field: "query",
        rule: "unsupported",
        message:
          allowedKeys.length === 0
            ? "Esta ruta no admite parametros de consulta."
            : `Solo se admiten: ${allowedKeys.join(", ")}.`,
      },
    ],
  );
}

function parseIfMatch(value: string | null): number | undefined {
  if (!value) return undefined;
  const match = /^"([1-9]\d*)"$/.exec(value);
  if (!match) return undefined;
  const revision = Number(match[1]);
  return Number.isSafeInteger(revision) ? revision : undefined;
}

function decodePathSegment(value: string): string | undefined {
  try {
    return decodeURIComponent(value);
  } catch {
    return undefined;
  }
}

function workerClock(clock: TursoClock | undefined): TursoClock {
  return (
    clock ?? {
      nowIso: () => new Date().toISOString(),
      uuid: () => crypto.randomUUID(),
    }
  );
}

function googleContactsOAuthConfig(env: WorkerEnv): {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly redirectUri: string;
} {
  return {
    clientId: env.GOOGLE_CONTACTS_OAUTH_CLIENT_ID?.trim() ?? "",
    clientSecret: env.GOOGLE_CONTACTS_OAUTH_CLIENT_SECRET?.trim() ?? "",
    redirectUri: env.GOOGLE_CONTACTS_OAUTH_REDIRECT_URI?.trim() ?? "",
  };
}

function googleContactsSafeRedirect(
  request: Request,
  env: WorkerEnv,
  result: "connected" | "error",
) {
  const base = env.APP_ORIGIN?.trim() || new URL(request.url).origin;
  try {
    const origin = new URL(base);
    if (origin.protocol !== "https:" && origin.hostname !== "localhost") {
      return new URL(`/customers?contacts=${result}`, new URL(request.url).origin).toString();
    }
    return new URL(`/customers?contacts=${result}`, origin).toString();
  } catch {
    return new URL(`/customers?contacts=${result}`, new URL(request.url).origin).toString();
  }
}

function googleContactsErrorMessage(code: string): string {
  switch (code) {
    case "reauthorization_required":
      return "La conexión de Google requiere reautorización.";
    case "configuration":
      return "La conexión de Google no está configurada en este entorno.";
    case "lease_unavailable":
      return "La sincronización no pudo reclamar su ejecución.";
    case "temporary":
      return "Google no respondió temporalmente. Intenta de nuevo más tarde.";
    case "expired_sync_token":
      return "La sincronización incremental expiró y requiere una lectura completa.";
    default:
      return "No se pudo completar la sincronización de Google Contacts.";
  }
}

function isFileFormEntry(value: FormDataEntryValue | null): value is File {
  return Boolean(
    value &&
    typeof value === "object" &&
    typeof (value as { arrayBuffer?: unknown }).arrayBuffer === "function" &&
    typeof (value as { name?: unknown }).name === "string" &&
    typeof (value as { type?: unknown }).type === "string",
  );
}

async function readUploadBodyBounded(request: Request, maxBytes: number): Promise<Uint8Array> {
  if (!request.body) {
    throw new MediaUploadValidationError("La carga requiere Content-Length.", 411);
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      throw new MediaUploadValidationError("La carga supera el límite permitido de 5 MiB.", 413);
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

async function parseMediaUpload(
  request: Request,
  entity: MediaUploadInput["entity"],
  entityId: string,
): Promise<MediaUploadInput> {
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.startsWith("multipart/form-data;")) {
    throw new MediaUploadValidationError("La carga debe usar un formulario multipart.");
  }
  const maxFormBytes = MEDIA_UPLOAD_MAX_BYTES + 256 * 1024;
  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    const length = Number(contentLength);
    if (!Number.isSafeInteger(length) || length < 0) {
      throw new MediaUploadValidationError("Content-Length no es válido.");
    }
    if (length > maxFormBytes) {
      throw new MediaUploadValidationError("La carga supera el límite permitido de 5 MiB.", 413);
    }
  }
  const bodyBytes = await readUploadBodyBounded(request, maxFormBytes);
  const headers = new Headers(request.headers);
  headers.set("content-length", String(bodyBytes.byteLength));
  let form: FormData;
  try {
    form = await new Request(request.url, {
      method: request.method,
      headers,
      body: bodyBytes.buffer.slice(
        bodyBytes.byteOffset,
        bodyBytes.byteOffset + bodyBytes.byteLength,
      ) as ArrayBuffer,
    }).formData();
  } catch {
    throw new MediaUploadValidationError("El formulario de imagen no es válido.");
  }
  const file = form.get("file");
  if (!isFileFormEntry(file)) {
    throw new MediaUploadValidationError("Selecciona un archivo de imagen.");
  }
  const altEntry = form.get("alt_text");
  if (altEntry !== null && typeof altEntry !== "string") {
    throw new MediaUploadValidationError("El texto alternativo no es válido.");
  }
  return {
    entity,
    entity_id: entityId,
    original_filename: file.name,
    mime_type: file.type,
    body: await file.arrayBuffer(),
    alt_text: altEntry,
  };
}

async function parseProductMediaUpload(
  request: Request,
  productId: string,
): Promise<MediaUploadInput> {
  return parseMediaUpload(request, "products", productId);
}

async function parseBannerMediaUpload(
  request: Request,
  bannerId: string,
): Promise<MediaUploadInput> {
  return parseMediaUpload(request, "banners", bannerId);
}

function normalizeBannerMediaMutation(
  value: BannerMediaMutation | WebsiteBanner,
): BannerMediaMutation {
  if (
    value &&
    typeof value === "object" &&
    "banner" in value &&
    value.banner &&
    typeof value.banner === "object"
  ) {
    const mutation = value as Partial<BannerMediaMutation>;
    return { banner: mutation.banner as WebsiteBanner, deletion: mutation.deletion ?? null };
  }
  return { banner: value as WebsiteBanner, deletion: null };
}

function normalizeProductMediaDeleteResult(value: unknown): {
  readonly media: readonly unknown[];
  readonly deletion: MediaDeletionTarget | null;
} {
  // Idempotency rows created before F4-A2e stored the media list directly.
  // Preserve their response shape instead of breaking a replay after deploy.
  if (Array.isArray(value)) return { media: value, deletion: null };
  if (value && typeof value === "object" && "media" in value && Array.isArray(value.media)) {
    const record = value as {
      readonly media: readonly unknown[];
      readonly deletion?: MediaDeletionTarget | null;
    };
    return { media: record.media, deletion: record.deletion ?? null };
  }
  throw new TursoUnavailableError();
}

function publicEmailConsent(consent: {
  readonly customer_id: string;
  readonly status: "unknown" | "subscribed" | "unsubscribed";
  readonly source: string | null;
  readonly recorded_at: string | null;
  readonly updated_at: string;
}): {
  readonly customer_id: string;
  readonly status: "unknown" | "subscribed" | "unsubscribed";
  readonly source: string | null;
  readonly recorded_at: string | null;
  readonly updated_at: string;
} {
  return {
    customer_id: consent.customer_id,
    status: consent.status,
    source: consent.source,
    recorded_at: consent.recorded_at,
    updated_at: consent.updated_at,
  };
}

function withPaymentIdempotencyKey(
  body: unknown,
  idempotencyKey: string,
): CreatePaymentRequest | undefined {
  if (!body || typeof body !== "object" || Array.isArray(body)) return undefined;
  const candidate = body as Record<string, unknown>;
  const bodyKey = candidate.idempotency_key;
  if (bodyKey !== undefined && bodyKey !== null && bodyKey !== idempotencyKey) return undefined;

  const request = { ...candidate, idempotency_key: idempotencyKey };
  return isCreatePaymentRequest(request) ? request : undefined;
}

class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

function paymentErrorResponse(error: unknown, requestId: string): Response {
  if (error instanceof PaymentExceedsBalanceError) {
    return errorResponse(
      "PAYMENT_EXCEEDS_BALANCE",
      "El pago supera el saldo pendiente.",
      requestId,
      409,
    );
  }
  if (error instanceof OrderDeliveredWithBalanceError) {
    return errorResponse("INVALID_TRANSITION", error.message, requestId, 409);
  }
  if (error instanceof OrderNotFoundError) {
    return errorResponse("NOT_FOUND", "El pedido solicitado no existe.", requestId, 404);
  }
  if (error instanceof IdempotencyConflictError) {
    return errorResponse(
      "IDEMPOTENCY_CONFLICT",
      "La clave de idempotencia no coincide.",
      requestId,
      409,
    );
  }
  if (error instanceof PaymentValidationError || error instanceof UnsupportedCurrencyError) {
    return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
  }
  return errorResponse(
    "SERVICE_UNAVAILABLE",
    "No se pudo completar la operacion de pagos.",
    requestId,
    503,
  );
}

export interface WorkerDeps {
  readonly version?: string;
  readonly accessAuth?: Omit<AccessAuthContext, "accessTeamDomain" | "accessAud">;
  readonly auth0?: Pick<Auth0AuthContext, "fetcher" | "jwks" | "nowSeconds">;
  readonly turso?: {
    readonly executor?: TursoExecutor;
    readonly clock?: TursoClock;
  };
  /** Test/local injection point; production will provide the R2 binding explicitly. */
  readonly mediaStore?: MediaObjectStore;
  /** Test/local injection point for authenticated object reads. */
  readonly mediaReader?: MediaObjectReader;
  /** Test/local injection point for the optional Cloudflare traffic source. */
  readonly analytics?: {
    readonly trafficProvider?: Parameters<AnalyticsRepository["get"]>[1];
  };
  /** Test/local injection points for Google Contacts OAuth and People API. */
  readonly googleContacts?: {
    readonly oauthFetch?: GoogleOAuthFetchLike;
    readonly peopleFetch?: GoogleContactsFetchLike;
  };
}

export interface WorkerEnv {
  readonly ACCESS_TEAM_DOMAIN?: string;
  readonly ACCESS_AUD?: string;
  /** Enables the Turso-backed internal directory after migration/bootstrap. */
  readonly INTERNAL_AUTH_ENABLED?: string;
  /** Switches private routes to the Auth0 BFF session during the cutover. */
  readonly AUTH0_ENABLED?: string;
  readonly AUTH0_DOMAIN?: string;
  readonly AUTH0_CLIENT_ID?: string;
  readonly AUTH0_CLIENT_SECRET?: string;
  readonly AUTH0_REDIRECT_URI?: string;
  readonly AUTH0_POST_LOGOUT_REDIRECT_URI?: string;
  readonly AUTH0_SESSION_SECRET?: string;
  readonly AUTH0_DATABASE_CONNECTION?: string;
  readonly APP_ORIGIN?: string;
  readonly TURSO_DATABASE_URL?: string;
  readonly TURSO_AUTH_TOKEN?: string;
  readonly MEDIA_BUCKET?: MediaObjectStore & MediaObjectReader;
  readonly MEDIA_BUCKET_SCOPE?: string;
  readonly EMAIL_DELIVERY_ENABLED?: string;
  /** Enables the daily closed-quote retention mark/purge job. */
  readonly QUOTE_RETENTION_ENABLED?: string;
  readonly GMAIL_OAUTH_CLIENT_ID?: string;
  readonly GMAIL_OAUTH_CLIENT_SECRET?: string;
  readonly GMAIL_OAUTH_REFRESH_TOKEN?: string;
  readonly GMAIL_SENDER_ADDRESS?: string;
  /** Cloudflare Web Analytics credentials stay server-side as Worker secrets. */
  readonly CLOUDFLARE_ANALYTICS_API_TOKEN?: string;
  readonly CLOUDFLARE_ANALYTICS_ACCOUNT_TAG?: string;
  readonly CLOUDFLARE_ANALYTICS_SITE_TAG?: string;
  readonly CLOUDFLARE_ANALYTICS_HOSTNAME?: string;
  /** Google Contacts secrets are read only from the Worker environment. */
  readonly GOOGLE_CONTACTS_SYNC_ENABLED?: string;
  readonly GOOGLE_CONTACTS_OAUTH_CLIENT_ID?: string;
  readonly GOOGLE_CONTACTS_OAUTH_CLIENT_SECRET?: string;
  readonly GOOGLE_CONTACTS_OAUTH_REDIRECT_URI?: string;
  readonly GOOGLE_CONTACTS_TOKEN_ENCRYPTION_KEY?: string;
  readonly GOOGLE_CONTACTS_SOURCE_GROUP_RESOURCE_NAME?: string;
}

export function createWorkerRequestHandler(deps: WorkerDeps = {}) {
  const version = deps.version ?? "0.0.0";

  return async function handleRequest(request: Request, env: WorkerEnv = {}): Promise<Response> {
    const requestId = crypto.randomUUID();
    const url = new URL(request.url);

    if (
      (url.pathname.startsWith("/api/") || url.pathname === "/auth/change-password") &&
      !isMutationOriginAllowed(request, env.APP_ORIGIN)
    ) {
      return errorResponse(
        "FORBIDDEN",
        "El origen de la solicitud no está permitido.",
        requestId,
        403,
      );
    }

    const executor =
      deps.turso?.executor ??
      (env.TURSO_DATABASE_URL && env.TURSO_AUTH_TOKEN
        ? createTursoExecutor(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN)
        : undefined);

    const accessContext: AccessAuthContext = {
      accessTeamDomain: env.ACCESS_TEAM_DOMAIN,
      accessAud: env.ACCESS_AUD,
      jwks: deps.accessAuth?.jwks,
      nowSeconds: deps.accessAuth?.nowSeconds,
    };
    const auth0Context: Auth0AuthContext = {
      domain: env.AUTH0_DOMAIN,
      clientId: env.AUTH0_CLIENT_ID,
      clientSecret: env.AUTH0_CLIENT_SECRET,
      redirectUri: env.AUTH0_REDIRECT_URI,
      postLogoutRedirectUri: env.AUTH0_POST_LOGOUT_REDIRECT_URI,
      sessionSecret: env.AUTH0_SESSION_SECRET,
      databaseConnection: env.AUTH0_DATABASE_CONNECTION,
      fetcher: deps.auth0?.fetcher,
      jwks: deps.auth0?.jwks,
      nowSeconds: deps.auth0?.nowSeconds,
    };

    if (request.method === "GET" && url.pathname === HEALTH_ENDPOINT) {
      return json({
        service: "publiex-admin",
        status: "ok",
        version,
        request_id: requestId,
      });
    }

    if (url.pathname === "/auth/login") {
      if (request.method !== "GET") {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }
      if (env.AUTH0_ENABLED !== "true") {
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      }
      try {
        return await createAuth0LoginResponse(auth0Context);
      } catch {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "El inicio de sesion no esta configurado.",
          requestId,
          503,
        );
      }
    }

    if (url.pathname === "/auth/callback") {
      if (request.method !== "GET") {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }
      if (env.AUTH0_ENABLED !== "true") {
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      }
      try {
        return await handleAuth0Callback(request, auth0Context, executor, deps.turso?.clock);
      } catch {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "El servicio de autenticacion no esta configurado.",
          requestId,
          503,
        );
      }
    }

    if (url.pathname === "/auth/logout") {
      if (!["GET", "POST"].includes(request.method)) {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }
      if (env.AUTH0_ENABLED !== "true") {
        return new Response(null, {
          status: 302,
          headers: { Location: "/cdn-cgi/access/logout", "Cache-Control": "no-store" },
        });
      }
      return handleAuth0Logout(request, auth0Context, executor, deps.turso?.clock);
    }

    if (url.pathname === "/auth/change-password") {
      if (request.method !== "POST") {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }
      if (env.AUTH0_ENABLED !== "true") {
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      }
      const result = await requestAuth0PasswordChange(request, auth0Context, executor);
      if (result.status === "unauthorized") {
        return errorResponse("UNAUTHORIZED", "Acceso no autorizado.", requestId, 401);
      }
      if (result.status === "unavailable") {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "No se pudo iniciar el cambio de contraseña.",
          requestId,
          503,
        );
      }
      return json(
        {
          message: "Si la cuenta está habilitada, recibirás un enlace para cambiar la contraseña.",
          request_id: requestId,
        },
        { status: 202 },
      );
    }

    if (url.pathname === GOOGLE_CONTACTS_CALLBACK_ENDPOINT) {
      const clearState = (response: Response): Response => {
        const headers = new Headers(response.headers);
        headers.append("Set-Cookie", clearOauthStateCookie());
        return new Response(response.body, { status: response.status, headers });
      };
      if (request.method !== "GET") {
        return clearState(
          errorResponse(
            "METHOD_NOT_ALLOWED",
            "Metodo no permitido para esta ruta.",
            requestId,
            405,
          ),
        );
      }
      // The current Auth0 cutover does not expose an owner/permission claim to
      // the Worker. Refuse to custody a refresh token until that boundary is
      // explicitly wired; Access + the internal owner directory is the only
      // supported callback path in this local cut.
      if (env.AUTH0_ENABLED === "true" || env.INTERNAL_AUTH_ENABLED !== "true") {
        return clearState(
          errorResponse(
            "FORBIDDEN",
            "La conexión de Google requiere autorización owner-only configurada.",
            requestId,
            403,
          ),
        );
      }
      if (!hasOnlyQueryKeys(url.searchParams, ["code", "state", "error", "error_description"])) {
        return clearState(
          errorResponse("VALIDATION_ERROR", "Los parametros OAuth no son validos.", requestId, 400),
        );
      }
      const callbackIdentity = await verifyAccessRequest(request, accessContext);
      if (!callbackIdentity) {
        return clearState(errorResponse("UNAUTHORIZED", "Acceso no autorizado.", requestId, 401));
      }
      if (!executor) {
        return clearState(
          errorResponse(
            "SERVICE_UNAVAILABLE",
            "La base de datos no esta configurada.",
            requestId,
            503,
          ),
        );
      }
      const callbackAuthorization = await resolveInternalAuthorization(executor, callbackIdentity);
      if (callbackAuthorization.status === "unavailable") {
        return clearState(
          errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo validar la autorización interna.",
            requestId,
            503,
          ),
        );
      }
      if (
        callbackAuthorization.status === "forbidden" ||
        !isOwnerGoogleContactsContext(callbackAuthorization.context)
      ) {
        return clearState(
          errorResponse(
            "FORBIDDEN",
            "No tienes permisos para conectar Google Contacts.",
            requestId,
            403,
          ),
        );
      }

      const state = url.searchParams.get("state");
      const cookieState = readOauthStateCookie(request.headers.get("cookie"));
      if (!state || !cookieState || state !== cookieState.state) {
        return clearState(
          errorResponse("VALIDATION_ERROR", "El estado OAuth no es válido.", requestId, 400),
        );
      }
      const stateHash = await hashGoogleOAuthState(state).catch(() => undefined);
      if (!stateHash) {
        return clearState(
          errorResponse("VALIDATION_ERROR", "El estado OAuth no es válido.", requestId, 400),
        );
      }
      const repository = new GoogleContactsRepository(executor, workerClock(deps.turso?.clock));
      const stateRecord = await repository.consumeOAuthState(
        stateHash,
        callbackIdentity.subject,
        workerClock(deps.turso?.clock).nowIso(),
      );
      if (
        !stateRecord ||
        stateRecord.redirectUri !== env.GOOGLE_CONTACTS_OAUTH_REDIRECT_URI?.trim()
      ) {
        return clearState(
          errorResponse(
            "VALIDATION_ERROR",
            "La sesión OAuth expiró o no coincide.",
            requestId,
            400,
          ),
        );
      }
      const code = url.searchParams.get("code");
      if (!code || url.searchParams.has("error")) {
        return clearState(
          errorResponse("UNAUTHORIZED", "La autorización de Google fue cancelada.", requestId, 401),
        );
      }

      const oauthConfig = googleContactsOAuthConfig(env);
      try {
        const tokenSet = await exchangeGoogleOAuthCode(
          oauthConfig,
          code,
          cookieState.codeVerifier,
          deps.googleContacts?.oauthFetch,
        );
        const encrypted = await encryptGoogleRefreshToken(
          tokenSet.refreshToken,
          env.GOOGLE_CONTACTS_TOKEN_ENCRYPTION_KEY?.trim() ?? "",
        );
        await repository.saveConnected({
          subjectHash: await hashGoogleContactsSubject(callbackIdentity.subject),
          accountEmailMasked: null,
          encryptedRefreshToken: encrypted.ciphertext,
          tokenIv: encrypted.iv,
          tokenKeyVersion: encrypted.keyVersion,
          grantedScopes: tokenSet.grantedScopes,
          sourceGroupResourceName: env.GOOGLE_CONTACTS_SOURCE_GROUP_RESOURCE_NAME?.trim() || null,
          actor: callbackIdentity.subject,
          requestId,
        });
        const headers = new Headers({
          Location: googleContactsSafeRedirect(request, env, "connected"),
          "Cache-Control": "no-store",
        });
        headers.append("Set-Cookie", clearOauthStateCookie());
        return new Response(null, { status: 302, headers });
      } catch (error) {
        const code = error instanceof GoogleContactsOAuthError ? error.code : "configuration";
        await repository
          .markConnectionError(
            code === "reauthorization_required" ? "reauthorization_required" : "error",
            code,
            callbackIdentity.subject,
            requestId,
          )
          .catch(() => undefined);
        return clearState(
          errorResponse(
            code === "configuration" ? "SERVICE_UNAVAILABLE" : "UNAUTHORIZED",
            googleContactsErrorMessage(code),
            requestId,
            code === "configuration" ? 503 : 401,
          ),
        );
      }
    }

    if (url.pathname === CATALOG_ANALYTICS_EVENTS_ENDPOINT) {
      if (request.method !== "POST") {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }
      if ([...url.searchParams.keys()].length > 0) {
        return errorResponse(
          "VALIDATION_ERROR",
          "Los parametros de la métrica no son válidos.",
          requestId,
          400,
        );
      }
      if (!executor) {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "La base de datos no esta configurada.",
          requestId,
          503,
        );
      }

      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
      }
      if (!isCreateCatalogAnalyticsEventRequest(body)) {
        return errorResponse("VALIDATION_ERROR", "La métrica no es válida.", requestId, 400);
      }

      try {
        let snapshot;
        let product;
        if (body.event_type === "product_view" || body.event_type === "add_to_cart") {
          const slug = body.product_slug;
          if (!slug) {
            return errorResponse(
              "VALIDATION_ERROR",
              "El producto de la métrica no es válido.",
              requestId,
              400,
            );
          }
          product = await new CatalogRepository(executor).getProductBySlug(slug);
          if (!product) {
            return errorResponse(
              "VALIDATION_ERROR",
              "El producto de la métrica no está disponible.",
              requestId,
              400,
            );
          }
          snapshot = {
            product_slug: product.slug,
            product_name: product.name,
            category_name: product.category_name,
          };
        }
        await new AnalyticsRepository(executor, deps.turso?.clock).recordEvent(
          body,
          snapshot,
          product,
        );
        const responseBody = { accepted: true as const, request_id: requestId };
        if (!isCatalogAnalyticsEventResponse(responseBody)) throw new TursoUnavailableError();
        return json(responseBody, { status: 202 });
      } catch (error) {
        if (error instanceof AnalyticsValidationError) {
          return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
        }
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "No se pudo registrar la métrica.",
          requestId,
          503,
        );
      }
    }

    const isCatalogRoute =
      url.pathname === CATALOG_CATEGORIES_ENDPOINT ||
      url.pathname === CATALOG_BANNERS_ENDPOINT ||
      url.pathname === CATALOG_PRODUCTS_ENDPOINT ||
      url.pathname.startsWith(`${CATALOG_PRODUCTS_ENDPOINT}/`) ||
      url.pathname === CATALOG_EXCHANGE_RATE_ENDPOINT;
    if (isCatalogRoute) {
      if (request.method !== "GET") {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }
      if (!executor) {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "La base de datos no esta configurada.",
          requestId,
          503,
        );
      }

      const repository = new CatalogRepository(executor);
      if (url.pathname === CATALOG_BANNERS_ENDPOINT) {
        if ([...url.searchParams.keys()].length > 0) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Los parametros de banners no son validos.",
            requestId,
            400,
          );
        }
        try {
          const body = { banners: await repository.listBanners(), request_id: requestId };
          if (!isCatalogBannerListResponse(body)) throw new TursoUnavailableError();
          return json(body);
        } catch {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudieron cargar las promociones públicas.",
            requestId,
            503,
          );
        }
      }

      if (url.pathname === CATALOG_CATEGORIES_ENDPOINT) {
        if ([...url.searchParams.keys()].length > 0) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Los parametros de categorías no son validos.",
            requestId,
            400,
          );
        }
        try {
          const body = { categories: await repository.listCategories(), request_id: requestId };
          if (!isCatalogCategoryListResponse(body)) throw new TursoUnavailableError();
          return json(body);
        } catch {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudieron cargar las categorías públicas.",
            requestId,
            503,
          );
        }
      }

      if (url.pathname === CATALOG_EXCHANGE_RATE_ENDPOINT) {
        if ([...url.searchParams.keys()].length > 0) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Los parametros de la tasa no son validos.",
            requestId,
            400,
          );
        }
        try {
          const body = { rate: await repository.getCurrentRate(), request_id: requestId };
          if (!isCatalogExchangeRateResponse(body)) throw new TursoUnavailableError();
          return json(body);
        } catch {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo cargar la tasa pública.",
            requestId,
            503,
          );
        }
      }

      if (url.pathname === CATALOG_PRODUCTS_ENDPOINT) {
        const query = parseCatalogProductListQuery(url.searchParams);
        if (!query) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Los parametros del catálogo no son validos.",
            requestId,
            400,
          );
        }
        try {
          const page = await repository.listProducts(query);
          const body = { ...page, request_id: requestId };
          if (!isCatalogProductListResponse(body)) throw new TursoUnavailableError();
          return json(body);
        } catch {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudieron cargar los productos públicos.",
            requestId,
            503,
          );
        }
      }

      const segments = url.pathname.slice(CATALOG_PRODUCTS_ENDPOINT.length + 1).split("/");
      if (segments.length !== 1) {
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      }
      const slug = decodePathSegment(segments[0] ?? "");
      if (!slug) {
        return errorResponse("VALIDATION_ERROR", "El slug no es valido.", requestId, 400);
      }
      try {
        const product = await repository.getProductBySlug(slug);
        if (!product) {
          return errorResponse("NOT_FOUND", "El producto solicitado no existe.", requestId, 404);
        }
        const body = { product, request_id: requestId };
        if (!isCatalogProductResponse(body)) throw new TursoUnavailableError();
        return json(body);
      } catch (error) {
        if (error instanceof CatalogValidationError) {
          return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
        }
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "No se pudo cargar el producto público.",
          requestId,
          503,
        );
      }
    }

    let auth0Identity: Auth0Identity | undefined;
    let internalAuthorization: InternalAuthorizationContext | undefined;
    if (env.AUTH0_ENABLED === "true" && url.pathname.startsWith("/api/")) {
      const resolved = await resolveAuth0Session(request, auth0Context, executor);
      if (resolved.status === "unavailable") {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "No se pudo validar la sesion.",
          requestId,
          503,
        );
      }
      if (resolved.status === "unauthorized") {
        return errorResponse("UNAUTHORIZED", "Acceso no autorizado.", requestId, 401);
      }
      auth0Identity = resolved.identity;
    } else {
      auth0Identity = undefined;
    }

    const verifyConfiguredRequest = async () => {
      if (env.AUTH0_ENABLED === "true") return auth0Identity;
      return verifyAccessRequest(request, accessContext);
    };

    // Legacy Access-only mode remains available as a rollback while Auth0 is
    // staged. The previous internal directory is never combined with Auth0.
    if (
      env.AUTH0_ENABLED !== "true" &&
      url.pathname.startsWith("/api/") &&
      env.INTERNAL_AUTH_ENABLED === "true"
    ) {
      const identity = await verifyConfiguredRequest();
      if (!identity) {
        return errorResponse("UNAUTHORIZED", "Acceso no autorizado.", requestId, 401);
      }
      if (!executor) {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "La base de datos no esta configurada.",
          requestId,
          503,
        );
      }

      const resolved = await resolveInternalAuthorization(executor, identity);
      if (resolved.status === "unavailable") {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "No se pudo validar la autorización interna.",
          requestId,
          503,
        );
      }
      if (
        resolved.status === "forbidden" ||
        !hasInternalPermission(resolved.context, ADMIN_ACCESS_PERMISSION)
      ) {
        return errorResponse("FORBIDDEN", "No tienes permisos para acceder.", requestId, 403);
      }
      internalAuthorization = resolved.context;
    }

    const isGoogleContactsApiRoute =
      url.pathname === GOOGLE_CONTACTS_STATUS_ENDPOINT ||
      url.pathname === GOOGLE_CONTACTS_OAUTH_START_ENDPOINT ||
      url.pathname === GOOGLE_CONTACTS_DISCONNECT_ENDPOINT ||
      url.pathname === GOOGLE_CONTACTS_SYNC_ENDPOINT ||
      url.pathname === GOOGLE_CONTACTS_PROPOSALS_ENDPOINT ||
      url.pathname === GOOGLE_CONTACTS_CONFIRM_ENDPOINT ||
      url.pathname.startsWith(`${GOOGLE_CONTACTS_RUNS_ENDPOINT}/`);
    if (isGoogleContactsApiRoute) {
      const identity = await verifyConfiguredRequest();
      if (!identity) {
        return errorResponse("UNAUTHORIZED", "Acceso no autorizado.", requestId, 401);
      }
      // Owner-only is intentionally strict until Auth0 exposes the same
      // internal permission boundary. No authenticated session alone may
      // connect, disconnect, or confirm a Google refresh token.
      if (!internalAuthorization || !isOwnerGoogleContactsContext(internalAuthorization)) {
        return errorResponse(
          "FORBIDDEN",
          "No tienes permisos para administrar Google Contacts.",
          requestId,
          403,
        );
      }
      if (!executor) {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "La base de datos no esta configurada.",
          requestId,
          503,
        );
      }
      const clock = workerClock(deps.turso?.clock);
      const repository = new GoogleContactsRepository(executor, clock);
      const actor = identity.subject;

      if (url.pathname === GOOGLE_CONTACTS_STATUS_ENDPOINT) {
        if (request.method !== "GET") {
          return errorResponse(
            "METHOD_NOT_ALLOWED",
            "Metodo no permitido para esta ruta.",
            requestId,
            405,
          );
        }
        const invalidQuery = unexpectedQueryResponse(request, url, requestId);
        if (invalidQuery) return invalidQuery;
        try {
          const body = { connection: await repository.getStatus(), request_id: requestId };
          if (!isGoogleContactsStatusResponse(body)) throw new TursoUnavailableError();
          return json(body);
        } catch {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo leer el estado de Google Contacts.",
            requestId,
            503,
          );
        }
      }

      if (url.pathname === GOOGLE_CONTACTS_OAUTH_START_ENDPOINT) {
        if (request.method !== "POST") {
          return errorResponse(
            "METHOD_NOT_ALLOWED",
            "Metodo no permitido para esta ruta.",
            requestId,
            405,
          );
        }
        if (!hasOnlyQueryKeys(url.searchParams, [])) {
          return errorResponse("VALIDATION_ERROR", "La ruta no admite parametros.", requestId, 400);
        }
        const state = createGoogleOAuthState();
        const codeVerifier = createGoogleOAuthPkceVerifier();
        const stateHash = await hashGoogleOAuthState(state);
        const config = googleContactsOAuthConfig(env);
        try {
          const expiresAt = new Date(Date.parse(clock.nowIso()) + 10 * 60 * 1000).toISOString();
          await repository.createOAuthState(stateHash, actor, null, config.redirectUri, expiresAt);
          const authorizationUrl = createGoogleAuthorizationUrl(
            config,
            state,
            await googleOAuthPkceChallenge(codeVerifier),
          );
          const body = { authorization_url: authorizationUrl, request_id: requestId };
          if (!isGoogleContactsOAuthStartResponse(body)) throw new TursoUnavailableError();
          const headers = new Headers({ "Set-Cookie": oauthStateCookie(state, codeVerifier) });
          return json(body, { headers });
        } catch (error) {
          if (error instanceof GoogleContactsOAuthError && error.kind === "configuration") {
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              googleContactsErrorMessage(error.code),
              requestId,
              503,
            );
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo iniciar la conexión de Google Contacts.",
            requestId,
            503,
          );
        }
      }

      if (url.pathname === GOOGLE_CONTACTS_DISCONNECT_ENDPOINT) {
        if (request.method !== "POST") {
          return errorResponse(
            "METHOD_NOT_ALLOWED",
            "Metodo no permitido para esta ruta.",
            requestId,
            405,
          );
        }
        if (!hasOnlyQueryKeys(url.searchParams, [])) {
          return errorResponse("VALIDATION_ERROR", "La ruta no admite parametros.", requestId, 400);
        }
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key)) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        }
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }
        if (!isGoogleContactsDisconnectRequest(body)) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Debes confirmar la desconexión de Google Contacts.",
            requestId,
            400,
          );
        }
        const credentials = await repository.getConnectionCredentials().catch(() => undefined);
        let refreshToken: string | undefined;
        if (
          credentials?.encryptedRefreshToken &&
          credentials.tokenIv &&
          env.GOOGLE_CONTACTS_TOKEN_ENCRYPTION_KEY
        ) {
          refreshToken = await decryptGoogleRefreshToken(
            {
              ciphertext: credentials.encryptedRefreshToken,
              iv: credentials.tokenIv,
              keyVersion: credentials.tokenKeyVersion,
            },
            env.GOOGLE_CONTACTS_TOKEN_ENCRYPTION_KEY,
          ).catch(() => undefined);
        }
        try {
          const result = await withIdempotency<{ readonly disconnected: true }>(
            executor,
            clock,
            "google_contacts:disconnect",
            key,
            actor,
            body,
            async (transaction) => {
              await repository.disconnectInTransaction(transaction, actor, requestId);
              return { disconnected: true as const };
            },
          );
          if (!result.replayed && refreshToken) {
            await revokeGoogleToken(refreshToken, deps.googleContacts?.oauthFetch);
          }
          return json({ ...result.value, request_id: requestId });
        } catch (error) {
          if (error instanceof IdempotencyConflictError) {
            return errorResponse(
              "IDEMPOTENCY_CONFLICT",
              "La clave de idempotencia no coincide.",
              requestId,
              409,
            );
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo desconectar Google Contacts.",
            requestId,
            503,
          );
        }
      }

      if (url.pathname === GOOGLE_CONTACTS_SYNC_ENDPOINT) {
        if (request.method !== "POST") {
          return errorResponse(
            "METHOD_NOT_ALLOWED",
            "Metodo no permitido para esta ruta.",
            requestId,
            405,
          );
        }
        if (!hasOnlyQueryKeys(url.searchParams, [])) {
          return errorResponse("VALIDATION_ERROR", "La ruta no admite parametros.", requestId, 400);
        }
        const coordinator = new GoogleContactsSyncCoordinator(
          repository,
          new GoogleContactsProvider(
            {
              sourceGroupResourceName: env.GOOGLE_CONTACTS_SOURCE_GROUP_RESOURCE_NAME,
            },
            deps.googleContacts?.peopleFetch,
          ),
          {
            enabled: env.GOOGLE_CONTACTS_SYNC_ENABLED === "true",
            keyMaterial: env.GOOGLE_CONTACTS_TOKEN_ENCRYPTION_KEY,
            oauth: googleContactsOAuthConfig(env),
            fetchImpl: deps.googleContacts?.oauthFetch,
            clock,
          },
        );
        const outcome = await coordinator.run("manual", actor, requestId);
        if (outcome.kind === "already_running") {
          return errorResponse(
            "SYNC_ALREADY_RUNNING",
            "Ya hay una sincronización de Google Contacts en curso.",
            requestId,
            409,
          );
        }
        if (outcome.kind !== "completed" || !outcome.run) {
          const status = outcome.kind === "not_connected" ? 409 : 503;
          return errorResponse(
            outcome.errorCode === "reauthorization_required"
              ? "UNAUTHORIZED"
              : "SERVICE_UNAVAILABLE",
            googleContactsErrorMessage(outcome.errorCode ?? outcome.kind),
            requestId,
            status,
          );
        }
        const body = { run: outcome.run, request_id: requestId };
        if (!isGoogleContactsSyncResponse(body)) {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "La respuesta de sincronización no es válida.",
            requestId,
            503,
          );
        }
        return json(body, { status: 202 });
      }

      if (url.pathname.startsWith(`${GOOGLE_CONTACTS_RUNS_ENDPOINT}/`)) {
        if (request.method !== "GET") {
          return errorResponse(
            "METHOD_NOT_ALLOWED",
            "Metodo no permitido para esta ruta.",
            requestId,
            405,
          );
        }
        const invalidQuery = unexpectedQueryResponse(request, url, requestId);
        if (invalidQuery) return invalidQuery;
        const runId = decodePathSegment(
          url.pathname.slice(`${GOOGLE_CONTACTS_RUNS_ENDPOINT}/`.length),
        );
        if (!runId || runId.includes("/")) {
          return errorResponse(
            "VALIDATION_ERROR",
            "El identificador de ejecución no es válido.",
            requestId,
            400,
          );
        }
        const run = await repository.getRun(runId).catch(() => undefined);
        if (!run)
          return errorResponse("NOT_FOUND", "La ejecución solicitada no existe.", requestId, 404);
        const body = { run, request_id: requestId };
        if (!isGoogleContactsRunResponse(body)) {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "La ejecución no tiene un formato válido.",
            requestId,
            503,
          );
        }
        return json(body);
      }

      if (url.pathname === GOOGLE_CONTACTS_PROPOSALS_ENDPOINT) {
        if (request.method !== "GET") {
          return errorResponse(
            "METHOD_NOT_ALLOWED",
            "Metodo no permitido para esta ruta.",
            requestId,
            405,
          );
        }
        const query = parseGoogleContactsProposalQuery(url.searchParams);
        if (!query) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Los filtros de propuestas no son válidos.",
            requestId,
            400,
          );
        }
        try {
          const page = await repository.listProposals(query);
          const body = { ...page, request_id: requestId };
          if (!isGoogleContactsProposalListResponse(body)) throw new TursoUnavailableError();
          return json(body);
        } catch {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudieron cargar las propuestas de Google Contacts.",
            requestId,
            503,
          );
        }
      }

      if (url.pathname === GOOGLE_CONTACTS_CONFIRM_ENDPOINT) {
        if (request.method !== "POST") {
          return errorResponse(
            "METHOD_NOT_ALLOWED",
            "Metodo no permitido para esta ruta.",
            requestId,
            405,
          );
        }
        if (!hasOnlyQueryKeys(url.searchParams, [])) {
          return errorResponse("VALIDATION_ERROR", "La ruta no admite parametros.", requestId, 400);
        }
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key)) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        }
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }
        if (!isGoogleContactsConfirmRequest(body)) {
          return errorResponse(
            "VALIDATION_ERROR",
            "La confirmación de propuestas no es válida.",
            requestId,
            400,
          );
        }
        try {
          const result = await withIdempotency(
            executor,
            clock,
            "google_contacts:proposals:confirm",
            key,
            actor,
            body,
            (transaction) =>
              repository.confirmProposalsInTransaction(
                transaction,
                body.proposals,
                actor,
                requestId,
              ),
          );
          const responseBody = { result: result.value, request_id: requestId };
          if (!isGoogleContactsConfirmResponse(responseBody)) {
            throw new TursoUnavailableError();
          }
          return json(responseBody);
        } catch (error) {
          if (error instanceof IdempotencyConflictError) {
            return errorResponse(
              "IDEMPOTENCY_CONFLICT",
              "La clave de idempotencia no coincide.",
              requestId,
              409,
            );
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudieron confirmar las propuestas.",
            requestId,
            503,
          );
        }
      }
    }

    if (url.pathname === SESSION_ENDPOINT) {
      if (request.method !== "GET") {
        return json(
          {
            error: {
              code: "METHOD_NOT_ALLOWED",
              message: "Metodo no permitido para esta ruta.",
              request_id: requestId,
            },
          },
          { status: 405 },
        );
      }

      const identity = await verifyConfiguredRequest();
      if (!identity) {
        return json(
          {
            error: {
              code: "UNAUTHORIZED",
              message: "Acceso no autorizado.",
              request_id: requestId,
            },
          },
          { status: 401 },
        );
      }

      const invalidQuery = unexpectedQueryResponse(request, url, requestId);
      if (invalidQuery) return invalidQuery;

      return json({
        user: {
          id: internalAuthorization?.userId ?? identity.subject,
          display_name:
            internalAuthorization?.displayName ?? identity.displayName ?? identity.email,
          roles:
            internalAuthorization?.roles ?? (env.AUTH0_ENABLED === "true" ? [] : ["owner_admin"]),
          permissions:
            internalAuthorization?.permissions ??
            (env.AUTH0_ENABLED === "true" ? [] : [ADMIN_ACCESS_PERMISSION]),
        },
        request_id: requestId,
      });
    }

    if (url.pathname === CONTROL_ENDPOINT) {
      if (request.method !== "GET") {
        return json(
          {
            error: {
              code: "METHOD_NOT_ALLOWED",
              message: "Metodo no permitido para esta ruta.",
              request_id: requestId,
            },
          },
          { status: 405 },
        );
      }

      const identity = await verifyConfiguredRequest();
      if (!identity) {
        return json(
          {
            error: {
              code: "UNAUTHORIZED",
              message: "Acceso no autorizado.",
              request_id: requestId,
            },
          },
          { status: 401 },
        );
      }

      const invalidQuery = unexpectedQueryResponse(request, url, requestId);
      if (invalidQuery) return invalidQuery;

      return json({ authorized: true, request_id: requestId });
    }

    if (url.pathname === DASHBOARD_ENDPOINT) {
      if (request.method !== "GET") {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }

      const identity = await verifyConfiguredRequest();
      if (!identity) {
        return errorResponse("UNAUTHORIZED", "Acceso no autorizado.", requestId, 401);
      }

      const query = parseDashboardQuery(url.searchParams);
      if (!query) {
        return errorResponse(
          "VALIDATION_ERROR",
          "Los parametros del dashboard no son validos.",
          requestId,
          400,
          dashboardQueryIssues(url.searchParams),
        );
      }
      if (!executor) {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "La base de datos no esta configurada.",
          requestId,
          503,
        );
      }

      try {
        const dashboard = await new DashboardRepository(executor, deps.turso?.clock).get(
          query.month,
        );
        return json({ ...dashboard, request_id: requestId });
      } catch (error) {
        if (error instanceof DashboardValidationError) {
          return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
        }
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "No se pudo cargar el dashboard.",
          requestId,
          503,
        );
      }
    }

    if (url.pathname === REPORTS_ENDPOINT) {
      if (request.method !== "GET") {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }

      const identity = await verifyConfiguredRequest();
      if (!identity) {
        return errorResponse("UNAUTHORIZED", "Acceso no autorizado.", requestId, 401);
      }

      const query = parseReportQuery(url.searchParams);
      if (!query) {
        return errorResponse(
          "VALIDATION_ERROR",
          "Los parametros del informe no son validos.",
          requestId,
          400,
        );
      }
      if (!executor) {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "La base de datos no esta configurada.",
          requestId,
          503,
        );
      }

      try {
        const report = await new ReportsRepository(executor).get(query);
        return json({ ...report, request_id: requestId });
      } catch (error) {
        if (error instanceof ReportValidationError) {
          return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
        }
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "No se pudo cargar el informe.",
          requestId,
          503,
        );
      }
    }

    if (
      url.pathname === WEBSITE_ENDPOINT ||
      url.pathname === WEBSITE_ANALYTICS_ENDPOINT ||
      url.pathname === WEBSITE_RATE_ENDPOINT ||
      url.pathname === WEBSITE_PUBLICATION_ENDPOINT ||
      url.pathname === WEBSITE_BANNERS_ENDPOINT ||
      url.pathname.startsWith(`${WEBSITE_BANNERS_ENDPOINT}/`)
    ) {
      const identity = await verifyConfiguredRequest();
      if (!identity) {
        return errorResponse("UNAUTHORIZED", "Acceso no autorizado.", requestId, 401);
      }

      if (url.pathname !== WEBSITE_ANALYTICS_ENDPOINT) {
        const invalidQuery = unexpectedQueryResponse(request, url, requestId);
        if (invalidQuery) return invalidQuery;
      }

      if (!executor) {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "La base de datos no esta configurada.",
          requestId,
          503,
        );
      }

      const repository = new WebsiteRepository(executor, deps.turso?.clock);

      if (url.pathname === WEBSITE_ANALYTICS_ENDPOINT) {
        const query = parseWebsiteAnalyticsQuery(url.searchParams);
        if (!query) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Los parametros de analítica no son válidos.",
            requestId,
            400,
          );
        }
        try {
          const trafficProvider =
            deps.analytics?.trafficProvider ??
            createCloudflareTrafficProvider({
              apiToken: env.CLOUDFLARE_ANALYTICS_API_TOKEN,
              accountTag: env.CLOUDFLARE_ANALYTICS_ACCOUNT_TAG,
              siteTag: env.CLOUDFLARE_ANALYTICS_SITE_TAG,
              hostname: env.CLOUDFLARE_ANALYTICS_HOSTNAME,
            });
          const analytics = await new AnalyticsRepository(executor, deps.turso?.clock).get(
            query,
            trafficProvider,
          );
          const body = { ...analytics, request_id: requestId };
          if (!isWebsiteAnalyticsResponse(body)) throw new TursoUnavailableError();
          return json(body);
        } catch (error) {
          if (error instanceof AnalyticsValidationError) {
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudieron cargar las analíticas.",
            requestId,
            503,
          );
        }
      }

      if (
        url.pathname === WEBSITE_BANNERS_ENDPOINT ||
        url.pathname.startsWith(`${WEBSITE_BANNERS_ENDPOINT}/`)
      ) {
        const bannerRepository = new BannerRepository(executor, deps.turso?.clock);
        const clock =
          deps.turso?.clock ??
          ({
            nowIso: () => new Date().toISOString(),
            uuid: () => crypto.randomUUID(),
          } satisfies TursoClock);

        if (url.pathname === WEBSITE_BANNERS_ENDPOINT && request.method === "GET") {
          try {
            const banners = await bannerRepository.list();
            return json({ banners, request_id: requestId });
          } catch {
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudieron cargar los banners.",
              requestId,
              503,
            );
          }
        }

        if (url.pathname === WEBSITE_BANNERS_ENDPOINT && request.method === "POST") {
          const key = request.headers.get("Idempotency-Key");
          if (!isUuid(key)) {
            return errorResponse(
              "VALIDATION_ERROR",
              "Falta una clave de idempotencia UUID.",
              requestId,
              400,
            );
          }
          let body: unknown;
          try {
            body = await request.json();
          } catch {
            return errorResponse(
              "VALIDATION_ERROR",
              "El cuerpo no es JSON valido.",
              requestId,
              400,
            );
          }
          if (!isCreateWebsiteBannerRequest(body)) {
            return errorResponse("VALIDATION_ERROR", "El banner no es válido.", requestId, 400);
          }
          try {
            const result = await withIdempotency(
              executor,
              clock,
              "website:banners:create",
              key,
              identity.subject,
              body,
              (transaction) =>
                new BannerRepository(
                  {
                    execute: transaction.execute.bind(transaction),
                    transaction: async (callback) => callback(transaction),
                  },
                  clock,
                ).create(body, identity.subject, requestId),
            );
            return json(
              { banner: result.value, request_id: requestId },
              { status: 201, headers: { ETag: `"${result.value.revision}"` } },
            );
          } catch (error) {
            if (error instanceof IdempotencyConflictError) {
              return errorResponse(
                "IDEMPOTENCY_CONFLICT",
                "La clave de idempotencia no coincide.",
                requestId,
                409,
              );
            }
            if (error instanceof BannerValidationError) {
              return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
            }
            if (error instanceof RecordNotFoundError) {
              return errorResponse(
                "NOT_FOUND",
                "El producto o archivo asociado no existe.",
                requestId,
                404,
              );
            }
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudo guardar el banner.",
              requestId,
              503,
            );
          }
        }

        if (url.pathname === WEBSITE_BANNERS_ORDER_ENDPOINT && request.method === "PUT") {
          const key = request.headers.get("Idempotency-Key");
          if (!isUuid(key)) {
            return errorResponse(
              "VALIDATION_ERROR",
              "Falta una clave de idempotencia UUID.",
              requestId,
              400,
            );
          }
          let body: unknown;
          try {
            body = await request.json();
          } catch {
            return errorResponse(
              "VALIDATION_ERROR",
              "El cuerpo no es JSON valido.",
              requestId,
              400,
            );
          }
          if (!isReorderWebsiteBannersRequest(body)) {
            return errorResponse(
              "VALIDATION_ERROR",
              "El orden de banners no es válido.",
              requestId,
              400,
            );
          }
          try {
            const result = await withIdempotency(
              executor,
              clock,
              "website:banners:order",
              key,
              identity.subject,
              body,
              (transaction) =>
                new BannerRepository(
                  {
                    execute: transaction.execute.bind(transaction),
                    transaction: async (callback) => callback(transaction),
                  },
                  clock,
                ).reorder(body, identity.subject, requestId),
            );
            return json({ banners: result.value, request_id: requestId });
          } catch (error) {
            if (error instanceof IdempotencyConflictError) {
              return errorResponse(
                "IDEMPOTENCY_CONFLICT",
                "La clave de idempotencia no coincide.",
                requestId,
                409,
              );
            }
            if (error instanceof BannerSetError) {
              return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
            }
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudo reordenar los banners.",
              requestId,
              503,
            );
          }
        }

        const bannerSegments = url.pathname
          .slice(WEBSITE_BANNERS_ENDPOINT.length + 1)
          .split("/")
          .map((segment) => decodePathSegment(segment));
        if (bannerSegments.length === 2 && bannerSegments[1] === "media") {
          const bannerId = bannerSegments[0];
          if (!bannerId) {
            return errorResponse(
              "VALIDATION_ERROR",
              "El identificador del banner no es válido.",
              requestId,
              400,
            );
          }
          const replacing = request.method === "PUT";
          if (request.method !== "POST" && !replacing) {
            return errorResponse(
              "METHOD_NOT_ALLOWED",
              "Metodo no permitido para cargar o reemplazar la imagen del banner.",
              requestId,
              405,
            );
          }
          const expectedRevision = replacing
            ? parseIfMatch(request.headers.get("If-Match"))
            : undefined;
          if (replacing && expectedRevision === undefined) {
            return errorResponse("PRECONDITION_REQUIRED", "Falta If-Match.", requestId, 428);
          }
          const key = request.headers.get("Idempotency-Key");
          if (!isUuid(key)) {
            return errorResponse(
              "VALIDATION_ERROR",
              "Falta una clave de idempotencia UUID.",
              requestId,
              400,
            );
          }
          let input: MediaUploadInput;
          let metadata: Awaited<ReturnType<typeof prepareMediaUpload>>;
          try {
            input = await parseBannerMediaUpload(request, bannerId);
            metadata = await prepareMediaUpload(input);
          } catch (error) {
            if (error instanceof MediaUploadValidationError) {
              return errorResponse("VALIDATION_ERROR", error.message, requestId, error.status);
            }
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudo leer la carga de imagen del banner.",
              requestId,
              503,
            );
          }
          const mediaStore = deps.mediaStore ?? env.MEDIA_BUCKET;
          if (!mediaStore) {
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "La carga de archivos no esta configurada.",
              requestId,
              503,
            );
          }
          const payload = {
            banner_id: bannerId,
            ...(replacing ? { revision: expectedRevision } : {}),
            mime_type: metadata.mime_type,
            size_bytes: metadata.size_bytes,
            width: metadata.width,
            height: metadata.height,
            checksum_sha256: metadata.checksum_sha256,
            original_filename: metadata.original_filename,
            alt_text: metadata.alt_text,
          };
          try {
            const result = await withIdempotency<BannerMediaMutation>(
              executor,
              clock,
              `website:banners:${bannerId}:media:${replacing ? "replace" : "create"}`,
              key,
              identity.subject,
              payload,
              async (transaction) => {
                const persisted = await uploadAndPersistMedia(
                  {
                    store: mediaStore,
                    clock,
                    persist: (upload) =>
                      replacing
                        ? new BannerRepository(transaction, clock).replaceMediaInTransaction(
                            transaction,
                            bannerId,
                            upload,
                            expectedRevision!,
                            identity.subject,
                            requestId,
                            env.MEDIA_BUCKET_SCOPE?.trim() || "private",
                          )
                        : new BannerRepository(transaction, clock)
                            .attachMediaInTransaction(
                              transaction,
                              bannerId,
                              upload,
                              identity.subject,
                              requestId,
                              env.MEDIA_BUCKET_SCOPE?.trim() || "private",
                            )
                            .then((banner) => ({ banner, deletion: null })),
                  },
                  input,
                );
                return persisted;
              },
            );
            const mutation = normalizeBannerMediaMutation(
              result.value as BannerMediaMutation | WebsiteBanner,
            );
            const cleanup = mutation.deletion
              ? await cleanupMediaAfterCommit(mediaStore, executor, mutation.deletion, clock)
              : "completed";
            if (cleanup === "failed") {
              return errorResponse(
                "SERVICE_UNAVAILABLE",
                "La imagen nueva quedó guardada, pero no se pudo retirar la anterior. Reintenta la limpieza.",
                requestId,
                503,
              );
            }
            return json(
              { banner: mutation.banner, request_id: requestId },
              { headers: { ETag: `"${mutation.banner.revision}"` } },
            );
          } catch (error) {
            if (error instanceof IdempotencyConflictError) {
              return errorResponse(
                "IDEMPOTENCY_CONFLICT",
                "La clave de idempotencia ya fue usada para otra operación.",
                requestId,
                409,
              );
            }
            if (error instanceof MediaUploadValidationError) {
              return errorResponse("VALIDATION_ERROR", error.message, requestId, error.status);
            }
            if (error instanceof RecordNotFoundError) {
              return errorResponse("NOT_FOUND", "El banner solicitado no existe.", requestId, 404);
            }
            if (error instanceof BannerMediaAlreadyAttachedError) {
              return errorResponse(
                "REVISION_CONFLICT",
                replacing
                  ? "El banner cambió antes de reemplazar su imagen. Actualiza y vuelve a intentarlo."
                  : "El banner ya tiene una imagen asociada.",
                requestId,
                409,
              );
            }
            if (error instanceof RevisionConflictError) {
              return errorResponse(
                "REVISION_CONFLICT",
                "El banner cambió antes de reemplazar su imagen. Actualiza y vuelve a intentarlo.",
                requestId,
                409,
              );
            }
            if (error instanceof BannerMediaKeyConflictError) {
              return errorResponse(
                "IDEMPOTENCY_CONFLICT",
                "La clave R2 ya esta asociada a otro objeto.",
                requestId,
                409,
              );
            }
            if (error instanceof MediaUploadCompensationError) {
              return errorResponse(
                "SERVICE_UNAVAILABLE",
                "No se pudo completar la carga de imagen y se requiere revisar su compensación.",
                requestId,
                503,
              );
            }
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudo guardar la imagen del banner.",
              requestId,
              503,
            );
          }
        }
        if (
          bannerSegments.length === 3 &&
          bannerSegments[1] === "media" &&
          bannerSegments[2] &&
          request.method === "DELETE"
        ) {
          const bannerId = bannerSegments[0];
          const mediaId = bannerSegments[2];
          if (!bannerId || !mediaId) {
            return errorResponse(
              "VALIDATION_ERROR",
              "El identificador del recurso no es válido.",
              requestId,
              400,
            );
          }
          const expectedRevision = parseIfMatch(request.headers.get("If-Match"));
          if (expectedRevision === undefined) {
            return errorResponse("PRECONDITION_REQUIRED", "Falta If-Match.", requestId, 428);
          }
          const key = request.headers.get("Idempotency-Key");
          if (!isUuid(key)) {
            return errorResponse(
              "VALIDATION_ERROR",
              "Falta una clave de idempotencia UUID.",
              requestId,
              400,
            );
          }
          const mediaStore = deps.mediaStore ?? env.MEDIA_BUCKET;
          try {
            const result = await withIdempotency<BannerMediaMutation>(
              executor,
              clock,
              `website:banners:${bannerId}:media:delete`,
              key,
              identity.subject,
              { banner_id: bannerId, media_id: mediaId, revision: expectedRevision },
              (transaction) =>
                new BannerRepository(transaction, clock).detachMediaInTransaction(
                  transaction,
                  bannerId,
                  mediaId,
                  expectedRevision,
                  identity.subject,
                  requestId,
                ),
            );
            const mutation = normalizeBannerMediaMutation(
              result.value as BannerMediaMutation | WebsiteBanner,
            );
            const cleanup = mutation.deletion
              ? await cleanupMediaAfterCommit(mediaStore, executor, mutation.deletion, clock)
              : "completed";
            if (cleanup === "failed") {
              return errorResponse(
                "SERVICE_UNAVAILABLE",
                "La imagen se retiró del banner, pero no se pudo eliminar el archivo anterior. Reintenta la limpieza.",
                requestId,
                503,
              );
            }
            return json(
              { banner: mutation.banner, request_id: requestId },
              { headers: { ETag: `"${mutation.banner.revision}"` } },
            );
          } catch (error) {
            if (error instanceof IdempotencyConflictError) {
              return errorResponse(
                "IDEMPOTENCY_CONFLICT",
                "La clave de idempotencia no coincide.",
                requestId,
                409,
              );
            }
            if (error instanceof RevisionConflictError) {
              return errorResponse(
                "REVISION_CONFLICT",
                "El banner cambió antes de retirar su imagen. Actualiza y vuelve a intentarlo.",
                requestId,
                409,
              );
            }
            if (error instanceof RecordNotFoundError) {
              return errorResponse("NOT_FOUND", "La imagen solicitada no existe.", requestId, 404);
            }
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudo retirar la imagen del banner.",
              requestId,
              503,
            );
          }
        }
        if (
          bannerSegments.length === 4 &&
          bannerSegments[1] === "media" &&
          bannerSegments[3] === "content" &&
          bannerSegments[2]
        ) {
          const bannerId = bannerSegments[0];
          const mediaId = bannerSegments[2];
          if (!bannerId || !mediaId) {
            return errorResponse(
              "VALIDATION_ERROR",
              "El identificador del recurso no es válido.",
              requestId,
              400,
            );
          }
          if (request.method !== "GET") {
            return errorResponse(
              "METHOD_NOT_ALLOWED",
              "Metodo no permitido para leer la imagen del banner.",
              requestId,
              405,
            );
          }
          let media: Awaited<ReturnType<BannerRepository["getActiveMedia"]>>;
          try {
            media = await bannerRepository.getActiveMedia(bannerId, mediaId);
          } catch {
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudo comprobar la imagen del banner.",
              requestId,
              503,
            );
          }
          if (!media) {
            return errorResponse("NOT_FOUND", "La imagen solicitada no existe.", requestId, 404);
          }
          const mediaReader = deps.mediaReader ?? env.MEDIA_BUCKET;
          if (!mediaReader) {
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "La lectura de archivos no esta configurada.",
              requestId,
              503,
            );
          }
          try {
            const object = await mediaReader.get(media.r2_key);
            if (!object) {
              return errorResponse(
                "NOT_FOUND",
                "El archivo de la imagen no esta disponible.",
                requestId,
                404,
              );
            }
            const headers = new Headers(API_SECURITY_HEADERS);
            headers.set("content-type", media.mime_type);
            headers.set("content-length", String(media.size_bytes));
            headers.set("cache-control", "private, max-age=300");
            headers.set("cdn-cache-control", "no-store");
            if (object.etag) headers.set("etag", `"${object.etag.replaceAll('"', "")}"`);
            return new Response(object.body, { headers });
          } catch {
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudo leer el archivo de la imagen del banner.",
              requestId,
              503,
            );
          }
        }

        if (bannerSegments.some((segment) => segment === undefined)) {
          return errorResponse(
            "VALIDATION_ERROR",
            "La ruta solicitada no es válida.",
            requestId,
            400,
          );
        }
        if (bannerSegments.length !== 1 || !bannerSegments[0]) {
          return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
        }
        const bannerId = decodePathSegment(bannerSegments[0]);
        if (!bannerId) {
          return errorResponse(
            "VALIDATION_ERROR",
            "El identificador no es válido.",
            requestId,
            400,
          );
        }

        if (request.method === "GET") {
          try {
            const banner = await bannerRepository.get(bannerId);
            if (!banner) {
              return errorResponse("NOT_FOUND", "El banner solicitado no existe.", requestId, 404);
            }
            return json(
              { banner, request_id: requestId },
              { headers: { ETag: `"${banner.revision}"` } },
            );
          } catch {
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudo cargar el banner.",
              requestId,
              503,
            );
          }
        }

        const expectedRevision = parseIfMatch(request.headers.get("If-Match"));
        if (expectedRevision === undefined) {
          return errorResponse("PRECONDITION_REQUIRED", "Falta If-Match.", requestId, 428);
        }
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key)) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        }

        if (request.method === "PATCH") {
          let body: unknown;
          try {
            body = await request.json();
          } catch {
            return errorResponse(
              "VALIDATION_ERROR",
              "El cuerpo no es JSON valido.",
              requestId,
              400,
            );
          }
          if (!isPatchWebsiteBannerRequest(body)) {
            return errorResponse("VALIDATION_ERROR", "El banner no es válido.", requestId, 400);
          }
          try {
            const result = await withIdempotency(
              executor,
              clock,
              `website:banners:${bannerId}:patch`,
              key,
              identity.subject,
              { id: bannerId, revision: expectedRevision, body },
              (transaction) =>
                new BannerRepository(
                  {
                    execute: transaction.execute.bind(transaction),
                    transaction: async (callback) => callback(transaction),
                  },
                  clock,
                ).update(bannerId, body, expectedRevision, identity.subject, requestId),
            );
            return json(
              { banner: result.value, request_id: requestId },
              { headers: { ETag: `"${result.value.revision}"` } },
            );
          } catch (error) {
            if (error instanceof IdempotencyConflictError) {
              return errorResponse(
                "IDEMPOTENCY_CONFLICT",
                "La clave de idempotencia no coincide.",
                requestId,
                409,
              );
            }
            if (error instanceof RevisionConflictError) {
              return errorResponse(
                "REVISION_CONFLICT",
                "El banner cambió antes de guardar.",
                requestId,
                409,
              );
            }
            if (error instanceof RecordNotFoundError) {
              return errorResponse(
                "NOT_FOUND",
                "El banner o archivo asociado no existe.",
                requestId,
                404,
              );
            }
            if (error instanceof BannerValidationError) {
              return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
            }
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudo actualizar el banner.",
              requestId,
              503,
            );
          }
        }

        if (request.method === "DELETE") {
          try {
            const result = await withIdempotency<{
              readonly deleted: true;
              readonly deletion: MediaDeletionTarget | null;
            }>(
              executor,
              clock,
              `website:banners:${bannerId}:delete`,
              key,
              identity.subject,
              { id: bannerId, revision: expectedRevision },
              async (transaction) => {
                const deletion = await new BannerRepository(
                  {
                    execute: transaction.execute.bind(transaction),
                    transaction: async (callback) => callback(transaction),
                  },
                  clock,
                ).remove(bannerId, expectedRevision, identity.subject, requestId);
                return { deleted: true, deletion };
              },
            );
            const mediaStore = deps.mediaStore ?? env.MEDIA_BUCKET;
            if (result.value.deletion) {
              const cleanup = await cleanupMediaAfterCommit(
                mediaStore,
                executor,
                result.value.deletion,
                clock,
              );
              if (cleanup === "failed") {
                return errorResponse(
                  "SERVICE_UNAVAILABLE",
                  "El banner se eliminó, pero no se pudo retirar su archivo. Reintenta la limpieza.",
                  requestId,
                  503,
                );
              }
            }
            return new Response(null, {
              status: 204,
              headers: { "cache-control": "no-store", "cdn-cache-control": "no-store" },
            });
          } catch (error) {
            if (error instanceof IdempotencyConflictError) {
              return errorResponse(
                "IDEMPOTENCY_CONFLICT",
                "La clave de idempotencia no coincide.",
                requestId,
                409,
              );
            }
            if (error instanceof RevisionConflictError) {
              return errorResponse(
                "REVISION_CONFLICT",
                "El banner cambió antes de eliminarse.",
                requestId,
                409,
              );
            }
            if (error instanceof RecordNotFoundError) {
              return errorResponse("NOT_FOUND", "El banner solicitado no existe.", requestId, 404);
            }
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudo eliminar el banner.",
              requestId,
              503,
            );
          }
        }

        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }

      if (url.pathname === WEBSITE_ENDPOINT) {
        if (request.method !== "GET") {
          return errorResponse(
            "METHOD_NOT_ALLOWED",
            "Metodo no permitido para esta ruta.",
            requestId,
            405,
          );
        }
        try {
          const publication = await repository.getPublication();
          if (!publication) {
            return errorResponse("NOT_FOUND", "La configuracion web no existe.", requestId, 404);
          }
          const rate = await repository.getCurrentRate();
          return json({ rate: rate ?? null, publication, request_id: requestId });
        } catch {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo cargar la configuración web.",
            requestId,
            503,
          );
        }
      }

      if (url.pathname === WEBSITE_RATE_ENDPOINT) {
        if (request.method === "GET") {
          try {
            const [current, history] = await Promise.all([
              repository.getCurrentRate(),
              repository.getRateHistory(),
            ]);
            return json({ current: current ?? null, history, request_id: requestId });
          } catch {
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudo leer la tasa de cambio.",
              requestId,
              503,
            );
          }
        }

        if (request.method === "PUT") {
          let body: unknown;
          try {
            body = await request.json();
          } catch {
            return errorResponse(
              "VALIDATION_ERROR",
              "El cuerpo no es JSON valido.",
              requestId,
              400,
            );
          }
          const validationMessage = validateWebsiteRateRequest(body);
          if (!isUpdateWebsiteRateRequest(body) || validationMessage) {
            return errorResponse(
              "VALIDATION_ERROR",
              validationMessage ?? "La tasa de cambio no es válida.",
              requestId,
              400,
            );
          }
          try {
            await repository.updateRate(body, identity.subject, requestId);
            const [current, history] = await Promise.all([
              repository.getCurrentRate(),
              repository.getRateHistory(),
            ]);
            return json({ current: current ?? null, history, request_id: requestId });
          } catch (error) {
            if (error instanceof WebsiteValidationError) {
              return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
            }
            if (error instanceof RevisionConflictError) {
              return errorResponse(
                "REVISION_CONFLICT",
                "La tasa cambió antes de guardar. Actualiza y vuelve a intentarlo.",
                requestId,
                409,
              );
            }
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudo guardar la tasa de cambio.",
              requestId,
              503,
            );
          }
        }

        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }

      if (request.method === "GET") {
        try {
          const publication = await repository.getPublication();
          if (!publication) {
            return errorResponse("NOT_FOUND", "La configuracion web no existe.", requestId, 404);
          }
          return json({ publication, request_id: requestId });
        } catch {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo leer el estado de publicación.",
            requestId,
            503,
          );
        }
      }

      if (request.method === "PUT") {
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }
        if (!isUpdateWebsitePublicationRequest(body)) {
          return errorResponse(
            "VALIDATION_ERROR",
            "El control de publicación no tiene datos válidos.",
            requestId,
            400,
          );
        }
        try {
          const publication = await repository.updatePublication(body, identity.subject, requestId);
          return json({ publication, request_id: requestId });
        } catch (error) {
          if (error instanceof RevisionConflictError) {
            return errorResponse(
              "REVISION_CONFLICT",
              "La configuración de publicación cambió antes de guardar.",
              requestId,
              409,
            );
          }
          if (error instanceof RecordNotFoundError) {
            return errorResponse("NOT_FOUND", "La configuración web no existe.", requestId, 404);
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo guardar el control de publicación.",
            requestId,
            503,
          );
        }
      }

      return errorResponse(
        "METHOD_NOT_ALLOWED",
        "Metodo no permitido para esta ruta.",
        requestId,
        405,
      );
    }

    if (url.pathname === QUOTE_RETENTION_SETTINGS_ENDPOINT) {
      const identity = await verifyConfiguredRequest();
      if (!identity) {
        return errorResponse("UNAUTHORIZED", "Acceso no autorizado.", requestId, 401);
      }

      // Access-only deployments without the internal directory already treat
      // the authenticated user as the owner/admin. Once the directory is
      // enabled, only the owner-admin role may change this destructive policy.
      const canManageRetention =
        env.AUTH0_ENABLED === "true" ||
        env.INTERNAL_AUTH_ENABLED !== "true" ||
        internalAuthorization?.roles.includes(OWNER_ADMIN_ROLE) === true;

      const invalidQuery = unexpectedQueryResponse(request, url, requestId);
      if (invalidQuery) return invalidQuery;
      if (!executor) {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "La base de datos no esta configurada.",
          requestId,
          503,
        );
      }
      const clock: TursoClock = deps.turso?.clock ?? {
        nowIso: () => new Date().toISOString(),
        uuid: () => crypto.randomUUID(),
      };
      const repository = new QuoteRetentionRepository(executor, clock);

      if (request.method === "GET") {
        try {
          const value = await repository.get(requestId);
          return json(value);
        } catch {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo leer la configuración de retención.",
            requestId,
            503,
          );
        }
      }

      if (request.method === "PUT") {
        if (!canManageRetention) {
          return errorResponse(
            "FORBIDDEN",
            "Solo el propietario puede cambiar la retención de cotizaciones.",
            requestId,
            403,
          );
        }
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }
        const validationMessage = validateQuoteRetentionSettingsRequest(body);
        if (!isUpdateQuoteRetentionSettingsRequest(body) || validationMessage) {
          return errorResponse(
            "VALIDATION_ERROR",
            validationMessage ?? "La configuración de retención no es válida.",
            requestId,
            400,
          );
        }
        try {
          const value = await repository.put(
            body.retention_months,
            body.grace_days,
            body.revision,
            identity.subject,
            requestId,
          );
          return json(value);
        } catch (error) {
          if (error instanceof QuoteRetentionValidationError) {
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          }
          if (error instanceof RevisionConflictError) {
            return errorResponse(
              "REVISION_CONFLICT",
              "La configuración de retención cambió antes de guardar.",
              requestId,
              409,
            );
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo guardar la configuración de retención.",
            requestId,
            503,
          );
        }
      }

      return errorResponse(
        "METHOD_NOT_ALLOWED",
        "Metodo no permitido para esta ruta.",
        requestId,
        405,
      );
    }

    if (
      url.pathname === COMPANY_PROFILE_ENDPOINT ||
      url.pathname === DOCUMENT_SETTINGS_ENDPOINT ||
      url.pathname === REMINDER_SETTINGS_ENDPOINT ||
      url.pathname === PAYMENT_METHOD_SETTINGS_ENDPOINT ||
      url.pathname === EXPORT_SETTINGS_ENDPOINT
    ) {
      const identity = await verifyConfiguredRequest();
      if (!identity) {
        return errorResponse("UNAUTHORIZED", "Acceso no autorizado.", requestId, 401);
      }

      const invalidQuery = unexpectedQueryResponse(request, url, requestId);
      if (invalidQuery) return invalidQuery;

      if (!executor) {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "La base de datos no esta configurada.",
          requestId,
          503,
        );
      }

      const isCompany = url.pathname === COMPANY_PROFILE_ENDPOINT;
      const isDocument = url.pathname === DOCUMENT_SETTINGS_ENDPOINT;
      const isReminder = url.pathname === REMINDER_SETTINGS_ENDPOINT;
      const isPaymentMethods = url.pathname === PAYMENT_METHOD_SETTINGS_ENDPOINT;
      const isExports = url.pathname === EXPORT_SETTINGS_ENDPOINT;
      const companyRepository = isCompany
        ? new CompanyProfileRepository(executor, deps.turso?.clock)
        : undefined;
      const documentRepository = isDocument
        ? new DocumentSettingsRepository(executor, deps.turso?.clock)
        : undefined;
      const reminderRepository = isReminder
        ? new ReminderSettingsRepository(executor, deps.turso?.clock)
        : undefined;
      const paymentMethodSettingsRepository = isPaymentMethods
        ? new PaymentMethodSettingsRepository(executor, deps.turso?.clock)
        : undefined;
      const exportSettingsRepository = isExports
        ? new ExportSettingsRepository(executor, deps.turso?.clock)
        : undefined;

      if (request.method === "GET") {
        try {
          const value = isCompany
            ? await companyRepository?.get()
            : isDocument
              ? await documentRepository?.get()
              : isReminder
                ? await reminderRepository?.get()
                : isPaymentMethods
                  ? await paymentMethodSettingsRepository?.get()
                  : await exportSettingsRepository?.get();
          if (!value)
            return errorResponse("NOT_FOUND", "La configuracion no existe.", requestId, 404);
          return json({ ...value, request_id: requestId });
        } catch (error) {
          if (error instanceof RecordNotFoundError) {
            return errorResponse("NOT_FOUND", "La configuracion no existe.", requestId, 404);
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo leer la configuracion.",
            requestId,
            503,
          );
        }
      }

      if (request.method === "PUT") {
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }

        if (isCompany) {
          const validationMessage = validateCompanyProfileRequest(body);
          if (!isUpdateCompanyProfileRequest(body) || validationMessage) {
            return errorResponse(
              "VALIDATION_ERROR",
              validationMessage ?? "El perfil de empresa no tiene datos validos.",
              requestId,
              400,
            );
          }
          try {
            const value = await companyRepository!.put(body, identity.subject, requestId);
            return json({ ...value, request_id: requestId });
          } catch (error) {
            if (error instanceof CompanyValidationError) {
              return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
            }
            if (error instanceof RevisionConflictError) {
              return errorResponse(
                "REVISION_CONFLICT",
                "La configuracion cambio antes de guardar.",
                requestId,
                409,
              );
            }
            if (error instanceof RecordNotFoundError) {
              return errorResponse("NOT_FOUND", "La configuracion no existe.", requestId, 404);
            }
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudo guardar la configuracion.",
              requestId,
              503,
            );
          }
        }

        if (isReminder) {
          const validationMessage = validateReminderSettingsRequest(body);
          if (!isUpdateReminderSettingsRequest(body) || validationMessage) {
            return errorResponse(
              "VALIDATION_ERROR",
              validationMessage ?? "La configuracion de recordatorios no es valida.",
              requestId,
              400,
            );
          }
          try {
            const value = await reminderRepository!.put(body, identity.subject, requestId);
            return json({ ...value, request_id: requestId });
          } catch (error) {
            if (error instanceof ReminderSettingsValidationError) {
              return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
            }
            if (error instanceof RevisionConflictError) {
              return errorResponse(
                "REVISION_CONFLICT",
                "La configuracion cambio antes de guardar.",
                requestId,
                409,
              );
            }
            if (error instanceof RecordNotFoundError) {
              return errorResponse("NOT_FOUND", "La configuracion no existe.", requestId, 404);
            }
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudo guardar la configuracion.",
              requestId,
              503,
            );
          }
        }

        if (isPaymentMethods) {
          const validationMessage = validatePaymentMethodSettingsRequest(body);
          if (!isUpdatePaymentMethodSettingsRequest(body) || validationMessage) {
            return errorResponse(
              "VALIDATION_ERROR",
              validationMessage ?? "La configuracion de metodos de pago no es valida.",
              requestId,
              400,
            );
          }
          try {
            const value = await paymentMethodSettingsRepository!.put(
              body,
              identity.subject,
              requestId,
            );
            return json({ ...value, request_id: requestId });
          } catch (error) {
            if (error instanceof PaymentMethodSettingsValidationError) {
              return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
            }
            if (error instanceof RevisionConflictError) {
              return errorResponse(
                "REVISION_CONFLICT",
                "La configuracion cambio antes de guardar.",
                requestId,
                409,
              );
            }
            if (error instanceof RecordNotFoundError) {
              return errorResponse("NOT_FOUND", "La configuracion no existe.", requestId, 404);
            }
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudo guardar la configuracion.",
              requestId,
              503,
            );
          }
        }

        if (isExports) {
          const validationMessage = validateExportSettingsRequest(body);
          if (!isUpdateExportSettingsRequest(body) || validationMessage) {
            return errorResponse(
              "VALIDATION_ERROR",
              validationMessage ?? "La configuración de exportes no es válida.",
              requestId,
              400,
            );
          }
          try {
            const value = await exportSettingsRepository!.put(body, identity.subject, requestId);
            return json({ ...value, request_id: requestId });
          } catch (error) {
            if (error instanceof ExportSettingsValidationError) {
              return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
            }
            if (error instanceof RevisionConflictError) {
              return errorResponse(
                "REVISION_CONFLICT",
                "La configuración cambió antes de guardar.",
                requestId,
                409,
              );
            }
            if (error instanceof RecordNotFoundError) {
              return errorResponse("NOT_FOUND", "La configuración no existe.", requestId, 404);
            }
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudo guardar la configuración.",
              requestId,
              503,
            );
          }
        }

        const validationMessage = validateDocumentSettingsRequest(body);
        if (!isUpdateDocumentSettingsRequest(body) || validationMessage) {
          return errorResponse(
            "VALIDATION_ERROR",
            validationMessage ?? "La configuracion de documentos no tiene datos validos.",
            requestId,
            400,
          );
        }
        try {
          const value = await documentRepository!.put(body, identity.subject, requestId);
          return json({ ...value, request_id: requestId });
        } catch (error) {
          if (error instanceof DocumentSettingsValidationError) {
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          }
          if (error instanceof RevisionConflictError) {
            return errorResponse(
              "REVISION_CONFLICT",
              "La configuracion cambio antes de guardar.",
              requestId,
              409,
            );
          }
          if (error instanceof RecordNotFoundError) {
            return errorResponse("NOT_FOUND", "La configuracion no existe.", requestId, 404);
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo guardar la configuracion.",
            requestId,
            503,
          );
        }
      }

      return errorResponse(
        "METHOD_NOT_ALLOWED",
        "Metodo no permitido para esta ruta.",
        requestId,
        405,
      );
    }

    if (url.pathname === CONTROL_SETTINGS_ENDPOINT) {
      const identity = await verifyConfiguredRequest();
      if (!identity) {
        return json(
          {
            error: {
              code: "UNAUTHORIZED",
              message: "Acceso no autorizado.",
              request_id: requestId,
            },
          },
          { status: 401 },
        );
      }

      const invalidQuery = unexpectedQueryResponse(request, url, requestId, ["key"]);
      if (invalidQuery) return invalidQuery;

      if (!executor) {
        return json(
          {
            error: {
              code: "SERVICE_UNAVAILABLE",
              message: "La base de datos no esta configurada.",
              request_id: requestId,
            },
          },
          { status: 503 },
        );
      }

      const repository = new SettingsRepository(executor, deps.turso?.clock);

      if (request.method === "GET") {
        const key = url.searchParams.get("key");
        if (!key) {
          return json(
            {
              error: {
                code: "NOT_FOUND",
                message: "Falta la clave solicitada.",
                request_id: requestId,
              },
            },
            { status: 404 },
          );
        }

        try {
          const setting = await repository.get(key);
          if (!setting) {
            return json(
              {
                error: {
                  code: "NOT_FOUND",
                  message: "La clave solicitada no existe.",
                  request_id: requestId,
                },
              },
              { status: 404 },
            );
          }

          return json({ ...setting, request_id: requestId });
        } catch {
          return json(
            {
              error: {
                code: "SERVICE_UNAVAILABLE",
                message: "No se pudo leer la configuracion.",
                request_id: requestId,
              },
            },
            { status: 503 },
          );
        }
      }

      if (request.method === "PUT") {
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return json(
            {
              error: {
                code: "VALIDATION_ERROR",
                message: "El cuerpo no es JSON valido.",
                request_id: requestId,
              },
            },
            { status: 400 },
          );
        }

        if (!isControlSettingsWriteRequest(body)) {
          return json(
            {
              error: {
                code: "VALIDATION_ERROR",
                message: "La solicitud requiere clave y valor.",
                request_id: requestId,
              },
            },
            { status: 400 },
          );
        }

        try {
          const setting = await repository.put(body.key, body.value, identity.subject, requestId);
          return json({ ...setting, request_id: requestId });
        } catch (error) {
          if (error instanceof RevisionConflictError) {
            return json(
              {
                error: {
                  code: "REVISION_CONFLICT",
                  message: "La configuracion cambio antes de guardar.",
                  request_id: requestId,
                },
              },
              { status: 409 },
            );
          }

          if (error instanceof TursoUnavailableError) {
            return json(
              {
                error: {
                  code: "SERVICE_UNAVAILABLE",
                  message: "No se pudo guardar la configuracion.",
                  request_id: requestId,
                },
              },
              { status: 503 },
            );
          }

          return json(
            {
              error: {
                code: "SERVICE_UNAVAILABLE",
                message: "No se pudo guardar la configuracion.",
                request_id: requestId,
              },
            },
            { status: 503 },
          );
        }
      }

      return json(
        {
          error: {
            code: "METHOD_NOT_ALLOWED",
            message: "Metodo no permitido para esta ruta.",
            request_id: requestId,
          },
        },
        { status: 405 },
      );
    }

    if (
      url.pathname === DOCUMENT_FILES_ENDPOINT ||
      url.pathname.startsWith(`${DOCUMENT_FILES_ENDPOINT}/`)
    ) {
      const identity = await verifyConfiguredRequest();
      if (!identity) {
        return errorResponse("UNAUTHORIZED", "Acceso no autorizado.", requestId, 401);
      }

      const invalidQuery = unexpectedQueryResponse(request, url, requestId);
      if (invalidQuery) return invalidQuery;

      const documentSegments = url.pathname
        .slice(DOCUMENT_FILES_ENDPOINT.length + 1)
        .split("/")
        .map((segment) => decodePathSegment(segment));
      if (documentSegments.length < 3 || documentSegments.length > 5) {
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      }
      const documentType = documentSegments[0];
      const documentId = documentSegments[1];
      if (
        (documentType !== "quote" && documentType !== "receipt") ||
        !documentId ||
        documentSegments[2] !== "files"
      ) {
        return errorResponse(
          "VALIDATION_ERROR",
          "La referencia del documento no es válida.",
          requestId,
          400,
        );
      }
      const fileId = documentSegments[3];
      const fileAction = documentSegments[4];
      if (fileAction !== undefined && fileAction !== "content") {
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      }

      if (documentSegments.length === 3 && request.method === "POST") {
        return errorResponse(
          "DOCUMENT_PERSISTENCE_DISABLED",
          "Los PDFs se generan al descargarlos; su almacenamiento ya no está disponible.",
          requestId,
          410,
        );
      }

      if (!executor) {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "La base de datos no esta configurada.",
          requestId,
          503,
        );
      }

      const repository = new DocumentFileRepository(executor, deps.turso?.clock);

      if (documentSegments.length === 3) {
        if (request.method !== "GET") {
          return errorResponse(
            "METHOD_NOT_ALLOWED",
            "Metodo no permitido para esta ruta.",
            requestId,
            405,
          );
        }
        try {
          return json({
            files: await repository.list(documentType, documentId),
            request_id: requestId,
          });
        } catch (error) {
          if (error instanceof DocumentFileValidationError) {
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudieron cargar los PDFs del documento.",
            requestId,
            503,
          );
        }
      }

      if (!fileId) {
        return errorResponse("VALIDATION_ERROR", "El archivo no es válido.", requestId, 400);
      }
      if (documentSegments.length === 5 && fileAction === "content") {
        if (request.method !== "GET") {
          return errorResponse(
            "METHOD_NOT_ALLOWED",
            "Metodo no permitido para esta ruta.",
            requestId,
            405,
          );
        }
        try {
          const record = await repository.getActiveWithStorage(documentType, documentId, fileId);
          if (!record) {
            return errorResponse("NOT_FOUND", "El PDF solicitado no existe.", requestId, 404);
          }
          const { file } = record;
          const mediaReader = deps.mediaReader ?? env.MEDIA_BUCKET;
          if (!mediaReader) {
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "La lectura de archivos no esta configurada.",
              requestId,
              503,
            );
          }
          const object = await mediaReader.get(record.r2_key);
          if (!object) {
            return errorResponse(
              "NOT_FOUND",
              "El archivo del PDF no esta disponible.",
              requestId,
              404,
            );
          }
          const headers = new Headers(API_SECURITY_HEADERS);
          headers.set("content-type", file.mime_type);
          headers.set("content-length", String(file.size_bytes));
          headers.set("cache-control", "private, max-age=300");
          headers.set("cdn-cache-control", "no-store");
          headers.set("etag", `"${file.checksum_sha256}"`);
          headers.set(
            "content-disposition",
            `inline; filename*=UTF-8''${encodeURIComponent(file.original_filename)}`,
          );
          return new Response(object.body, { headers });
        } catch (error) {
          if (error instanceof DocumentFileValidationError) {
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          }
          return errorResponse("SERVICE_UNAVAILABLE", "No se pudo leer el PDF.", requestId, 503);
        }
      }

      if (documentSegments.length === 4 && request.method === "DELETE") {
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key)) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        }
        const clock =
          deps.turso?.clock ??
          ({
            nowIso: () => new Date().toISOString(),
            uuid: () => crypto.randomUUID(),
          } satisfies TursoClock);
        try {
          const result = await withIdempotency(
            executor,
            clock,
            `documents:${documentType}:${documentId}:files:${fileId}:delete`,
            key,
            identity.subject,
            { document_type: documentType, document_id: documentId, file_id: fileId },
            async (transaction) => {
              const target = await new DocumentFileRepository(
                transaction,
                clock,
              ).softDeleteInTransaction(
                transaction,
                documentType,
                documentId,
                fileId,
                identity.subject,
                requestId,
              );
              return {
                files: [
                  ...(await new DocumentFileRepository(transaction, clock).list(
                    documentType,
                    documentId,
                  )),
                ],
                target,
              };
            },
          );
          const mediaStore = deps.mediaStore ?? env.MEDIA_BUCKET;
          const cleanup = await cleanupDocumentFileAfterCommit(
            mediaStore,
            executor,
            result.value.target,
            clock,
          );
          if (cleanup === "failed") {
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "El PDF se retiró, pero no se pudo eliminar el archivo anterior. Reintenta la limpieza.",
              requestId,
              503,
            );
          }
          return json({ files: result.value.files, request_id: requestId });
        } catch (error) {
          if (error instanceof IdempotencyConflictError) {
            return errorResponse(
              "IDEMPOTENCY_CONFLICT",
              "La clave de idempotencia no coincide.",
              requestId,
              409,
            );
          }
          if (error instanceof RecordNotFoundError) {
            return errorResponse("NOT_FOUND", "El PDF solicitado no existe.", requestId, 404);
          }
          if (error instanceof DocumentFileValidationError) {
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo eliminar el PDF.",
            requestId,
            503,
          );
        }
      }

      return errorResponse(
        "METHOD_NOT_ALLOWED",
        "Metodo no permitido para esta ruta.",
        requestId,
        405,
      );
    }

    if (url.pathname === PRODUCTS_ENDPOINT || url.pathname.startsWith(`${PRODUCTS_ENDPOINT}/`)) {
      const identity = await verifyConfiguredRequest();
      if (!identity) {
        return errorResponse("UNAUTHORIZED", "Acceso no autorizado.", requestId, 401);
      }

      const isKeywordSuggestionsPath = url.pathname === PRODUCT_KEYWORDS_ENDPOINT;

      if (request.method === "GET") {
        if (url.pathname === PRODUCTS_ENDPOINT) {
          if (!parseProductListQuery(url.searchParams)) {
            return errorResponse(
              "VALIDATION_ERROR",
              "Los parametros de productos no son validos.",
              requestId,
              400,
            );
          }
        } else if (isKeywordSuggestionsPath) {
          if (!parseProductKeywordSuggestionsQuery(url.searchParams)) {
            return errorResponse(
              "VALIDATION_ERROR",
              "Los parametros de palabras clave no son validos.",
              requestId,
              400,
            );
          }
        } else {
          const invalidQuery = unexpectedQueryResponse(request, url, requestId);
          if (invalidQuery) return invalidQuery;
        }
      }

      if (!executor) {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "La base de datos no esta configurada.",
          requestId,
          503,
        );
      }

      const repository = new ProductRepository(executor, deps.turso?.clock);

      if (isKeywordSuggestionsPath) {
        if (request.method !== "GET") {
          return errorResponse(
            "METHOD_NOT_ALLOWED",
            "Metodo no permitido para sugerencias de palabras clave.",
            requestId,
            405,
          );
        }
        const query = parseProductKeywordSuggestionsQuery(url.searchParams);
        if (!query) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Los parametros de palabras clave no son validos.",
            requestId,
            400,
          );
        }
        try {
          const keywords = await repository.listKeywordSuggestions(query.q, query.limit);
          return json({ keywords, request_id: requestId });
        } catch {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudieron cargar las sugerencias de palabras clave.",
            requestId,
            503,
          );
        }
      }

      const mediaSegments = url.pathname
        .slice(PRODUCTS_ENDPOINT.length + 1)
        .split("/")
        .map((segment) => decodePathSegment(segment));

      if (mediaSegments.length >= 2 && mediaSegments[1] === "media") {
        const productId = mediaSegments[0];
        if (!productId) {
          return errorResponse(
            "VALIDATION_ERROR",
            "El identificador del producto no es valido.",
            requestId,
            400,
          );
        }

        const mediaRepository = new ProductMediaRepository(executor, deps.turso?.clock);
        let productExists: boolean;
        try {
          productExists = Boolean(await repository.get(productId));
        } catch {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo comprobar el producto.",
            requestId,
            503,
          );
        }
        if (!productExists) {
          return errorResponse("NOT_FOUND", "El producto solicitado no existe.", requestId, 404);
        }

        if (mediaSegments.length === 2 && request.method === "POST") {
          const key = request.headers.get("Idempotency-Key");
          if (!isUuid(key)) {
            return errorResponse(
              "VALIDATION_ERROR",
              "Falta una clave de idempotencia UUID.",
              requestId,
              400,
            );
          }
          if (
            !(request.headers.get("content-type")?.toLowerCase() ?? "").startsWith(
              "multipart/form-data;",
            )
          ) {
            return errorResponse(
              "METHOD_NOT_ALLOWED",
              "La carga de archivos requiere un formulario multipart.",
              requestId,
              405,
            );
          }

          let input: MediaUploadInput;
          let metadata: Awaited<ReturnType<typeof prepareMediaUpload>>;
          try {
            input = await parseProductMediaUpload(request, productId);
            metadata = await prepareMediaUpload(input);
          } catch (error) {
            if (error instanceof MediaUploadValidationError) {
              return errorResponse("VALIDATION_ERROR", error.message, requestId, error.status);
            }
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudo leer la carga de imagen.",
              requestId,
              503,
            );
          }
          const mediaStore = deps.mediaStore ?? env.MEDIA_BUCKET;
          if (!mediaStore) {
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "La carga de archivos no esta configurada.",
              requestId,
              503,
            );
          }

          const clock =
            deps.turso?.clock ??
            ({
              nowIso: () => new Date().toISOString(),
              uuid: () => crypto.randomUUID(),
            } satisfies TursoClock);
          const payload = {
            product_id: productId,
            mime_type: metadata.mime_type,
            size_bytes: metadata.size_bytes,
            width: metadata.width,
            height: metadata.height,
            checksum_sha256: metadata.checksum_sha256,
            original_filename: metadata.original_filename,
            alt_text: metadata.alt_text,
          };
          try {
            const result = await withIdempotency(
              executor,
              clock,
              `products:${productId}:media:create`,
              key,
              identity.subject,
              payload,
              async (transaction) => {
                await uploadAndPersistMedia(
                  {
                    store: mediaStore,
                    clock,
                    persist: async (upload) =>
                      new ProductMediaRepository(transaction, clock).attachInTransaction(
                        transaction,
                        {
                          product_id: productId,
                          r2_key: upload.r2_key,
                          bucket_scope: env.MEDIA_BUCKET_SCOPE?.trim() || "private",
                          mime_type: upload.metadata.mime_type,
                          size_bytes: upload.metadata.size_bytes,
                          width: upload.metadata.width,
                          height: upload.metadata.height,
                          checksum_sha256: upload.metadata.checksum_sha256,
                          original_filename: upload.metadata.original_filename,
                          alt_text: upload.metadata.alt_text,
                        },
                        identity.subject,
                        requestId,
                        upload.media_id,
                      ),
                  },
                  input,
                );
                return [...(await new ProductMediaRepository(transaction, clock).list(productId))];
              },
            );
            return json({ media: result.value, request_id: requestId });
          } catch (error) {
            if (error instanceof IdempotencyConflictError) {
              return errorResponse(
                "IDEMPOTENCY_CONFLICT",
                "La clave de idempotencia ya fue usada para otra operacion.",
                requestId,
                409,
              );
            }
            if (error instanceof MediaUploadValidationError) {
              return errorResponse("VALIDATION_ERROR", error.message, requestId, error.status);
            }
            if (error instanceof RecordNotFoundError) {
              return errorResponse("NOT_FOUND", "La imagen solicitada no existe.", requestId, 404);
            }
            if (error instanceof ProductMediaValidationError) {
              return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
            }
            if (error instanceof MediaUploadCompensationError) {
              return errorResponse(
                "SERVICE_UNAVAILABLE",
                "No se pudo completar la carga de imagen y se requiere revisar su compensacion.",
                requestId,
                503,
              );
            }
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudo guardar la imagen del producto.",
              requestId,
              503,
            );
          }
        }

        if (mediaSegments.length === 2 && request.method === "GET") {
          try {
            const media = await mediaRepository.list(productId);
            return json({ media, request_id: requestId });
          } catch {
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudieron cargar las imagenes del producto.",
              requestId,
              503,
            );
          }
        }

        if (
          mediaSegments.length === 4 &&
          mediaSegments[3] === "content" &&
          request.method === "GET"
        ) {
          const mediaId = mediaSegments[2];
          if (!mediaId) {
            return errorResponse("VALIDATION_ERROR", "La imagen no es valida.", requestId, 400);
          }
          let mediaItem;
          try {
            mediaItem = await mediaRepository.getActive(productId, mediaId);
          } catch {
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudo comprobar la imagen del producto.",
              requestId,
              503,
            );
          }
          if (!mediaItem) {
            return errorResponse("NOT_FOUND", "La imagen solicitada no existe.", requestId, 404);
          }
          const mediaReader = deps.mediaReader ?? env.MEDIA_BUCKET;
          if (!mediaReader) {
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "La lectura de archivos no esta configurada.",
              requestId,
              503,
            );
          }
          try {
            const object = await mediaReader.get(mediaItem.media.r2_key);
            if (!object) {
              return errorResponse(
                "NOT_FOUND",
                "El archivo de la imagen no esta disponible.",
                requestId,
                404,
              );
            }
            const headers = new Headers(API_SECURITY_HEADERS);
            headers.set("content-type", mediaItem.media.mime_type);
            headers.set("content-length", String(mediaItem.media.size_bytes));
            headers.set("cache-control", "private, max-age=300");
            headers.set("cdn-cache-control", "no-store");
            if (object.etag) headers.set("etag", `"${object.etag.replaceAll('"', "")}"`);
            return new Response(object.body, { headers });
          } catch {
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudo leer el archivo de la imagen.",
              requestId,
              503,
            );
          }
        }

        const clock =
          deps.turso?.clock ??
          ({
            nowIso: () => new Date().toISOString(),
            uuid: () => crypto.randomUUID(),
          } satisfies TursoClock);
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key)) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        }

        const finishMutation = async (
          scope: string,
          payload: unknown,
          mutation: (transaction: TursoExecutor) => Promise<void>,
        ) =>
          withIdempotency(
            executor,
            clock,
            scope,
            key,
            identity.subject,
            payload,
            async (transaction) => {
              await mutation(transaction);
              return [...(await new ProductMediaRepository(transaction, clock).list(productId))];
            },
          );

        const respondMediaMutation = async (
          scope: string,
          payload: unknown,
          mutation: (transaction: TursoExecutor) => Promise<void>,
        ): Promise<Response> => {
          try {
            const result = await finishMutation(scope, payload, mutation);
            return json({ media: result.value, request_id: requestId });
          } catch (error) {
            if (error instanceof IdempotencyConflictError) {
              return errorResponse(
                "IDEMPOTENCY_CONFLICT",
                "La clave de idempotencia ya fue usada para otra operacion.",
                requestId,
                409,
              );
            }
            if (error instanceof RecordNotFoundError) {
              return errorResponse("NOT_FOUND", "La imagen solicitada no existe.", requestId, 404);
            }
            if (
              error instanceof ProductMediaValidationError ||
              error instanceof ProductMediaAltTextError ||
              error instanceof ProductMediaSetError
            ) {
              return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
            }
            if (error instanceof ProductMediaOrderConflictError) {
              return errorResponse(
                "REVISION_CONFLICT",
                "Las imagenes cambiaron antes de guardar; vuelve a cargar el producto.",
                requestId,
                409,
              );
            }
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudo actualizar las imagenes del producto.",
              requestId,
              503,
            );
          }
        };

        if (mediaSegments.length === 3 && mediaSegments[2] === "order") {
          if (request.method !== "PUT") {
            return errorResponse(
              "METHOD_NOT_ALLOWED",
              "Metodo no permitido para ordenar imagenes.",
              requestId,
              405,
            );
          }
          let body: unknown;
          try {
            body = await request.json();
          } catch {
            return errorResponse(
              "VALIDATION_ERROR",
              "El cuerpo no es JSON valido.",
              requestId,
              400,
            );
          }
          if (!isReorderProductMediaRequest(body)) {
            return errorResponse(
              "VALIDATION_ERROR",
              "El orden de imagenes no es valido.",
              requestId,
              400,
            );
          }
          return respondMediaMutation(
            `products:${productId}:media:order`,
            { product_id: productId, ...body },
            async (transaction) => {
              await new ProductMediaRepository(transaction, clock).reorder(
                productId,
                body.media_ids,
                identity.subject,
                requestId,
              );
            },
          );
        }

        if (mediaSegments.length === 4 && mediaSegments[3] === "cover") {
          const mediaId = mediaSegments[2];
          if (!mediaId) {
            return errorResponse("VALIDATION_ERROR", "La imagen no es valida.", requestId, 400);
          }
          if (request.method !== "PUT") {
            return errorResponse(
              "METHOD_NOT_ALLOWED",
              "Metodo no permitido para cambiar la portada.",
              requestId,
              405,
            );
          }
          return respondMediaMutation(
            `products:${productId}:media:${mediaId}:cover`,
            { product_id: productId, media_id: mediaId },
            async (transaction) => {
              await new ProductMediaRepository(transaction, clock).setCover(
                productId,
                mediaId,
                identity.subject,
                requestId,
              );
            },
          );
        }

        if (mediaSegments.length === 3) {
          const mediaId = mediaSegments[2];
          if (!mediaId) {
            return errorResponse("VALIDATION_ERROR", "La imagen no es valida.", requestId, 400);
          }
          if (request.method === "PATCH") {
            let body: unknown;
            try {
              body = await request.json();
            } catch {
              return errorResponse(
                "VALIDATION_ERROR",
                "El cuerpo no es JSON valido.",
                requestId,
                400,
              );
            }
            if (!isUpdateProductMediaRequest(body)) {
              return errorResponse(
                "VALIDATION_ERROR",
                "El texto alternativo no es valido.",
                requestId,
                400,
              );
            }
            return respondMediaMutation(
              `products:${productId}:media:${mediaId}:alt`,
              { product_id: productId, media_id: mediaId, ...body },
              async (transaction) => {
                await new ProductMediaRepository(transaction, clock).updateAltText(
                  productId,
                  mediaId,
                  body,
                  identity.subject,
                  requestId,
                );
              },
            );
          }
          if (request.method === "DELETE") {
            const mediaStore = deps.mediaStore ?? env.MEDIA_BUCKET;
            try {
              const result = await withIdempotency<{
                readonly media: readonly unknown[];
                readonly deletion: MediaDeletionTarget | null;
              }>(
                executor,
                clock,
                `products:${productId}:media:${mediaId}:delete`,
                key,
                identity.subject,
                { product_id: productId, media_id: mediaId },
                async (transaction) => {
                  const repository = new ProductMediaRepository(transaction, clock);
                  const deletion = await repository.softDelete(
                    productId,
                    mediaId,
                    identity.subject,
                    requestId,
                  );
                  return { media: [...(await repository.list(productId))], deletion };
                },
              );
              const normalized = normalizeProductMediaDeleteResult(result.value);
              const cleanup = normalized.deletion
                ? await cleanupMediaAfterCommit(mediaStore, executor, normalized.deletion, clock)
                : "completed";
              if (cleanup === "failed") {
                return errorResponse(
                  "SERVICE_UNAVAILABLE",
                  "La imagen se retiró del producto, pero no se pudo eliminar el archivo anterior. Reintenta la limpieza.",
                  requestId,
                  503,
                );
              }
              return json({ media: normalized.media, request_id: requestId });
            } catch (error) {
              if (error instanceof IdempotencyConflictError) {
                return errorResponse(
                  "IDEMPOTENCY_CONFLICT",
                  "La clave de idempotencia ya fue usada para otra operacion.",
                  requestId,
                  409,
                );
              }
              if (error instanceof RecordNotFoundError) {
                return errorResponse(
                  "NOT_FOUND",
                  "La imagen solicitada no existe.",
                  requestId,
                  404,
                );
              }
              if (
                error instanceof ProductMediaValidationError ||
                error instanceof ProductMediaAltTextError ||
                error instanceof ProductMediaSetError
              ) {
                return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
              }
              return errorResponse(
                "SERVICE_UNAVAILABLE",
                "No se pudo actualizar las imagenes del producto.",
                requestId,
                503,
              );
            }
          }
        }

        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "La carga de archivos se habilitara al conectar R2; por ahora solo se gestionan metadatos existentes.",
          requestId,
          405,
        );
      }

      if (url.pathname === PRODUCTS_ENDPOINT && request.method === "GET") {
        const query = parseProductListQuery(url.searchParams);
        if (!query) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Los parametros de consulta no son validos.",
            requestId,
            400,
          );
        }
        try {
          const page = await repository.list(query);
          return json({ ...page, request_id: requestId });
        } catch {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudieron listar los productos.",
            requestId,
            503,
          );
        }
      }

      if (url.pathname === PRODUCTS_ENDPOINT && request.method === "POST") {
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key)) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        }
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }
        if (!isCreateProductRequest(body)) {
          return errorResponse("VALIDATION_ERROR", "El producto no es valido.", requestId, 400);
        }
        try {
          const result = await withIdempotency(
            executor,
            deps.turso?.clock ?? {
              nowIso: () => new Date().toISOString(),
              uuid: () => crypto.randomUUID(),
            },
            "products:create",
            key,
            identity.subject,
            body,
            (transaction) =>
              new ProductRepository(transaction, deps.turso?.clock).create(
                body,
                identity.subject,
                requestId,
              ),
          );
          return json(
            { product: result.value, request_id: requestId },
            { status: 201, headers: { ETag: `"${result.value.revision}"` } },
          );
        } catch (error) {
          if (error instanceof IdempotencyConflictError) {
            return errorResponse(
              "IDEMPOTENCY_CONFLICT",
              "La clave de idempotencia no coincide.",
              requestId,
              409,
            );
          }
          if (
            error instanceof ProductSlugConflictError ||
            error instanceof ProductValidationError ||
            error instanceof DuplicateVariantSortOrderError ||
            error instanceof DuplicateDiscountSortOrderError
          ) {
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo guardar el producto.",
            requestId,
            503,
          );
        }
      }

      if (url.pathname === PRODUCTS_ENDPOINT) {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }

      const segments = url.pathname.slice(PRODUCTS_ENDPOINT.length + 1).split("/");
      if (segments.length !== 1) {
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      }
      const id = decodePathSegment(segments[0] ?? "");
      if (!id) {
        return errorResponse("VALIDATION_ERROR", "El identificador no es valido.", requestId, 400);
      }

      if (request.method === "GET") {
        try {
          const product = await repository.get(id);
          if (!product) {
            return errorResponse("NOT_FOUND", "El producto solicitado no existe.", requestId, 404);
          }
          return json(
            { product, request_id: requestId },
            { headers: { ETag: `"${product.revision}"` } },
          );
        } catch {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo leer el producto.",
            requestId,
            503,
          );
        }
      }

      if (request.method !== "PATCH") {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }
      const expectedRevision = parseIfMatch(request.headers.get("If-Match"));
      if (expectedRevision === undefined) {
        return errorResponse("PRECONDITION_REQUIRED", "Falta If-Match.", requestId, 428);
      }
      const key = request.headers.get("Idempotency-Key");
      if (!isUuid(key)) {
        return errorResponse(
          "VALIDATION_ERROR",
          "Falta una clave de idempotencia UUID.",
          requestId,
          400,
        );
      }
      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
      }
      if (!isPatchProductRequest(body)) {
        return errorResponse("VALIDATION_ERROR", "El producto no es valido.", requestId, 400);
      }
      try {
        const result = await withIdempotency(
          executor,
          deps.turso?.clock ?? {
            nowIso: () => new Date().toISOString(),
            uuid: () => crypto.randomUUID(),
          },
          `products:${id}:patch`,
          key,
          identity.subject,
          { id, revision: expectedRevision, body },
          (transaction) =>
            new ProductRepository(transaction, deps.turso?.clock).update(
              id,
              body,
              expectedRevision,
              identity.subject,
              requestId,
            ),
        );
        return json(
          { product: result.value, request_id: requestId },
          { headers: { ETag: `"${result.value.revision}"` } },
        );
      } catch (error) {
        if (error instanceof IdempotencyConflictError) {
          return errorResponse(
            "IDEMPOTENCY_CONFLICT",
            "La clave de idempotencia no coincide.",
            requestId,
            409,
          );
        }
        if (error instanceof RevisionConflictError) {
          return errorResponse(
            "REVISION_CONFLICT",
            "El producto cambio antes de guardar.",
            requestId,
            409,
          );
        }
        if (error instanceof RecordNotFoundError) {
          return errorResponse("NOT_FOUND", "El producto solicitado no existe.", requestId, 404);
        }
        if (
          error instanceof ProductSlugConflictError ||
          error instanceof ProductValidationError ||
          error instanceof DuplicateVariantSortOrderError ||
          error instanceof DuplicateDiscountSortOrderError
        ) {
          return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
        }
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "No se pudo actualizar el producto.",
          requestId,
          503,
        );
      }
    }

    if (
      url.pathname === MARKETING_EMAIL_CONSENTS_ENDPOINT ||
      url.pathname.startsWith(`${MARKETING_EMAIL_CONSENTS_ENDPOINT}/`)
    ) {
      const identity = await verifyConfiguredRequest();
      if (!identity) {
        return errorResponse("UNAUTHORIZED", "Acceso no autorizado.", requestId, 401);
      }
      if (request.method === "GET") {
        if (url.pathname === MARKETING_EMAIL_CONSENTS_ENDPOINT) {
          if (!parseMarketingEmailConsentQuery(url.searchParams)) {
            return errorResponse(
              "VALIDATION_ERROR",
              "La lista de clientes no es valida.",
              requestId,
              400,
            );
          }
        } else {
          const invalidQuery = unexpectedQueryResponse(request, url, requestId);
          if (invalidQuery) return invalidQuery;
        }
      }
      if (!executor) {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "La base de datos no esta configurada.",
          requestId,
          503,
        );
      }

      const repository = new EmailConsentRepository(executor, deps.turso?.clock);
      if (url.pathname === MARKETING_EMAIL_CONSENTS_ENDPOINT) {
        if (request.method !== "GET") {
          return errorResponse(
            "METHOD_NOT_ALLOWED",
            "Metodo no permitido para esta ruta.",
            requestId,
            405,
          );
        }
        const query = parseMarketingEmailConsentQuery(url.searchParams);
        if (!query) {
          return errorResponse(
            "VALIDATION_ERROR",
            "La lista de clientes no es valida.",
            requestId,
            400,
          );
        }
        try {
          const consents = await repository.list(query.customer_ids);
          return json({
            consents: consents.map(publicEmailConsent),
            request_id: requestId,
          });
        } catch (error) {
          if (error instanceof EmailPolicyValidationError) {
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo leer el consentimiento de correo.",
            requestId,
            503,
          );
        }
      }

      const segments = url.pathname.slice(MARKETING_EMAIL_CONSENTS_ENDPOINT.length + 1).split("/");
      if (segments.length !== 1) {
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      }
      const customerId = decodePathSegment(segments[0] ?? "");
      if (!customerId) {
        return errorResponse("VALIDATION_ERROR", "El identificador no es valido.", requestId, 400);
      }
      if (request.method !== "PUT") {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }
      const key = request.headers.get("Idempotency-Key");
      if (!isUuid(key)) {
        return errorResponse(
          "VALIDATION_ERROR",
          "Falta una clave de idempotencia UUID.",
          requestId,
          400,
        );
      }
      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
      }
      if (!isUpdateMarketingEmailConsentRequest(body)) {
        return errorResponse("VALIDATION_ERROR", "El consentimiento no es valido.", requestId, 400);
      }
      const clock = deps.turso?.clock ?? {
        nowIso: () => new Date().toISOString(),
        uuid: () => crypto.randomUUID(),
      };
      try {
        const result = await withIdempotency(
          executor,
          clock,
          `marketing:email-consents:${customerId}:put`,
          key,
          identity.subject,
          { customer_id: customerId, body },
          (transaction) =>
            new EmailConsentRepository(transaction, clock).set(
              customerId,
              body.status,
              body.source ?? null,
              identity.subject,
              requestId,
            ),
        );
        return json({ consent: publicEmailConsent(result.value), request_id: requestId });
      } catch (error) {
        if (error instanceof IdempotencyConflictError) {
          return errorResponse(
            "IDEMPOTENCY_CONFLICT",
            "La clave de idempotencia no coincide.",
            requestId,
            409,
          );
        }
        if (error instanceof RecordNotFoundError) {
          return errorResponse("NOT_FOUND", "El cliente solicitado no existe.", requestId, 404);
        }
        if (error instanceof EmailPolicyValidationError) {
          return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
        }
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "No se pudo guardar el consentimiento de correo.",
          requestId,
          503,
        );
      }
    }

    if (
      url.pathname === MARKETING_TEMPLATES_ENDPOINT ||
      url.pathname.startsWith(`${MARKETING_TEMPLATES_ENDPOINT}/`)
    ) {
      const identity = await verifyConfiguredRequest();
      if (!identity) {
        return errorResponse("UNAUTHORIZED", "Acceso no autorizado.", requestId, 401);
      }
      const invalidQuery = unexpectedQueryResponse(request, url, requestId);
      if (invalidQuery) return invalidQuery;
      if (!executor) {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "La base de datos no esta configurada.",
          requestId,
          503,
        );
      }

      const repository = new MarketingTemplateRepository(executor, deps.turso?.clock);
      if (url.pathname === MARKETING_TEMPLATES_ENDPOINT) {
        if (request.method === "GET") {
          try {
            return json({ templates: await repository.list(), request_id: requestId });
          } catch {
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudieron listar las plantillas.",
              requestId,
              503,
            );
          }
        }

        if (request.method === "POST") {
          const key = request.headers.get("Idempotency-Key");
          if (!isUuid(key)) {
            return errorResponse(
              "VALIDATION_ERROR",
              "Falta una clave de idempotencia UUID.",
              requestId,
              400,
            );
          }
          let body: unknown;
          try {
            body = await request.json();
          } catch {
            return errorResponse(
              "VALIDATION_ERROR",
              "El cuerpo no es JSON valido.",
              requestId,
              400,
            );
          }
          if (!isCreateMarketingTemplateRequest(body)) {
            return errorResponse("VALIDATION_ERROR", "La plantilla no es valida.", requestId, 400);
          }
          try {
            const result = await withIdempotency(
              executor,
              deps.turso?.clock ?? {
                nowIso: () => new Date().toISOString(),
                uuid: () => crypto.randomUUID(),
              },
              "marketing:templates:create",
              key,
              identity.subject,
              body,
              (transaction) =>
                new MarketingTemplateRepository(transaction, deps.turso?.clock).create(
                  body,
                  identity.subject,
                  requestId,
                ),
            );
            return json(
              { template: result.value, request_id: requestId },
              { status: 201, headers: { ETag: `"${result.value.revision}"` } },
            );
          } catch (error) {
            if (error instanceof IdempotencyConflictError) {
              return errorResponse(
                "IDEMPOTENCY_CONFLICT",
                "La clave de idempotencia no coincide.",
                requestId,
                409,
              );
            }
            if (error instanceof MarketingTemplateValidationError) {
              return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
            }
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudo guardar la plantilla.",
              requestId,
              503,
            );
          }
        }

        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }

      const segments = url.pathname.slice(MARKETING_TEMPLATES_ENDPOINT.length + 1).split("/");
      if (segments.length !== 1) {
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      }
      const id = decodePathSegment(segments[0] ?? "");
      if (!id) {
        return errorResponse("VALIDATION_ERROR", "El identificador no es valido.", requestId, 400);
      }

      if (request.method === "GET") {
        try {
          const template = await repository.get(id);
          return json(
            { template, request_id: requestId },
            { headers: { ETag: `"${template.revision}"` } },
          );
        } catch (error) {
          if (error instanceof RecordNotFoundError) {
            return errorResponse("NOT_FOUND", "La plantilla solicitada no existe.", requestId, 404);
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo leer la plantilla.",
            requestId,
            503,
          );
        }
      }

      if (request.method === "PATCH") {
        const expectedRevision = parseIfMatch(request.headers.get("If-Match"));
        if (expectedRevision === undefined) {
          return errorResponse("PRECONDITION_REQUIRED", "Falta If-Match.", requestId, 428);
        }
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key)) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        }
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }
        if (!isPatchMarketingTemplateRequest(body)) {
          return errorResponse("VALIDATION_ERROR", "La plantilla no es valida.", requestId, 400);
        }
        try {
          const result = await withIdempotency(
            executor,
            deps.turso?.clock ?? {
              nowIso: () => new Date().toISOString(),
              uuid: () => crypto.randomUUID(),
            },
            `marketing:templates:${id}:patch`,
            key,
            identity.subject,
            { id, revision: expectedRevision, body },
            (transaction) =>
              new MarketingTemplateRepository(transaction, deps.turso?.clock).update(
                id,
                body,
                expectedRevision,
                identity.subject,
                requestId,
              ),
          );
          return json(
            { template: result.value, request_id: requestId },
            { headers: { ETag: `"${result.value.revision}"` } },
          );
        } catch (error) {
          if (error instanceof IdempotencyConflictError) {
            return errorResponse(
              "IDEMPOTENCY_CONFLICT",
              "La clave de idempotencia no coincide.",
              requestId,
              409,
            );
          }
          if (error instanceof RevisionConflictError) {
            return errorResponse(
              "REVISION_CONFLICT",
              "La plantilla cambio antes de guardar.",
              requestId,
              409,
            );
          }
          if (error instanceof RecordNotFoundError) {
            return errorResponse("NOT_FOUND", "La plantilla solicitada no existe.", requestId, 404);
          }
          if (error instanceof MarketingTemplateValidationError) {
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo actualizar la plantilla.",
            requestId,
            503,
          );
        }
      }

      if (request.method === "DELETE") {
        const expectedRevision = parseIfMatch(request.headers.get("If-Match"));
        if (expectedRevision === undefined) {
          return errorResponse("PRECONDITION_REQUIRED", "Falta If-Match.", requestId, 428);
        }
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key)) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        }
        try {
          const result = await withIdempotency(
            executor,
            deps.turso?.clock ?? {
              nowIso: () => new Date().toISOString(),
              uuid: () => crypto.randomUUID(),
            },
            `marketing:templates:${id}:archive`,
            key,
            identity.subject,
            { id, revision: expectedRevision },
            (transaction) =>
              new MarketingTemplateRepository(transaction, deps.turso?.clock).archive(
                id,
                expectedRevision,
                identity.subject,
                requestId,
              ),
          );
          return json(
            { template: result.value, request_id: requestId },
            { headers: { ETag: `"${result.value.revision}"` } },
          );
        } catch (error) {
          if (error instanceof IdempotencyConflictError) {
            return errorResponse(
              "IDEMPOTENCY_CONFLICT",
              "La clave de idempotencia no coincide.",
              requestId,
              409,
            );
          }
          if (error instanceof RevisionConflictError) {
            return errorResponse(
              "REVISION_CONFLICT",
              "La plantilla cambio antes de archivar.",
              requestId,
              409,
            );
          }
          if (error instanceof RecordNotFoundError) {
            return errorResponse("NOT_FOUND", "La plantilla solicitada no existe.", requestId, 404);
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo archivar la plantilla.",
            requestId,
            503,
          );
        }
      }

      return errorResponse(
        "METHOD_NOT_ALLOWED",
        "Metodo no permitido para esta ruta.",
        requestId,
        405,
      );
    }

    if (url.pathname === MARKETING_AUDIENCE_ENDPOINT) {
      const identity = await verifyConfiguredRequest();
      if (!identity) {
        return errorResponse("UNAUTHORIZED", "Acceso no autorizado.", requestId, 401);
      }

      if (request.method !== "GET") {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }

      const query = parseMarketingAudienceQuery(url.searchParams);
      if (!query) {
        return errorResponse(
          "VALIDATION_ERROR",
          "Los filtros de audiencia no son validos.",
          requestId,
          400,
        );
      }
      if (!executor) {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "La base de datos no esta configurada.",
          requestId,
          503,
        );
      }

      try {
        const audience = await new MarketingAudienceRepository(executor, deps.turso?.clock).preview(
          query,
          requestId,
        );
        return json(audience);
      } catch (error) {
        if (error instanceof MarketingAudienceValidationError) {
          return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
        }
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "No se pudo calcular la audiencia.",
          requestId,
          503,
        );
      }
    }

    if (
      url.pathname === MARKETING_CAMPAIGNS_ENDPOINT ||
      url.pathname.startsWith(`${MARKETING_CAMPAIGNS_ENDPOINT}/`)
    ) {
      const identity = await verifyConfiguredRequest();
      if (!identity) {
        return errorResponse("UNAUTHORIZED", "Acceso no autorizado.", requestId, 401);
      }

      const invalidQuery = unexpectedQueryResponse(request, url, requestId);
      if (invalidQuery) return invalidQuery;

      if (!executor) {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "La base de datos no esta configurada.",
          requestId,
          503,
        );
      }

      const repository = new MarketingCampaignRepository(executor, deps.turso?.clock);
      const campaignPathSegments = url.pathname
        .slice(MARKETING_CAMPAIGNS_ENDPOINT.length + 1)
        .split("/");

      if (campaignPathSegments.length === 2 && campaignPathSegments[1] === "results") {
        if (request.method !== "GET") {
          return errorResponse(
            "METHOD_NOT_ALLOWED",
            "Metodo no permitido para esta ruta.",
            requestId,
            405,
          );
        }
        const campaignId = decodePathSegment(campaignPathSegments[0] ?? "");
        if (!campaignId) {
          return errorResponse(
            "VALIDATION_ERROR",
            "El identificador no es valido.",
            requestId,
            400,
          );
        }
        try {
          const results = await new EmailOutboxRepository(
            executor,
            deps.turso?.clock,
          ).getCampaignResults(campaignId);
          return json({ results, request_id: requestId });
        } catch (error) {
          if (error instanceof RecordNotFoundError) {
            return errorResponse("NOT_FOUND", "La campaña solicitada no existe.", requestId, 404);
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudieron leer los resultados de la campaña.",
            requestId,
            503,
          );
        }
      }

      if (campaignPathSegments.length === 2 && campaignPathSegments[1] === "dispatch") {
        if (request.method !== "POST") {
          return errorResponse(
            "METHOD_NOT_ALLOWED",
            "Metodo no permitido para esta ruta.",
            requestId,
            405,
          );
        }
        const campaignId = decodePathSegment(campaignPathSegments[0] ?? "");
        if (!campaignId) {
          return errorResponse(
            "VALIDATION_ERROR",
            "El identificador no es valido.",
            requestId,
            400,
          );
        }
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key)) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        }
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }
        if (!isArmMarketingEmailDispatchRequest(body)) {
          return errorResponse(
            "VALIDATION_ERROR",
            "La confirmación de destinatarios no es valida.",
            requestId,
            400,
          );
        }
        const clock = deps.turso?.clock ?? {
          nowIso: () => new Date().toISOString(),
          uuid: () => crypto.randomUUID(),
        };
        try {
          const result = await withIdempotency(
            executor,
            clock,
            `marketing:campaigns:${campaignId}:dispatch`,
            key,
            identity.subject,
            { campaign_id: campaignId, body },
            (transaction) =>
              new EmailOutboxRepository(transaction, clock).armCampaign(
                campaignId,
                body.confirmed_recipient_count,
                identity.subject,
                requestId,
              ),
          );
          return json({ dispatch: result.value, request_id: requestId });
        } catch (error) {
          if (error instanceof IdempotencyConflictError) {
            return errorResponse(
              "IDEMPOTENCY_CONFLICT",
              "La clave de idempotencia no coincide.",
              requestId,
              409,
            );
          }
          if (error instanceof RecordNotFoundError) {
            return errorResponse("NOT_FOUND", "La campaña solicitada no existe.", requestId, 404);
          }
          if (error instanceof EmailPolicyValidationError) {
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo activar el despacho de correo.",
            requestId,
            503,
          );
        }
      }

      if (campaignPathSegments.length === 2 && campaignPathSegments[1] === "pause-email") {
        if (request.method !== "POST") {
          return errorResponse(
            "METHOD_NOT_ALLOWED",
            "Metodo no permitido para esta ruta.",
            requestId,
            405,
          );
        }
        const campaignId = decodePathSegment(campaignPathSegments[0] ?? "");
        if (!campaignId) {
          return errorResponse(
            "VALIDATION_ERROR",
            "El identificador no es valido.",
            requestId,
            400,
          );
        }
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key)) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        }
        const clock = deps.turso?.clock ?? {
          nowIso: () => new Date().toISOString(),
          uuid: () => crypto.randomUUID(),
        };
        try {
          const result = await withIdempotency(
            executor,
            clock,
            `marketing:campaigns:${campaignId}:pause-email`,
            key,
            identity.subject,
            { campaign_id: campaignId },
            (transaction) =>
              new EmailOutboxRepository(transaction, clock).pauseCampaign(
                campaignId,
                "Pausa solicitada por el administrador.",
                identity.subject,
                requestId,
              ),
          );
          return json({ dispatch: result.value, request_id: requestId });
        } catch (error) {
          if (error instanceof IdempotencyConflictError) {
            return errorResponse(
              "IDEMPOTENCY_CONFLICT",
              "La clave de idempotencia no coincide.",
              requestId,
              409,
            );
          }
          if (error instanceof RecordNotFoundError) {
            return errorResponse("NOT_FOUND", "La campaña solicitada no existe.", requestId, 404);
          }
          if (error instanceof EmailPolicyValidationError) {
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo pausar el despacho de correo.",
            requestId,
            503,
          );
        }
      }

      if (campaignPathSegments.length === 2 && campaignPathSegments[1] === "prepare-email") {
        if (request.method !== "POST") {
          return errorResponse(
            "METHOD_NOT_ALLOWED",
            "Metodo no permitido para esta ruta.",
            requestId,
            405,
          );
        }
        const campaignId = decodePathSegment(campaignPathSegments[0] ?? "");
        if (!campaignId) {
          return errorResponse(
            "VALIDATION_ERROR",
            "El identificador no es valido.",
            requestId,
            400,
          );
        }
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key)) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        }
        const clock = deps.turso?.clock ?? {
          nowIso: () => new Date().toISOString(),
          uuid: () => crypto.randomUUID(),
        };
        try {
          const result = await withIdempotency(
            executor,
            clock,
            `marketing:campaigns:${campaignId}:prepare-email`,
            key,
            identity.subject,
            { campaign_id: campaignId },
            (transaction) =>
              new EmailOutboxRepository(transaction, clock).enqueueCampaign(
                campaignId,
                identity.subject,
                requestId,
              ),
          );
          return json({ ...result.value, request_id: requestId });
        } catch (error) {
          if (error instanceof IdempotencyConflictError) {
            return errorResponse(
              "IDEMPOTENCY_CONFLICT",
              "La clave de idempotencia no coincide.",
              requestId,
              409,
            );
          }
          if (error instanceof RecordNotFoundError) {
            return errorResponse("NOT_FOUND", "La campaña solicitada no existe.", requestId, 404);
          }
          if (error instanceof EmailPolicyValidationError) {
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo preparar el correo de la campaña.",
            requestId,
            503,
          );
        }
      }

      if (url.pathname === MARKETING_CAMPAIGNS_ENDPOINT && request.method === "GET") {
        try {
          return json({ campaigns: await repository.list(), request_id: requestId });
        } catch {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudieron listar las campañas.",
            requestId,
            503,
          );
        }
      }

      if (url.pathname === MARKETING_CAMPAIGNS_ENDPOINT && request.method === "POST") {
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key)) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        }
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }
        if (!isCreateMarketingCampaignRequest(body)) {
          return errorResponse("VALIDATION_ERROR", "La campaña no es valida.", requestId, 400);
        }
        try {
          const result = await withIdempotency(
            executor,
            deps.turso?.clock ?? {
              nowIso: () => new Date().toISOString(),
              uuid: () => crypto.randomUUID(),
            },
            "marketing:campaigns:create",
            key,
            identity.subject,
            body,
            (transaction) =>
              new MarketingCampaignRepository(transaction, deps.turso?.clock).create(
                body,
                identity.subject,
                requestId,
              ),
          );
          return json(
            { campaign: result.value, request_id: requestId },
            { status: 201, headers: { ETag: `"${result.value.revision}"` } },
          );
        } catch (error) {
          if (error instanceof IdempotencyConflictError) {
            return errorResponse(
              "IDEMPOTENCY_CONFLICT",
              "La clave de idempotencia no coincide.",
              requestId,
              409,
            );
          }
          if (error instanceof MarketingValidationError) {
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo guardar la campaña.",
            requestId,
            503,
          );
        }
      }

      if (url.pathname === MARKETING_CAMPAIGNS_ENDPOINT) {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }

      const segments = url.pathname.slice(MARKETING_CAMPAIGNS_ENDPOINT.length + 1).split("/");
      if (segments.length !== 1) {
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      }
      const id = decodePathSegment(segments[0] ?? "");
      if (!id) {
        return errorResponse("VALIDATION_ERROR", "El identificador no es valido.", requestId, 400);
      }

      if (request.method === "GET") {
        try {
          const campaign = await repository.get(id);
          return json(
            { campaign, request_id: requestId },
            { headers: { ETag: `"${campaign.revision}"` } },
          );
        } catch (error) {
          if (error instanceof RecordNotFoundError) {
            return errorResponse("NOT_FOUND", "La campaña solicitada no existe.", requestId, 404);
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo leer la campaña.",
            requestId,
            503,
          );
        }
      }

      if (request.method !== "PATCH") {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }
      const expectedRevision = parseIfMatch(request.headers.get("If-Match"));
      if (expectedRevision === undefined) {
        return errorResponse("PRECONDITION_REQUIRED", "Falta If-Match.", requestId, 428);
      }
      const key = request.headers.get("Idempotency-Key");
      if (!isUuid(key)) {
        return errorResponse(
          "VALIDATION_ERROR",
          "Falta una clave de idempotencia UUID.",
          requestId,
          400,
        );
      }
      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
      }
      if (!isPatchMarketingCampaignRequest(body)) {
        return errorResponse("VALIDATION_ERROR", "La campaña no es valida.", requestId, 400);
      }
      try {
        const result = await withIdempotency(
          executor,
          deps.turso?.clock ?? {
            nowIso: () => new Date().toISOString(),
            uuid: () => crypto.randomUUID(),
          },
          `marketing:campaigns:${id}:patch`,
          key,
          identity.subject,
          { id, revision: expectedRevision, body },
          (transaction) =>
            new MarketingCampaignRepository(transaction, deps.turso?.clock).update(
              id,
              body,
              expectedRevision,
              identity.subject,
              requestId,
            ),
        );
        return json(
          { campaign: result.value, request_id: requestId },
          { headers: { ETag: `"${result.value.revision}"` } },
        );
      } catch (error) {
        if (error instanceof IdempotencyConflictError) {
          return errorResponse(
            "IDEMPOTENCY_CONFLICT",
            "La clave de idempotencia no coincide.",
            requestId,
            409,
          );
        }
        if (error instanceof RevisionConflictError) {
          return errorResponse(
            "REVISION_CONFLICT",
            "La campaña cambio antes de guardar.",
            requestId,
            409,
          );
        }
        if (error instanceof RecordNotFoundError) {
          return errorResponse("NOT_FOUND", "La campaña solicitada no existe.", requestId, 404);
        }
        if (error instanceof MarketingValidationError) {
          return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
        }
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "No se pudo actualizar la campaña.",
          requestId,
          503,
        );
      }
    }

    if (url.pathname === ORDERS_ENDPOINT || url.pathname.startsWith(`${ORDERS_ENDPOINT}/`)) {
      const identity = await verifyConfiguredRequest();
      if (!identity) return errorResponse("UNAUTHORIZED", "Acceso no autorizado.", requestId, 401);
      if (request.method === "GET") {
        if (url.pathname === ORDERS_ENDPOINT) {
          if (!parseOrderListQuery(url.searchParams)) {
            return errorResponse(
              "VALIDATION_ERROR",
              "Los parametros de consulta no son validos.",
              requestId,
              400,
            );
          }
        } else {
          const invalidQuery = unexpectedQueryResponse(request, url, requestId);
          if (invalidQuery) return invalidQuery;
        }
      }
      if (!executor) {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "La base de datos no esta configurada.",
          requestId,
          503,
        );
      }
      const clock = deps.turso?.clock ?? {
        nowIso: () => new Date().toISOString(),
        uuid: () => crypto.randomUUID(),
      };
      const repository = new OrderRepository(executor, clock);
      const runOrderMutation = async (
        operation: () => Promise<import("./order-repository").Order>,
        status = 200,
      ): Promise<Response> => {
        try {
          const order = await operation();
          return json(
            { order, request_id: requestId },
            { status, headers: { ETag: `"${order.revision}"` } },
          );
        } catch (error) {
          if (error instanceof IdempotencyConflictError)
            return errorResponse(
              "IDEMPOTENCY_CONFLICT",
              "La clave de idempotencia no coincide.",
              requestId,
              409,
            );
          if (error instanceof RevisionConflictError)
            return errorResponse(
              "REVISION_CONFLICT",
              "El pedido cambio antes de guardar.",
              requestId,
              409,
            );
          if (error instanceof RecordNotFoundError)
            return errorResponse("NOT_FOUND", "El pedido solicitado no existe.", requestId, 404);
          if (error instanceof OrderTransitionError)
            return errorResponse("INVALID_TRANSITION", error.message, requestId, 409);
          if (error instanceof OrderValidationError || error instanceof QuoteCalculationError)
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          if (error instanceof OrderConversionConflictError)
            return errorResponse(
              "REVISION_CONFLICT",
              "La cotizacion ya fue convertida.",
              requestId,
              409,
            );
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo modificar el pedido.",
            requestId,
            503,
          );
        }
      };

      if (url.pathname === ORDERS_ENDPOINT) {
        if (request.method === "GET") {
          const query = parseOrderListQuery(url.searchParams);
          if (!query)
            return errorResponse(
              "VALIDATION_ERROR",
              "Los parametros de consulta no son validos.",
              requestId,
              400,
            );
          try {
            return json({ orders: await repository.list(query), request_id: requestId });
          } catch {
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudieron listar los pedidos.",
              requestId,
              503,
            );
          }
        }
        if (request.method !== "POST")
          return errorResponse(
            "METHOD_NOT_ALLOWED",
            "Metodo no permitido para esta ruta.",
            requestId,
            405,
          );
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key))
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }
        if (!isCreateOrderRequest(body))
          return errorResponse("VALIDATION_ERROR", "El pedido no es valido.", requestId, 400);
        try {
          const order = await repository.create(body, identity.subject, requestId, key);
          return json(
            { order, request_id: requestId },
            { status: 201, headers: { ETag: `"${order.revision}"` } },
          );
        } catch (error) {
          return runOrderMutation(async () => {
            throw error;
          });
        }
      }

      const segments = url.pathname.slice(ORDERS_ENDPOINT.length + 1).split("/");
      if (segments[0] === "from-quote") {
        if (segments.length !== 2 || request.method !== "POST")
          return errorResponse(
            "METHOD_NOT_ALLOWED",
            "Metodo no permitido para esta ruta.",
            requestId,
            405,
          );
        const quoteId = decodePathSegment(segments[1] ?? "");
        if (!quoteId)
          return errorResponse(
            "VALIDATION_ERROR",
            "El identificador no es valido.",
            requestId,
            400,
          );
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key))
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }
        if (
          !body ||
          typeof body !== "object" ||
          Array.isArray(body) ||
          Object.keys(body).length !== 0
        )
          return errorResponse("VALIDATION_ERROR", "El cuerpo debe estar vacio.", requestId, 400);
        return runOrderMutation(
          () => repository.convertQuote(quoteId, identity.subject, requestId, key),
          201,
        );
      }
      if (segments.length < 1 || segments.length > 2)
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      const id = decodePathSegment(segments[0] ?? "");
      if (!id)
        return errorResponse("VALIDATION_ERROR", "El identificador no es valido.", requestId, 400);
      const action = segments.length === 2 ? segments[1] : undefined;
      if (action === "receipts") {
        if (segments.length !== 2) {
          return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
        }
        const receiptRepository = new ReceiptRepository(executor, clock);
        if (request.method === "GET") {
          try {
            const receipt = await receiptRepository.getLatest(id);
            if (!receipt) {
              return errorResponse("NOT_FOUND", "El recibo solicitado no existe.", requestId, 404);
            }
            return json({ receipt, request_id: requestId });
          } catch {
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudo leer el recibo.",
              requestId,
              503,
            );
          }
        }
        if (request.method !== "POST") {
          return errorResponse(
            "METHOD_NOT_ALLOWED",
            "Metodo no permitido para esta ruta.",
            requestId,
            405,
          );
        }
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key)) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        }
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }
        if (!isCreateReceiptRequest(body)) {
          return errorResponse("VALIDATION_ERROR", "El recibo no es valido.", requestId, 400);
        }
        try {
          const receipt = await receiptRepository.create(
            id,
            body as CreateReceiptRequest,
            identity.subject,
            requestId,
            key,
          );
          return json(
            { receipt, request_id: requestId },
            { status: 201, headers: { ETag: `"${receipt.document_number}"` } },
          );
        } catch (error) {
          if (error instanceof IdempotencyConflictError) {
            return errorResponse(
              "IDEMPOTENCY_CONFLICT",
              "La clave de idempotencia no coincide.",
              requestId,
              409,
            );
          }
          if (error instanceof RecordNotFoundError) {
            return errorResponse("NOT_FOUND", "El pedido solicitado no existe.", requestId, 404);
          }
          if (error instanceof ReceiptValidationError) {
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          }
          if (error instanceof RevisionConflictError) {
            return errorResponse(
              "REVISION_CONFLICT",
              "El recibo cambio antes de guardarse.",
              requestId,
              409,
            );
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo emitir el recibo.",
            requestId,
            503,
          );
        }
      }
      if (action !== undefined && action !== "status" && action !== "cut-requested")
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      if (action === undefined && request.method === "GET") {
        try {
          const order = await repository.get(id);
          if (!order)
            return errorResponse("NOT_FOUND", "El pedido solicitado no existe.", requestId, 404);
          return json(
            { order, request_id: requestId },
            { headers: { ETag: `"${order.revision}"` } },
          );
        } catch {
          return errorResponse("SERVICE_UNAVAILABLE", "No se pudo leer el pedido.", requestId, 503);
        }
      }
      if (action === undefined && request.method === "DELETE") {
        const expectedRevision = parseIfMatch(request.headers.get("If-Match"));
        if (expectedRevision === undefined)
          return errorResponse("PRECONDITION_REQUIRED", "Falta If-Match.", requestId, 428);
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key))
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        try {
          await withIdempotency(
            executor,
            deps.turso?.clock ?? {
              nowIso: () => new Date().toISOString(),
              uuid: () => crypto.randomUUID(),
            },
            `orders:${id}:delete`,
            key,
            identity.subject,
            { id, revision: expectedRevision },
            async (transaction) => {
              await new OrderRepository(
                {
                  execute: transaction.execute.bind(transaction),
                  transaction: async (callback) => callback(transaction),
                },
                deps.turso?.clock,
              ).remove(id, expectedRevision, identity.subject, requestId);
              return { deleted: true };
            },
          );
          return new Response(null, {
            status: 204,
            headers: { "cache-control": "no-store", "cdn-cache-control": "no-store" },
          });
        } catch (error) {
          if (error instanceof IdempotencyConflictError)
            return errorResponse(
              "IDEMPOTENCY_CONFLICT",
              "La clave de idempotencia no coincide.",
              requestId,
              409,
            );
          if (error instanceof RevisionConflictError)
            return errorResponse(
              "REVISION_CONFLICT",
              "El pedido cambio antes de eliminarse.",
              requestId,
              409,
            );
          if (error instanceof RecordNotFoundError)
            return errorResponse("NOT_FOUND", "El pedido solicitado no existe.", requestId, 404);
          if (error instanceof OrderTransitionError)
            return errorResponse("INVALID_TRANSITION", error.message, requestId, 409);
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo eliminar el pedido.",
            requestId,
            503,
          );
        }
      }
      if (action === undefined && request.method === "PATCH") {
        const expectedRevision = parseIfMatch(request.headers.get("If-Match"));
        if (expectedRevision === undefined)
          return errorResponse("PRECONDITION_REQUIRED", "Falta If-Match.", requestId, 428);
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key))
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }
        if (!isPatchOrderRequest(body))
          return errorResponse("VALIDATION_ERROR", "El pedido no es valido.", requestId, 400);
        const result = await runOrderMutation(async () => {
          const idempotent = await withIdempotency(
            executor,
            clock,
            `orders:${id}:patch`,
            key,
            identity.subject,
            { id, revision: expectedRevision, body },
            (transaction) =>
              new OrderRepository(
                {
                  execute: transaction.execute.bind(transaction),
                  transaction: async (callback) => callback(transaction),
                },
                clock,
              ).update(id, body, expectedRevision, identity.subject, requestId),
          );
          return idempotent.value;
        });
        return result;
      }
      if (action !== undefined && request.method === "POST") {
        const expectedRevision = parseIfMatch(request.headers.get("If-Match"));
        if (expectedRevision === undefined)
          return errorResponse("PRECONDITION_REQUIRED", "Falta If-Match.", requestId, 428);
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key))
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }
        if (action === "status" && !isSetOrderStatusRequest(body))
          return errorResponse("VALIDATION_ERROR", "El estado no es valido.", requestId, 400);
        if (action === "cut-requested" && !isSetOrderCutRequestedRequest(body))
          return errorResponse(
            "VALIDATION_ERROR",
            "La solicitud de corte no es valida.",
            requestId,
            400,
          );
        return runOrderMutation(async () => {
          const idempotent = await withIdempotency(
            executor,
            clock,
            `orders:${id}:${action}`,
            key,
            identity.subject,
            { id, revision: expectedRevision, body },
            (transaction) => {
              const transactionalRepository = new OrderRepository(
                {
                  execute: transaction.execute.bind(transaction),
                  transaction: async (callback) => callback(transaction),
                },
                clock,
              );
              return action === "status"
                ? transactionalRepository.setStatus(
                    id,
                    (body as { status: "pending" | "done" | "delivered" }).status,
                    expectedRevision,
                    identity.subject,
                    requestId,
                  )
                : transactionalRepository.setCutRequested(
                    id,
                    (body as { requested: boolean }).requested,
                    expectedRevision,
                    identity.subject,
                    requestId,
                  );
            },
          );
          return idempotent.value;
        });
      }
      return errorResponse(
        "METHOD_NOT_ALLOWED",
        "Metodo no permitido para esta ruta.",
        requestId,
        405,
      );
    }

    if (
      url.pathname === PAYMENTS_ENDPOINT ||
      url.pathname === PAYMENT_METHODS_ENDPOINT ||
      url.pathname.startsWith(`${PAYMENTS_ENDPOINT}/`)
    ) {
      const identity = await verifyConfiguredRequest();
      if (!identity) return errorResponse("UNAUTHORIZED", "Acceso no autorizado.", requestId, 401);
      if (request.method === "GET") {
        if (url.pathname === PAYMENTS_ENDPOINT) {
          if (!parsePaymentListQuery(url.searchParams)) {
            return errorResponse(
              "VALIDATION_ERROR",
              "Los filtros de pagos no son validos.",
              requestId,
              400,
            );
          }
        } else {
          const invalidQuery = unexpectedQueryResponse(request, url, requestId);
          if (invalidQuery) return invalidQuery;
        }
      }
      if (!executor) {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "La base de datos no esta configurada.",
          requestId,
          503,
        );
      }

      const clock = deps.turso?.clock ?? {
        nowIso: () => new Date().toISOString(),
        uuid: () => crypto.randomUUID(),
      };
      const repository = new PaymentRepository(executor, clock);

      if (url.pathname === PAYMENT_METHODS_ENDPOINT) {
        if (request.method !== "GET") {
          return errorResponse(
            "METHOD_NOT_ALLOWED",
            "Metodo no permitido para esta ruta.",
            requestId,
            405,
          );
        }
        try {
          return json({ methods: await repository.listActiveMethods(), request_id: requestId });
        } catch (error) {
          return paymentErrorResponse(error, requestId);
        }
      }

      if (url.pathname === PAYMENTS_ENDPOINT) {
        if (request.method === "GET") {
          const query = parsePaymentListQuery(url.searchParams);
          if (!query) {
            return errorResponse(
              "VALIDATION_ERROR",
              "Los filtros de pagos no son validos.",
              requestId,
              400,
            );
          }
          try {
            const page = await repository.list(query);
            return json({
              ...page,
              limit: query.limit,
              offset: query.offset,
              request_id: requestId,
            });
          } catch (error) {
            return paymentErrorResponse(error, requestId);
          }
        }
        if (request.method !== "POST") {
          return errorResponse(
            "METHOD_NOT_ALLOWED",
            "Metodo no permitido para esta ruta.",
            requestId,
            405,
          );
        }
        const idempotencyKey = request.headers.get("Idempotency-Key");
        if (!isUuid(idempotencyKey)) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        }
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }
        const input = withPaymentIdempotencyKey(body, idempotencyKey);
        if (!input) {
          return errorResponse("VALIDATION_ERROR", "El pago no es valido.", requestId, 400);
        }
        try {
          const payment = await repository.create(input, identity.subject, requestId);
          return json(
            { payment, request_id: requestId },
            { status: 201, headers: { ETag: `"${payment.revision}"` } },
          );
        } catch (error) {
          return paymentErrorResponse(error, requestId);
        }
      }

      if (!url.pathname.startsWith(PAYMENTS_BY_ORDER_PREFIX)) {
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      }

      const segments = url.pathname.slice(PAYMENTS_BY_ORDER_PREFIX.length).split("/");
      if (segments.length < 1 || segments.length > 2) {
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      }
      const orderId = decodePathSegment(segments[0] ?? "");
      if (!orderId) {
        return errorResponse("VALIDATION_ERROR", "El identificador no es valido.", requestId, 400);
      }
      const action = segments.length === 2 ? segments[1] : undefined;
      if (action !== undefined && action !== "balance") {
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      }
      if (request.method !== "GET") {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }

      try {
        if (action === "balance") {
          return json({
            order_id: orderId,
            balance: await repository.getOrderBalance(orderId),
            request_id: requestId,
          });
        }
        return json({ payments: await repository.listByOrder(orderId), request_id: requestId });
      } catch (error) {
        return paymentErrorResponse(error, requestId);
      }
    }

    if (url.pathname === QUOTES_ENDPOINT || url.pathname.startsWith(`${QUOTES_ENDPOINT}/`)) {
      const identity = await verifyConfiguredRequest();
      if (!identity) return errorResponse("UNAUTHORIZED", "Acceso no autorizado.", requestId, 401);
      if (request.method === "GET") {
        if (url.pathname === QUOTES_ENDPOINT) {
          if (!parseQuoteListQuery(url.searchParams)) {
            return errorResponse(
              "VALIDATION_ERROR",
              "Los parametros de consulta no son validos.",
              requestId,
              400,
            );
          }
        } else {
          const invalidQuery = unexpectedQueryResponse(request, url, requestId);
          if (invalidQuery) return invalidQuery;
        }
      }
      if (!executor) {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "La base de datos no esta configurada.",
          requestId,
          503,
        );
      }

      const clock = deps.turso?.clock ?? {
        nowIso: () => new Date().toISOString(),
        uuid: () => crypto.randomUUID(),
      };
      const repository = new QuoteRepository(executor, clock);

      if (url.pathname === QUOTES_ENDPOINT) {
        if (request.method === "GET") {
          const query = parseQuoteListQuery(url.searchParams);
          if (!query) {
            return errorResponse(
              "VALIDATION_ERROR",
              "Los parametros de consulta no son validos.",
              requestId,
              400,
            );
          }
          try {
            return json({ quotes: await repository.list(query), request_id: requestId });
          } catch {
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudieron listar las cotizaciones.",
              requestId,
              503,
            );
          }
        }
        if (request.method !== "POST") {
          return errorResponse(
            "METHOD_NOT_ALLOWED",
            "Metodo no permitido para esta ruta.",
            requestId,
            405,
          );
        }
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key)) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        }
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }
        if (!isCreateQuoteRequest(body)) {
          return errorResponse("VALIDATION_ERROR", "La cotizacion no es valida.", requestId, 400);
        }
        try {
          const quote = await repository.create(body, identity.subject, requestId, key);
          return json(
            { quote, request_id: requestId },
            { status: 201, headers: { ETag: `"${quote.revision}"` } },
          );
        } catch (error) {
          if (error instanceof IdempotencyConflictError)
            return errorResponse(
              "IDEMPOTENCY_CONFLICT",
              "La clave de idempotencia no coincide.",
              requestId,
              409,
            );
          if (error instanceof QuoteNumberConflictError)
            return errorResponse("DOCUMENT_NUMBER_CONFLICT", error.message, requestId, 409);
          if (error instanceof QuoteValidationError)
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          if (error instanceof QuoteCalculationError)
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          if (error instanceof RecordNotFoundError)
            return errorResponse(
              "NOT_FOUND",
              "La referencia solicitada no existe.",
              requestId,
              404,
            );
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo guardar la cotizacion.",
            requestId,
            503,
          );
        }
      }

      const segments = url.pathname.slice(QUOTES_ENDPOINT.length + 1).split("/");
      if (segments.length < 1 || segments.length > 2) {
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      }
      const id = decodePathSegment(segments[0] ?? "");
      if (!id)
        return errorResponse("VALIDATION_ERROR", "El identificador no es valido.", requestId, 400);

      const action = segments.length === 2 ? segments[1] : undefined;
      if (
        action !== undefined &&
        action !== "close" &&
        action !== "reopen" &&
        action !== "renumber"
      ) {
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      }

      if (action === undefined && request.method === "GET") {
        try {
          const quote = await repository.get(id);
          if (!quote)
            return errorResponse(
              "NOT_FOUND",
              "La cotizacion solicitada no existe.",
              requestId,
              404,
            );
          return json(
            { quote, request_id: requestId },
            { headers: { ETag: `"${quote.revision}"` } },
          );
        } catch {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo leer la cotizacion.",
            requestId,
            503,
          );
        }
      }

      if (action === undefined && request.method === "PATCH") {
        const expectedRevision = parseIfMatch(request.headers.get("If-Match"));
        if (expectedRevision === undefined)
          return errorResponse("PRECONDITION_REQUIRED", "Falta If-Match.", requestId, 428);
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key))
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }
        if (!isPatchQuoteRequest(body))
          return errorResponse("VALIDATION_ERROR", "La cotizacion no es valida.", requestId, 400);
        try {
          const result = await withIdempotency(
            executor,
            clock,
            `quotes:${id}:patch`,
            key,
            identity.subject,
            { id, revision: expectedRevision, body },
            (transaction) =>
              new QuoteRepository(
                {
                  execute: transaction.execute.bind(transaction),
                  transaction: async (callback) => callback(transaction),
                },
                clock,
              ).update(id, body, expectedRevision, identity.subject, requestId),
          );
          return json(
            { quote: result.value, request_id: requestId },
            { headers: { ETag: `"${result.value.revision}"` } },
          );
        } catch (error) {
          if (error instanceof IdempotencyConflictError)
            return errorResponse(
              "IDEMPOTENCY_CONFLICT",
              "La clave de idempotencia no coincide.",
              requestId,
              409,
            );
          if (error instanceof RevisionConflictError)
            return errorResponse(
              "REVISION_CONFLICT",
              "La cotizacion cambio antes de guardar.",
              requestId,
              409,
            );
          if (error instanceof RecordNotFoundError)
            return errorResponse(
              "NOT_FOUND",
              "La cotizacion solicitada no existe.",
              requestId,
              404,
            );
          if (error instanceof QuoteTransitionError)
            return errorResponse("INVALID_TRANSITION", error.message, requestId, 409);
          if (error instanceof QuoteValidationError)
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          if (error instanceof QuoteCalculationError)
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo actualizar la cotizacion.",
            requestId,
            503,
          );
        }
      }

      if (action !== undefined && request.method === "POST") {
        const expectedRevision = parseIfMatch(request.headers.get("If-Match"));
        if (expectedRevision === undefined)
          return errorResponse("PRECONDITION_REQUIRED", "Falta If-Match.", requestId, 428);
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key))
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }
        if (action === "close" && !isCloseQuoteRequest(body))
          return errorResponse("VALIDATION_ERROR", "El cierre no es valido.", requestId, 400);
        if (action === "renumber" && !isRenumberQuoteRequest(body))
          return errorResponse(
            "VALIDATION_ERROR",
            "El cambio de numero no es valido.",
            requestId,
            400,
          );
        if (
          action === "reopen" &&
          (!body || typeof body !== "object" || Object.keys(body).length !== 0)
        )
          return errorResponse(
            "VALIDATION_ERROR",
            "El cuerpo de reapertura debe estar vacio.",
            requestId,
            400,
          );
        try {
          const result = await withIdempotency(
            executor,
            clock,
            `quotes:${id}:${action}`,
            key,
            identity.subject,
            { id, revision: expectedRevision, body },
            (transaction) => {
              const transactionalRepository = new QuoteRepository(
                {
                  execute: transaction.execute.bind(transaction),
                  transaction: async (callback) => callback(transaction),
                },
                clock,
              );
              if (action === "close") {
                return transactionalRepository.close(
                  id,
                  expectedRevision,
                  (body as { reason?: string | null }).reason ?? undefined,
                  identity.subject,
                  requestId,
                );
              }
              if (action === "reopen") {
                return transactionalRepository.reopen(
                  id,
                  expectedRevision,
                  identity.subject,
                  requestId,
                );
              }
              const renumber = body as { new_number: number; reason: string };
              return transactionalRepository.renumber(
                id,
                expectedRevision,
                renumber.new_number,
                renumber.reason,
                identity.subject,
                requestId,
              );
            },
          );
          return json(
            { quote: result.value, request_id: requestId },
            { headers: { ETag: `"${result.value.revision}"` } },
          );
        } catch (error) {
          if (error instanceof IdempotencyConflictError)
            return errorResponse(
              "IDEMPOTENCY_CONFLICT",
              "La clave de idempotencia no coincide.",
              requestId,
              409,
            );
          if (error instanceof RevisionConflictError)
            return errorResponse(
              "REVISION_CONFLICT",
              "La cotizacion cambio antes de guardar.",
              requestId,
              409,
            );
          if (error instanceof QuoteNumberConflictError)
            return errorResponse("DOCUMENT_NUMBER_CONFLICT", error.message, requestId, 409);
          if (error instanceof RecordNotFoundError)
            return errorResponse(
              "NOT_FOUND",
              "La cotizacion solicitada no existe.",
              requestId,
              404,
            );
          if (error instanceof QuoteTransitionError)
            return errorResponse("INVALID_TRANSITION", error.message, requestId, 409);
          if (error instanceof QuoteValidationError)
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          if (error instanceof QuoteCalculationError)
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo cambiar el estado de la cotizacion.",
            requestId,
            503,
          );
        }
      }

      return errorResponse(
        "METHOD_NOT_ALLOWED",
        "Metodo no permitido para esta ruta.",
        requestId,
        405,
      );
    }

    if (
      url.pathname === CATEGORIES_ENDPOINT ||
      url.pathname.startsWith(`${CATEGORIES_ENDPOINT}/`)
    ) {
      const identity = await verifyConfiguredRequest();
      if (!identity) {
        return errorResponse("UNAUTHORIZED", "Acceso no autorizado.", requestId, 401);
      }
      if (request.method === "GET") {
        const invalidQuery = unexpectedQueryResponse(request, url, requestId);
        if (invalidQuery) return invalidQuery;
      }

      if (!executor) {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "La base de datos no esta configurada.",
          requestId,
          503,
        );
      }

      const repository = new CategoryRepository(executor, deps.turso?.clock);

      if (url.pathname === CATEGORIES_ENDPOINT && request.method === "GET") {
        try {
          return json({ categories: await repository.list(), request_id: requestId });
        } catch {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudieron listar las categorias.",
            requestId,
            503,
          );
        }
      }

      if (url.pathname === CATEGORIES_ENDPOINT && request.method === "POST") {
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key)) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        }

        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }
        if (!isCreateCategoryRequest(body)) {
          return errorResponse("VALIDATION_ERROR", "La categoria no es valida.", requestId, 400);
        }

        try {
          const result = await withIdempotency(
            executor,
            deps.turso?.clock ?? {
              nowIso: () => new Date().toISOString(),
              uuid: () => crypto.randomUUID(),
            },
            "categories:create",
            key,
            identity.subject,
            body,
            (transaction) =>
              new CategoryRepository(transaction, deps.turso?.clock).create(
                body,
                identity.subject,
                requestId,
              ),
          );
          return json(
            { category: result.value, request_id: requestId },
            { status: 201, headers: { ETag: `"${result.value.revision}"` } },
          );
        } catch (error) {
          if (error instanceof IdempotencyConflictError) {
            return errorResponse(
              "IDEMPOTENCY_CONFLICT",
              "La clave de idempotencia no coincide.",
              requestId,
              409,
            );
          }
          if (
            error instanceof CategorySlugConflictError ||
            error instanceof CategoryValidationError
          ) {
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo guardar la categoria.",
            requestId,
            503,
          );
        }
      }

      if (url.pathname === CATEGORIES_ENDPOINT) {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }

      const segments = url.pathname.slice(CATEGORIES_ENDPOINT.length + 1).split("/");
      if (segments.length !== 1) {
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      }
      const id = decodePathSegment(segments[0] ?? "");
      if (!id) {
        return errorResponse("VALIDATION_ERROR", "El identificador no es valido.", requestId, 400);
      }
      if (request.method !== "PATCH") {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }

      const expectedRevision = parseIfMatch(request.headers.get("If-Match"));
      if (expectedRevision === undefined) {
        return errorResponse("PRECONDITION_REQUIRED", "Falta If-Match.", requestId, 428);
      }
      const key = request.headers.get("Idempotency-Key");
      if (!isUuid(key)) {
        return errorResponse(
          "VALIDATION_ERROR",
          "Falta una clave de idempotencia UUID.",
          requestId,
          400,
        );
      }

      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
      }
      if (!isPatchCategoryRequest(body)) {
        return errorResponse("VALIDATION_ERROR", "La categoria no es valida.", requestId, 400);
      }

      try {
        const result = await withIdempotency(
          executor,
          deps.turso?.clock ?? {
            nowIso: () => new Date().toISOString(),
            uuid: () => crypto.randomUUID(),
          },
          `categories:${id}:patch`,
          key,
          identity.subject,
          { id, revision: expectedRevision, body },
          (transaction) =>
            new CategoryRepository(transaction, deps.turso?.clock).update(
              id,
              body,
              expectedRevision,
              identity.subject,
              requestId,
            ),
        );
        return json(
          { category: result.value, request_id: requestId },
          { headers: { ETag: `"${result.value.revision}"` } },
        );
      } catch (error) {
        if (error instanceof IdempotencyConflictError) {
          return errorResponse(
            "IDEMPOTENCY_CONFLICT",
            "La clave de idempotencia no coincide.",
            requestId,
            409,
          );
        }
        if (error instanceof RevisionConflictError) {
          return errorResponse(
            "REVISION_CONFLICT",
            "La categoria cambio antes de guardar.",
            requestId,
            409,
          );
        }
        if (error instanceof RecordNotFoundError) {
          return errorResponse("NOT_FOUND", "La categoria solicitada no existe.", requestId, 404);
        }
        if (
          error instanceof CategorySlugConflictError ||
          error instanceof CategoryValidationError
        ) {
          return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
        }
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "No se pudo actualizar la categoria.",
          requestId,
          503,
        );
      }
    }

    if (url.pathname === CUSTOMERS_ENDPOINT || url.pathname.startsWith(`${CUSTOMERS_ENDPOINT}/`)) {
      const identity = await verifyConfiguredRequest();
      if (!identity) {
        return errorResponse("UNAUTHORIZED", "Acceso no autorizado.", requestId, 401);
      }
      if (request.method === "GET") {
        if (url.pathname === CUSTOMERS_ENDPOINT) {
          if (!parseCustomerListQuery(url.searchParams)) {
            return errorResponse(
              "VALIDATION_ERROR",
              "Los parametros de consulta no son validos.",
              requestId,
              400,
            );
          }
        } else {
          const invalidQuery = unexpectedQueryResponse(request, url, requestId);
          if (invalidQuery) return invalidQuery;
        }
      }

      if (!executor) {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "La base de datos no esta configurada.",
          requestId,
          503,
        );
      }

      const repository = new CustomerRepository(executor, deps.turso?.clock);
      const notes = new CustomerNoteRepository(executor, deps.turso?.clock);
      const insights = new CustomerInsightsRepository(executor);

      if (url.pathname === CUSTOMERS_ENDPOINT && request.method === "GET") {
        const query = parseCustomerListQuery(url.searchParams);
        if (!query)
          return errorResponse(
            "VALIDATION_ERROR",
            "Los parametros de consulta no son validos.",
            requestId,
            400,
          );
        try {
          const page = await repository.list(query);
          return json({ ...page, request_id: requestId });
        } catch {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudieron listar los clientes.",
            requestId,
            503,
          );
        }
      }

      if (url.pathname === CUSTOMERS_ENDPOINT && request.method === "POST") {
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key))
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }

        if (!isCreateCustomerRequest(body)) {
          return errorResponse(
            "VALIDATION_ERROR",
            "La solicitud no es un cliente valido.",
            requestId,
            400,
          );
        }

        try {
          const result = await withIdempotency(
            executor,
            deps.turso?.clock ?? {
              nowIso: () => new Date().toISOString(),
              uuid: () => crypto.randomUUID(),
            },
            "customers:create",
            key,
            identity.subject,
            body,
            (transaction) =>
              new CustomerRepository(transaction, deps.turso?.clock).create(
                body,
                identity.subject,
                requestId,
              ),
          );
          const headers = new Headers({ ETag: '"1"' });
          return json({ customer: result.value, request_id: requestId }, { status: 201, headers });
        } catch (error) {
          if (error instanceof IdempotencyConflictError) {
            return errorResponse(
              "IDEMPOTENCY_CONFLICT",
              "La clave de idempotencia no coincide.",
              requestId,
              409,
            );
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo guardar el cliente.",
            requestId,
            503,
          );
        }
      }

      if (url.pathname === CUSTOMERS_ENDPOINT) {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }

      const segments = url.pathname.slice(CUSTOMERS_ENDPOINT.length + 1).split("/");
      const id = decodePathSegment(segments[0] ?? "");
      if (!id)
        return errorResponse("VALIDATION_ERROR", "El identificador no es valido.", requestId, 400);
      const isInsightsPath = segments[1] === "insights";
      const isNotesPath = segments[1] === "notes";
      const hasNoteIdSegment = segments.length > 2 && segments[2] !== "";
      const noteId = hasNoteIdSegment ? decodePathSegment(segments[2] as string) : undefined;
      if (hasNoteIdSegment && !noteId) {
        return errorResponse(
          "VALIDATION_ERROR",
          "El identificador de nota no es valido.",
          requestId,
          400,
        );
      }

      if (isInsightsPath) {
        if (segments.length !== 2) {
          return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
        }
        if (request.method !== "GET") {
          return errorResponse(
            "METHOD_NOT_ALLOWED",
            "Metodo no permitido para esta ruta.",
            requestId,
            405,
          );
        }
        try {
          const customer = await repository.get(id);
          if (!customer) {
            return errorResponse("NOT_FOUND", "El cliente solicitado no existe.", requestId, 404);
          }
          return json({ insights: await insights.get(id), request_id: requestId });
        } catch {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudieron leer los datos comerciales del cliente.",
            requestId,
            503,
          );
        }
      }

      if (isNotesPath) {
        let customer;
        try {
          customer = await repository.get(id);
        } catch {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo leer el cliente.",
            requestId,
            503,
          );
        }
        if (!customer)
          return errorResponse("NOT_FOUND", "El cliente solicitado no existe.", requestId, 404);
        if (request.method === "GET" && segments.length === 2) {
          try {
            return json({ notes: await notes.list(id), request_id: requestId });
          } catch {
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudieron leer las notas.",
              requestId,
              503,
            );
          }
        }
        if (request.method === "POST" && segments.length === 2) {
          const key = request.headers.get("Idempotency-Key");
          if (!isUuid(key))
            return errorResponse(
              "VALIDATION_ERROR",
              "Falta una clave de idempotencia UUID.",
              requestId,
              400,
            );
          let body: unknown;
          try {
            body = await request.json();
          } catch {
            return errorResponse(
              "VALIDATION_ERROR",
              "El cuerpo no es JSON valido.",
              requestId,
              400,
            );
          }
          if (!isCreateCustomerNoteRequest(body)) {
            return errorResponse("VALIDATION_ERROR", "La nota no es valida.", requestId, 400);
          }
          try {
            const result = await withIdempotency(
              executor,
              deps.turso?.clock ?? {
                nowIso: () => new Date().toISOString(),
                uuid: () => crypto.randomUUID(),
              },
              `customers:${id}:notes:create`,
              key,
              identity.subject,
              body,
              (transaction) =>
                new CustomerNoteRepository(transaction, deps.turso?.clock).create(
                  id,
                  body,
                  identity.subject,
                  requestId,
                ),
            );
            const headers = new Headers({ ETag: `"${result.value.revision}"` });
            return json({ note: result.value, request_id: requestId }, { status: 201, headers });
          } catch (error) {
            if (error instanceof IdempotencyConflictError) {
              return errorResponse(
                "IDEMPOTENCY_CONFLICT",
                "La clave de idempotencia no coincide.",
                requestId,
                409,
              );
            }
            if (error instanceof RecordNotFoundError) {
              return errorResponse("NOT_FOUND", "El cliente solicitado no existe.", requestId, 404);
            }
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudo guardar la nota.",
              requestId,
              503,
            );
          }
        }
        if (request.method === "PATCH" && segments.length === 3 && noteId) {
          const expectedRevision = parseIfMatch(request.headers.get("If-Match"));
          if (expectedRevision === undefined) {
            return errorResponse("PRECONDITION_REQUIRED", "Falta If-Match.", requestId, 428);
          }
          const key = request.headers.get("Idempotency-Key");
          if (!isUuid(key))
            return errorResponse(
              "VALIDATION_ERROR",
              "Falta una clave de idempotencia UUID.",
              requestId,
              400,
            );
          let body: unknown;
          try {
            body = await request.json();
          } catch {
            return errorResponse(
              "VALIDATION_ERROR",
              "El cuerpo no es JSON valido.",
              requestId,
              400,
            );
          }
          if (!isPatchCustomerNoteRequest(body)) {
            return errorResponse("VALIDATION_ERROR", "La nota no es valida.", requestId, 400);
          }
          try {
            const result = await withIdempotency(
              executor,
              deps.turso?.clock ?? {
                nowIso: () => new Date().toISOString(),
                uuid: () => crypto.randomUUID(),
              },
              `customers:${id}:notes:${noteId}:patch`,
              key,
              identity.subject,
              { id: noteId, revision: expectedRevision, body },
              (transaction) =>
                new CustomerNoteRepository(transaction, deps.turso?.clock).update(
                  id,
                  noteId,
                  body,
                  expectedRevision,
                  identity.subject,
                  requestId,
                ),
            );
            const headers = new Headers({ ETag: `"${result.value.revision}"` });
            return json({ note: result.value, request_id: requestId }, { headers });
          } catch (error) {
            if (error instanceof IdempotencyConflictError) {
              return errorResponse(
                "IDEMPOTENCY_CONFLICT",
                "La clave de idempotencia no coincide.",
                requestId,
                409,
              );
            }
            if (error instanceof RevisionConflictError) {
              return errorResponse(
                "REVISION_CONFLICT",
                "La nota cambio antes de guardar.",
                requestId,
                409,
              );
            }
            if (error instanceof RecordNotFoundError) {
              return errorResponse("NOT_FOUND", "La nota solicitada no existe.", requestId, 404);
            }
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudo actualizar la nota.",
              requestId,
              503,
            );
          }
        }
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }

      if (segments.length !== 1)
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      if (request.method === "GET") {
        try {
          const customer = await repository.get(id);
          if (!customer) {
            return errorResponse("NOT_FOUND", "El cliente solicitado no existe.", requestId, 404);
          }

          return json(
            { customer, request_id: requestId },
            { headers: { ETag: `"${customer.revision}"` } },
          );
        } catch {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo leer el cliente.",
            requestId,
            503,
          );
        }
      }

      if (request.method === "PATCH" || request.method === "DELETE") {
        const expectedRevision = parseIfMatch(request.headers.get("If-Match"));
        if (expectedRevision === undefined) {
          return errorResponse("PRECONDITION_REQUIRED", "Falta If-Match.", requestId, 428);
        }
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key))
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        if (request.method === "PATCH") {
          let body: unknown;
          try {
            body = await request.json();
          } catch {
            return errorResponse(
              "VALIDATION_ERROR",
              "El cuerpo no es JSON valido.",
              requestId,
              400,
            );
          }
          if (!isPatchCustomerRequest(body)) {
            return errorResponse("VALIDATION_ERROR", "La solicitud no es valida.", requestId, 400);
          }
          try {
            const result = await withIdempotency(
              executor,
              deps.turso?.clock ?? {
                nowIso: () => new Date().toISOString(),
                uuid: () => crypto.randomUUID(),
              },
              `customers:${id}:patch`,
              key,
              identity.subject,
              { id, revision: expectedRevision, body },
              async (transaction) => {
                const current = await new CustomerRepository(transaction, deps.turso?.clock).get(
                  id,
                );
                if (!current) throw new RecordNotFoundError();
                const nextType =
                  body.document_type === undefined ? current.document_type : body.document_type;
                const nextNumber =
                  body.document_number === undefined
                    ? current.document_number
                    : body.document_number;
                if ((nextType === null) !== (nextNumber === null)) {
                  throw new ValidationError("Los datos del documento deben ir juntos.");
                }
                return new CustomerRepository(transaction, deps.turso?.clock).update(
                  id,
                  body,
                  expectedRevision,
                  identity.subject,
                  requestId,
                );
              },
            );
            const headers = new Headers({ ETag: `"${result.value.revision}"` });
            return json({ customer: result.value, request_id: requestId }, { headers });
          } catch (error) {
            if (error instanceof IdempotencyConflictError) {
              return errorResponse(
                "IDEMPOTENCY_CONFLICT",
                "La clave de idempotencia no coincide.",
                requestId,
                409,
              );
            }
            if (error instanceof RevisionConflictError) {
              return errorResponse(
                "REVISION_CONFLICT",
                "El cliente cambio antes de guardar.",
                requestId,
                409,
              );
            }
            if (error instanceof RecordNotFoundError) {
              return errorResponse("NOT_FOUND", "El cliente solicitado no existe.", requestId, 404);
            }
            if (error instanceof ValidationError) {
              return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
            }
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudo actualizar el cliente.",
              requestId,
              503,
            );
          }
        }

        try {
          await withIdempotency(
            executor,
            deps.turso?.clock ?? {
              nowIso: () => new Date().toISOString(),
              uuid: () => crypto.randomUUID(),
            },
            `customers:${id}:archive`,
            key,
            identity.subject,
            { id, revision: expectedRevision },
            async (transaction) => {
              await new CustomerRepository(transaction, deps.turso?.clock).archive(
                id,
                expectedRevision,
                identity.subject,
                requestId,
              );
              return { archived: true };
            },
          );
          return new Response(null, {
            status: 204,
            headers: { "cache-control": "no-store", "cdn-cache-control": "no-store" },
          });
        } catch (error) {
          if (error instanceof IdempotencyConflictError) {
            return errorResponse(
              "IDEMPOTENCY_CONFLICT",
              "La clave de idempotencia no coincide.",
              requestId,
              409,
            );
          }
          if (error instanceof RevisionConflictError) {
            return errorResponse(
              "REVISION_CONFLICT",
              "El cliente cambio antes de archivar.",
              requestId,
              409,
            );
          }
          if (error instanceof RecordNotFoundError) {
            return errorResponse("NOT_FOUND", "El cliente solicitado no existe.", requestId, 404);
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo archivar el cliente.",
            requestId,
            503,
          );
        }
      }

      return errorResponse(
        "METHOD_NOT_ALLOWED",
        "Metodo no permitido para esta ruta.",
        requestId,
        405,
      );
    }

    if (url.pathname.startsWith("/api/")) {
      return json(
        {
          error: {
            code: "NOT_FOUND",
            message: "La ruta solicitada no existe.",
            request_id: requestId,
          },
        },
        { status: 404 },
      );
    }

    return new Response("Not Found", { status: 404 });
  };
}

const handleRequest = createWorkerRequestHandler();

export interface ScheduledMediaReconciliationOverrides {
  readonly executor?: TursoExecutor;
  readonly store?: MediaObjectStore;
  readonly clock?: TursoClock;
}

export async function runScheduledMediaReconciliation(
  env: WorkerEnv,
  overrides: ScheduledMediaReconciliationOverrides = {},
): Promise<void> {
  const store = overrides.store ?? env.MEDIA_BUCKET;
  const executor =
    overrides.executor ??
    (env.TURSO_DATABASE_URL && env.TURSO_AUTH_TOKEN
      ? createTursoExecutor(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN)
      : undefined);

  if (!executor || !store) {
    console.warn(
      JSON.stringify({
        event: "media_reconciliation_skipped",
        reason: "binding_unavailable",
      }),
    );
    return;
  }

  try {
    const summary = await reconcileMediaDeletions(
      store,
      executor,
      overrides.clock ?? {
        nowIso: () => new Date().toISOString(),
        uuid: () => crypto.randomUUID(),
      },
      env.MEDIA_BUCKET_SCOPE?.trim() || "private",
      25,
    );
    console.log(JSON.stringify({ event: "media_reconciliation", ...summary }));
  } catch (error) {
    // A transport/service outage must not turn a single cron invocation into an
    // unhandled rejection. Tombstones remain in Turso for the next bounded run.
    console.error(
      JSON.stringify({
        event: "media_reconciliation_failed",
        reason: error instanceof Error ? error.name : "unknown",
      }),
    );
  }
}

export interface ScheduledGoogleContactsSyncOverrides {
  readonly executor?: TursoExecutor;
  readonly clock?: TursoClock;
  readonly oauthFetch?: GoogleOAuthFetchLike;
  readonly peopleFetch?: GoogleContactsFetchLike;
  readonly provider?: GoogleContactsProvider;
  readonly coordinator?: Pick<GoogleContactsSyncCoordinator, "run">;
  readonly enabled?: boolean;
}

function googleContactsScheduleErrorKind(error: unknown): string {
  if (error instanceof GoogleContactsOAuthError) return error.code;
  if (error instanceof GoogleContactsProviderError) return error.code;
  if (error instanceof TursoUnavailableError) return "temporary";
  return "unknown";
}

/**
 * Runs the durable twelve-hour Google Contacts guard from the existing cron.
 * The coordinator owns lease, eligibility, cursor and token handling; this
 * adapter only constructs its local dependencies and emits allowlisted logs.
 */
export async function runScheduledGoogleContactsSync(
  env: WorkerEnv,
  overrides: ScheduledGoogleContactsSyncOverrides = {},
): Promise<void> {
  const enabled =
    overrides.enabled ?? env.GOOGLE_CONTACTS_SYNC_ENABLED?.trim().toLowerCase() === "true";
  if (!enabled) {
    console.log(
      JSON.stringify({
        event: "google_contacts_sync",
        trigger: "scheduled",
        status: "disabled",
      }),
    );
    return;
  }

  const executor =
    overrides.executor ??
    (env.TURSO_DATABASE_URL && env.TURSO_AUTH_TOKEN
      ? createTursoExecutor(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN)
      : undefined);
  if (!executor && !overrides.coordinator) {
    console.warn(
      JSON.stringify({
        event: "google_contacts_sync",
        trigger: "scheduled",
        status: "skipped",
        error_kind: "binding_unavailable",
      }),
    );
    return;
  }

  const clock = workerClock(overrides.clock);
  const requestId = `cron:${clock.uuid()}`;
  const startedAt = Date.now();

  try {
    const coordinator =
      overrides.coordinator ??
      new GoogleContactsSyncCoordinator(
        new GoogleContactsRepository(executor!, clock),
        overrides.provider ??
          new GoogleContactsProvider(
            { sourceGroupResourceName: env.GOOGLE_CONTACTS_SOURCE_GROUP_RESOURCE_NAME },
            overrides.peopleFetch,
          ),
        {
          enabled,
          keyMaterial: env.GOOGLE_CONTACTS_TOKEN_ENCRYPTION_KEY?.trim() || undefined,
          oauth: googleContactsOAuthConfig(env),
          fetchImpl: overrides.oauthFetch,
          clock,
        },
      );
    const outcome = await coordinator.run("scheduled", "system:cron", requestId);
    const errorKind =
      outcome.errorCode ?? (outcome.kind === "not_configured" ? "configuration" : undefined);
    const run = outcome.run;
    const payload = {
      event: "google_contacts_sync",
      trigger: "scheduled",
      status: outcome.kind,
      request_id: requestId,
      duration_ms: Math.max(0, Date.now() - startedAt),
      ...(run
        ? {
            run_id: run.id,
            contacts_seen: run.contacts_seen,
            contacts_allowed: run.contacts_allowed,
            proposals_created: run.proposals_created,
            invalid_count: run.invalid_count,
            conflict_count: run.conflict_count,
          }
        : {}),
      ...(errorKind ? { error_kind: errorKind } : {}),
    };
    const serialized = JSON.stringify(payload);
    if (outcome.kind === "failed") console.error(serialized);
    else console.log(serialized);
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "google_contacts_sync",
        trigger: "scheduled",
        status: "failed",
        request_id: requestId,
        duration_ms: Math.max(0, Date.now() - startedAt),
        error_kind: googleContactsScheduleErrorKind(error),
      }),
    );
  }
}

export interface ScheduledDocumentFileReconciliationOverrides {
  readonly executor?: TursoExecutor;
  readonly store?: MediaObjectStore;
  readonly clock?: TursoClock;
}

export interface ScheduledEmailDispatchOverrides {
  readonly executor?: TursoExecutor;
  readonly clock?: TursoClock;
  readonly provider?: EmailDeliveryProvider;
  readonly enabled?: boolean;
}

export async function runScheduledEmailDispatch(
  env: WorkerEnv,
  overrides: ScheduledEmailDispatchOverrides = {},
): Promise<void> {
  const enabled = overrides.enabled ?? env.EMAIL_DELIVERY_ENABLED?.trim().toLowerCase() === "true";
  if (!enabled) {
    console.log(JSON.stringify({ event: "email_dispatch_skipped", reason: "disabled" }));
    return;
  }

  const provider =
    overrides.provider ??
    (env.GMAIL_OAUTH_CLIENT_ID &&
    env.GMAIL_OAUTH_CLIENT_SECRET &&
    env.GMAIL_OAUTH_REFRESH_TOKEN &&
    env.GMAIL_SENDER_ADDRESS
      ? new GmailEmailProvider({
          clientId: env.GMAIL_OAUTH_CLIENT_ID,
          clientSecret: env.GMAIL_OAUTH_CLIENT_SECRET,
          refreshToken: env.GMAIL_OAUTH_REFRESH_TOKEN,
          senderAddress: env.GMAIL_SENDER_ADDRESS,
        })
      : undefined);
  if (!provider) {
    console.log(
      JSON.stringify({ event: "email_dispatch_skipped", reason: "configuration_unavailable" }),
    );
    return;
  }

  const executor =
    overrides.executor ??
    (env.TURSO_DATABASE_URL && env.TURSO_AUTH_TOKEN
      ? createTursoExecutor(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN)
      : undefined);
  if (!executor) {
    console.log(JSON.stringify({ event: "email_dispatch_skipped", reason: "binding_unavailable" }));
    return;
  }

  const clock = overrides.clock ?? {
    nowIso: () => new Date().toISOString(),
    uuid: () => crypto.randomUUID(),
  };
  const nowIso = clock.nowIso();
  const requestId = `cron:${clock.uuid()}`;
  try {
    const result = await new EmailOutboxRepository(executor, clock).deliverNext(
      provider,
      "system:cron",
      requestId,
      nowIso,
    );
    console.log(
      JSON.stringify({
        event: "email_dispatch",
        provider: provider.id,
        status: result?.status ?? "idle",
        attempt: result?.outbox.attempt_count ?? null,
      }),
    );
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "email_dispatch_failed",
        provider: provider.id,
        reason: error instanceof Error ? error.name : "unknown",
      }),
    );
  }
}

export async function runScheduledDocumentFileReconciliation(
  env: WorkerEnv,
  overrides: ScheduledDocumentFileReconciliationOverrides = {},
): Promise<void> {
  const store = overrides.store ?? env.MEDIA_BUCKET;
  const executor =
    overrides.executor ??
    (env.TURSO_DATABASE_URL && env.TURSO_AUTH_TOKEN
      ? createTursoExecutor(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN)
      : undefined);

  if (!executor || !store) {
    console.warn(
      JSON.stringify({
        event: "document_reconciliation_skipped",
        reason: "binding_unavailable",
      }),
    );
    return;
  }

  try {
    const summary = await reconcileDocumentFileDeletions(
      store,
      executor,
      overrides.clock ?? {
        nowIso: () => new Date().toISOString(),
        uuid: () => crypto.randomUUID(),
      },
      env.MEDIA_BUCKET_SCOPE?.trim() || "private",
      25,
    );
    console.log(JSON.stringify({ event: "document_reconciliation", ...summary }));
  } catch (error) {
    // A transport/service outage must not turn a single cron invocation into an
    // unhandled rejection. Tombstones remain in Turso for the next bounded run.
    console.error(
      JSON.stringify({
        event: "document_reconciliation_failed",
        reason: error instanceof Error ? error.name : "unknown",
      }),
    );
  }
}

export interface ScheduledQuoteRetentionOverrides {
  readonly executor?: TursoExecutor;
  readonly clock?: TursoClock;
  readonly enabled?: boolean;
}

export async function runScheduledQuoteRetention(
  env: WorkerEnv,
  overrides: ScheduledQuoteRetentionOverrides = {},
): Promise<void> {
  const enabled = overrides.enabled ?? env.QUOTE_RETENTION_ENABLED?.trim().toLowerCase() === "true";
  if (!enabled) {
    console.log(JSON.stringify({ event: "quote_retention_skipped", reason: "disabled" }));
    return;
  }

  const executor =
    overrides.executor ??
    (env.TURSO_DATABASE_URL && env.TURSO_AUTH_TOKEN
      ? createTursoExecutor(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN)
      : undefined);
  if (!executor) {
    console.warn(
      JSON.stringify({ event: "quote_retention_skipped", reason: "binding_unavailable" }),
    );
    return;
  }

  const clock: TursoClock = overrides.clock ?? {
    nowIso: () => new Date().toISOString(),
    uuid: () => crypto.randomUUID(),
  };
  try {
    const summary = await new QuoteRetentionRepository(executor, clock).runDaily(
      QUOTE_RETENTION_SYSTEM_ACTOR,
      `cron:${clock.uuid()}`,
    );
    console.log(JSON.stringify({ event: "quote_retention", ...summary }));
  } catch (error) {
    // A failed transaction rolls back the daily guard. The next cron tick can
    // safely retry without leaving a partially marked or purged quote.
    console.error(
      JSON.stringify({
        event: "quote_retention_failed",
        reason: error instanceof Error ? error.name : "unknown",
      }),
    );
  }
}

export {
  createPublicQuoteIntake,
  isPublicQuoteIntakeError,
  PublicQuoteIntakeError,
  PUBLIC_QUOTE_ACTOR,
} from "./public-quote-intake";

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return handleRequest(request, env);
  },
  scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): void {
    ctx.waitUntil(
      Promise.all([
        runScheduledMediaReconciliation(env),
        runScheduledDocumentFileReconciliation(env),
        runScheduledEmailDispatch(env),
        runScheduledQuoteRetention(env),
        runScheduledGoogleContactsSync(env),
      ]),
    );
  },
} satisfies ExportedHandler<Env>;
