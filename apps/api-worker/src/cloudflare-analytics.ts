import type {
  WebsiteAnalyticsRange,
  WebsiteAnalyticsTraffic,
  WebsiteAnalyticsTrafficDailyPoint,
} from "@publiex/api-contract";

const CLOUDFLARE_GRAPHQL_ENDPOINT = "https://api.cloudflare.com/client/v4/graphql";
const MAX_DAILY_POINTS = 31;
const DEFAULT_TIMEOUT_MS = 4_000;

/** The only data returned to the private administrative analytics contract. */
export type CloudflareTrafficResult = WebsiteAnalyticsTraffic;

export interface CloudflareTrafficConfig {
  readonly accountTag?: string;
  readonly siteTag?: string;
  readonly hostname?: string;
  readonly apiToken?: string;
  readonly timeoutMs?: number;
  readonly fetchImpl?: typeof fetch;
}

type JsonRecord = Record<string, unknown>;

const QUERY = `
  query PubliexWebAnalytics($accountTag: string!, $filter: filter!) {
    viewer {
      accounts(filter: { accountTag: $accountTag }) {
        rumPageloadEventsAdaptiveGroups(
          limit: 31
          filter: $filter
          orderBy: [date_ASC]
        ) {
          count
          sum { visits }
          dimensions { date }
        }
      }
    }
  }
`;

function record(value: unknown): JsonRecord | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonRecord)
    : undefined;
}

function nonEmpty(value: string | undefined, maxLength = 200): value is string {
  return Boolean(value && value.trim().length > 0 && value.length <= maxLength);
}

function unavailable(): CloudflareTrafficResult {
  return { visitors: null, pageviews: null, daily: [], status: "unavailable" };
}

function notConfigured(): CloudflareTrafficResult {
  return { visitors: null, pageviews: null, daily: [], status: "not_configured" };
}

function safeInteger(value: unknown): number | undefined {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value >= 0 ? value : undefined;
  }
  if (typeof value !== "string" || !/^\d+$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : undefined;
}

function dateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function isDateInRange(date: string, range: WebsiteAnalyticsRange): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= range.from && date <= range.to;
}

function fillDaily(
  range: WebsiteAnalyticsRange,
  points: ReadonlyMap<string, WebsiteAnalyticsTrafficDailyPoint>,
): WebsiteAnalyticsTrafficDailyPoint[] {
  const start = new Date(`${range.from}T00:00:00.000Z`);
  return Array.from({ length: range.days }, (_, index) => {
    const date = dateOnly(addDays(start, index));
    return (
      points.get(date) ?? {
        date,
        visitors: 0,
        pageviews: 0,
      }
    );
  });
}

function parseDaily(
  value: unknown,
  range: WebsiteAnalyticsRange,
): WebsiteAnalyticsTrafficDailyPoint[] | undefined {
  if (!Array.isArray(value) || value.length > MAX_DAILY_POINTS) return undefined;
  const points = new Map<string, WebsiteAnalyticsTrafficDailyPoint>();
  for (const item of value) {
    const group = record(item);
    const dimensions = record(group?.dimensions);
    const sum = record(group?.sum);
    const date = dimensions?.date;
    const pageviews = safeInteger(group?.count);
    const visitors = safeInteger(sum?.visits);
    if (
      typeof date !== "string" ||
      !isDateInRange(date, range) ||
      pageviews === undefined ||
      visitors === undefined ||
      points.has(date)
    ) {
      return undefined;
    }
    points.set(date, { date, visitors, pageviews });
  }
  return fillDaily(range, points);
}

function sumDaily(
  daily: readonly WebsiteAnalyticsTrafficDailyPoint[],
  key: "visitors" | "pageviews",
): number | undefined {
  let total = 0;
  for (const point of daily) {
    total += point[key];
    if (!Number.isSafeInteger(total)) return undefined;
  }
  return total;
}

/**
 * Reads the configured Cloudflare Web Analytics RUM property without exposing
 * the bearer token to the browser. Missing configuration is intentionally a
 * first-class state so local development remains useful without secrets.
 */
export async function fetchCloudflareTraffic(
  range: WebsiteAnalyticsRange,
  config: CloudflareTrafficConfig,
): Promise<CloudflareTrafficResult> {
  const accountTag = config.accountTag?.trim();
  const siteTag = config.siteTag?.trim();
  const apiToken = config.apiToken?.trim();
  const hostname = config.hostname?.trim();
  if (!nonEmpty(accountTag) || !nonEmpty(siteTag) || !nonEmpty(apiToken, 500)) {
    return notConfigured();
  }

  const filter: JsonRecord = {
    siteTag,
    datetime_geq: `${range.from}T00:00:00.000Z`,
    datetime_lt: `${dateOnly(addDays(new Date(`${range.to}T00:00:00.000Z`), 1))}T00:00:00.000Z`,
  };
  if (nonEmpty(hostname)) filter.requestHost = hostname;

  const controller = new AbortController();
  const timeoutMs =
    Number.isSafeInteger(config.timeoutMs) && (config.timeoutMs ?? 0) > 0
      ? config.timeoutMs!
      : DEFAULT_TIMEOUT_MS;
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const fetchImpl = config.fetchImpl ?? globalThis.fetch.bind(globalThis);

  try {
    const response = await fetchImpl(CLOUDFLARE_GRAPHQL_ENDPOINT, {
      method: "POST",
      headers: {
        accept: "application/json",
        authorization: `Bearer ${apiToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ query: QUERY, variables: { accountTag, filter } }),
      signal: controller.signal,
    });
    if (!response.ok) return unavailable();

    let body: unknown;
    try {
      body = await response.json();
    } catch {
      return unavailable();
    }
    const root = record(body);
    if (Array.isArray(root?.errors) && root.errors.length > 0) return unavailable();
    const data = record(root?.data);
    const viewer = record(data?.viewer);
    const accounts = viewer?.accounts;
    if (!Array.isArray(accounts) || accounts.length !== 1) return unavailable();
    const account = record(accounts[0]);
    const daily = parseDaily(account?.rumPageloadEventsAdaptiveGroups, range);
    if (!daily) return unavailable();
    const visitors = sumDaily(daily, "visitors");
    const pageviews = sumDaily(daily, "pageviews");
    if (visitors === undefined || pageviews === undefined) return unavailable();
    return { visitors, pageviews, daily, status: "ok" };
  } catch {
    return unavailable();
  } finally {
    clearTimeout(timeout);
  }
}

export function createCloudflareTrafficProvider(
  config: CloudflareTrafficConfig,
): (range: WebsiteAnalyticsRange) => Promise<CloudflareTrafficResult> {
  return (range) => fetchCloudflareTraffic(range, config);
}
