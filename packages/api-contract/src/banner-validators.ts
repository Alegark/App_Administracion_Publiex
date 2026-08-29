export const WEBSITE_BANNERS_ENDPOINT = "/api/v1/web/banners" as const;
export const WEBSITE_BANNERS_ORDER_ENDPOINT = `${WEBSITE_BANNERS_ENDPOINT}/order` as const;

export const WEBSITE_BANNER_LIMITS = {
  title: 160,
  subtitle: 300,
  link_url: 500,
  id: 200,
  max_items: 100,
} as const;

export interface WebsiteBanner {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string | null;
  readonly product_id: string | null;
  readonly product_name: string | null;
  readonly media_id: string | null;
  readonly link_url: string | null;
  readonly position: number;
  readonly is_active: boolean;
  readonly revision: number;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface CreateWebsiteBannerRequest {
  readonly title: string;
  readonly subtitle?: string | null;
  readonly product_id?: string | null;
  readonly media_id?: string | null;
  readonly link_url?: string | null;
  readonly position?: number;
  readonly is_active?: boolean;
}

export interface PatchWebsiteBannerRequest {
  readonly title?: string;
  readonly subtitle?: string | null;
  readonly product_id?: string | null;
  readonly media_id?: string | null;
  readonly link_url?: string | null;
  readonly position?: number;
  readonly is_active?: boolean;
}

export interface ReorderWebsiteBannersRequest {
  readonly banner_ids: readonly string[];
}

export interface WebsiteBannerListResponse {
  readonly banners: readonly WebsiteBanner[];
  readonly request_id: string;
}

export interface WebsiteBannerResponse {
  readonly banner: WebsiteBanner;
  readonly request_id: string;
}

export interface WebsiteBannerOrderResponse {
  readonly banners: readonly WebsiteBanner[];
  readonly request_id: string;
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const allowed = new Set(keys);
  return Object.keys(value).every((key) => allowed.has(key));
}

function text(value: unknown, maxLength: number, required = true): value is string {
  if (typeof value !== "string" || value.length > maxLength || (required && !value.trim())) {
    return false;
  }
  return ![...value].some((character) => {
    const code = character.charCodeAt(0);
    return code <= 0x1f || code === 0x7f;
  });
}

function nullableText(value: unknown, maxLength: number): value is string | null {
  return value === null || value === undefined || text(value, maxLength);
}

function nullableId(value: unknown): value is string | null {
  return value === null || value === undefined || text(value, WEBSITE_BANNER_LIMITS.id);
}

function nullableLink(value: unknown): value is string | null {
  if (value === null || value === undefined) return true;
  if (!text(value, WEBSITE_BANNER_LIMITS.link_url)) return false;
  const candidate = value.trim();
  if (candidate.startsWith("/") && !candidate.startsWith("//")) return true;
  try {
    const url = new URL(candidate);
    return url.protocol === "https:";
  } catch {
    return false;
  }
}

function position(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value < WEBSITE_BANNER_LIMITS.max_items
  );
}

function revision(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1;
}

function banner(value: unknown): value is WebsiteBanner {
  const candidate = record(value);
  if (!candidate) return false;
  return (
    hasOnlyKeys(candidate, [
      "id",
      "title",
      "subtitle",
      "product_id",
      "product_name",
      "media_id",
      "link_url",
      "position",
      "is_active",
      "revision",
      "created_at",
      "updated_at",
    ]) &&
    text(candidate.id, WEBSITE_BANNER_LIMITS.id) &&
    text(candidate.title, WEBSITE_BANNER_LIMITS.title) &&
    nullableText(candidate.subtitle, WEBSITE_BANNER_LIMITS.subtitle) &&
    nullableId(candidate.product_id) &&
    nullableText(candidate.product_name, WEBSITE_BANNER_LIMITS.title) &&
    nullableId(candidate.media_id) &&
    nullableLink(candidate.link_url) &&
    position(candidate.position) &&
    typeof candidate.is_active === "boolean" &&
    revision(candidate.revision) &&
    text(candidate.created_at, 80) &&
    text(candidate.updated_at, 80)
  );
}

const createKeys = [
  "title",
  "subtitle",
  "product_id",
  "media_id",
  "link_url",
  "position",
  "is_active",
] as const;

const patchKeys = createKeys;

export function isCreateWebsiteBannerRequest(value: unknown): value is CreateWebsiteBannerRequest {
  const candidate = record(value);
  if (!candidate || !hasOnlyKeys(candidate, createKeys) || !text(candidate.title, 160))
    return false;
  return (
    nullableText(candidate.subtitle, WEBSITE_BANNER_LIMITS.subtitle) &&
    nullableId(candidate.product_id) &&
    nullableId(candidate.media_id) &&
    nullableLink(candidate.link_url) &&
    (candidate.position === undefined || position(candidate.position)) &&
    (candidate.is_active === undefined || typeof candidate.is_active === "boolean")
  );
}

export function isPatchWebsiteBannerRequest(value: unknown): value is PatchWebsiteBannerRequest {
  const candidate = record(value);
  if (!candidate || !hasOnlyKeys(candidate, patchKeys) || Object.keys(candidate).length === 0) {
    return false;
  }
  return (
    (candidate.title === undefined || text(candidate.title, WEBSITE_BANNER_LIMITS.title)) &&
    (candidate.subtitle === undefined ||
      nullableText(candidate.subtitle, WEBSITE_BANNER_LIMITS.subtitle)) &&
    (candidate.product_id === undefined || nullableId(candidate.product_id)) &&
    (candidate.media_id === undefined || nullableId(candidate.media_id)) &&
    (candidate.link_url === undefined || nullableLink(candidate.link_url)) &&
    (candidate.position === undefined || position(candidate.position)) &&
    (candidate.is_active === undefined || typeof candidate.is_active === "boolean")
  );
}

export function isReorderWebsiteBannersRequest(
  value: unknown,
): value is ReorderWebsiteBannersRequest {
  const candidate = record(value);
  if (!candidate || !hasOnlyKeys(candidate, ["banner_ids"])) return false;
  if (
    !Array.isArray(candidate.banner_ids) ||
    candidate.banner_ids.length > WEBSITE_BANNER_LIMITS.max_items
  ) {
    return false;
  }
  return (
    new Set(candidate.banner_ids).size === candidate.banner_ids.length &&
    candidate.banner_ids.every((id) => text(id, WEBSITE_BANNER_LIMITS.id))
  );
}

export function isWebsiteBannerListResponse(value: unknown): value is WebsiteBannerListResponse {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, ["banners", "request_id"]) &&
    Array.isArray(candidate.banners) &&
    candidate.banners.length <= WEBSITE_BANNER_LIMITS.max_items &&
    candidate.banners.every(banner) &&
    text(candidate.request_id, 200),
  );
}

export function isWebsiteBannerResponse(value: unknown): value is WebsiteBannerResponse {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, ["banner", "request_id"]) &&
    banner(candidate.banner) &&
    text(candidate.request_id, 200),
  );
}

export function isWebsiteBannerOrderResponse(value: unknown): value is WebsiteBannerOrderResponse {
  return isWebsiteBannerListResponse(value);
}
