import type {
  CatalogProductDetail,
  CreateCatalogAnalyticsEventRequest,
  WebsiteAnalyticsCommerce,
  WebsiteAnalyticsDailyPoint,
  WebsiteAnalyticsQuery,
  WebsiteAnalyticsResponse,
  WebsiteAnalyticsRange,
  WebsiteAnalyticsSource,
  WebsiteAnalyticsTopProduct,
  WebsiteAnalyticsTraffic,
} from "@publiex/api-contract";
import { ANALYTICS_LIMITS } from "@publiex/api-contract";

import { systemClock, TursoUnavailableError } from "./turso";
import type { SqlRow, TursoClock, TursoExecutor } from "./turso";

export type AnalyticsTrafficProvider = (
  range: WebsiteAnalyticsRange,
) => Promise<WebsiteAnalyticsTraffic>;

export interface AnalyticsProductSnapshot {
  readonly product_slug: string;
  readonly product_name: string;
  readonly category_name: string;
}

export class AnalyticsValidationError extends Error {
  constructor(message = "Los datos de analítica no son válidos.") {
    super(message);
    this.name = "AnalyticsValidationError";
  }
}

/** Hard cap per cart unit for anonymous whatsapp_checkout intents without line items. */
const WHATSAPP_MAX_USD_MINOR_PER_ITEM = 10_000_000;

type AnalyticsPricingProduct = Pick<
  CatalogProductDetail,
  "base_price_minor_usd" | "variants" | "quantity_discounts"
>;

/**
 * Server-trusted amount for public analytics. `add_to_cart` is recomputed from
 * Turso catalog prices; `product_view` is always zero; `whatsapp_checkout` keeps
 * the client total but rejects values above a per-item ceiling until the public
 * payload can include priced lines (TODO/DECISION).
 */
export function resolveTrustedAnalyticsAmount(
  input: CreateCatalogAnalyticsEventRequest,
  product?: AnalyticsPricingProduct,
): number {
  if (input.event_type === "product_view") return 0;

  if (input.event_type === "add_to_cart") {
    if (!product) {
      throw new AnalyticsValidationError("El producto de la métrica no está disponible.");
    }
    const quantity = input.quantity;
    if (typeof quantity !== "number" || !Number.isSafeInteger(quantity) || quantity <= 0) {
      throw new AnalyticsValidationError("La cantidad de la métrica no es válida.");
    }
    let unitPrice = product.base_price_minor_usd;
    if (product.variants.length > 0) {
      if (input.variant_name) {
        const match = product.variants.find((variant) => variant.name === input.variant_name);
        if (!match) {
          throw new AnalyticsValidationError("La variante de la métrica no es válida.");
        }
        unitPrice = match.price_minor_usd;
      } else {
        unitPrice = product.variants[0]?.price_minor_usd ?? product.base_price_minor_usd;
      }
    } else if (input.variant_name) {
      throw new AnalyticsValidationError("La variante de la métrica no es válida.");
    }
    const discount =
      product.quantity_discounts
        .filter((candidate) => candidate.minimum_quantity <= quantity)
        .sort((left, right) => left.minimum_quantity - right.minimum_quantity)
        .at(-1) ?? null;
    const discountedUnit = Math.max(0, unitPrice - (discount?.amount_off_minor_usd ?? 0));
    const total = discountedUnit * quantity;
    if (!Number.isSafeInteger(total) || total > ANALYTICS_LIMITS.max_amount_usd_minor) {
      throw new AnalyticsValidationError("El importe de la métrica no es válido.");
    }
    return total;
  }

  const itemCount = input.item_count;
  if (typeof itemCount !== "number" || !Number.isSafeInteger(itemCount) || itemCount <= 0) {
    throw new AnalyticsValidationError("El conteo de artículos no es válido.");
  }
  const maxAllowed = Math.min(
    ANALYTICS_LIMITS.max_amount_usd_minor,
    itemCount * WHATSAPP_MAX_USD_MINOR_PER_ITEM,
  );
  if (
    typeof input.amount_usd_minor !== "number" ||
    !Number.isSafeInteger(input.amount_usd_minor) ||
    input.amount_usd_minor < 0 ||
    input.amount_usd_minor > maxAllowed
  ) {
    throw new AnalyticsValidationError("El importe de la métrica no es válido.");
  }
  return input.amount_usd_minor;
}

type AnalyticsPayload = Omit<WebsiteAnalyticsResponse, "request_id">;

function safeInteger(value: unknown, maximum = Number.MAX_SAFE_INTEGER): number {
  const number = typeof value === "bigint" ? Number(value) : Number(value);
  if (!Number.isSafeInteger(number) || number < 0 || number > maximum) {
    throw new TursoUnavailableError();
  }
  return number;
}

function text(row: SqlRow, field: string, fallback = ""): string {
  const value = row[field];
  if (value === null || value === undefined) return fallback;
  return String(value);
}

function dateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function dateAtUtc(value: string): Date {
  const date = new Date(value);
  if (Number.isNaN(date.getTime()))
    throw new AnalyticsValidationError("La fecha actual no es válida.");
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date.getTime());
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function rangeFor(
  query: WebsiteAnalyticsQuery,
  nowIso: string,
): {
  readonly from: string;
  readonly to: string;
  readonly startIso: string;
  readonly endExclusiveIso: string;
  readonly days: number;
} {
  const end = dateAtUtc(nowIso);
  const start = addDays(end, -(query.days - 1));
  const endExclusive = addDays(end, 1);
  return {
    from: dateOnly(start),
    to: dateOnly(end),
    startIso: `${dateOnly(start)}T00:00:00.000Z`,
    endExclusiveIso: `${dateOnly(endExclusive)}T00:00:00.000Z`,
    days: query.days,
  };
}

function mapDailyRows(
  rows: readonly SqlRow[],
  range: ReturnType<typeof rangeFor>,
): WebsiteAnalyticsDailyPoint[] {
  const byDate = new Map<string, WebsiteAnalyticsDailyPoint>();
  for (const row of rows) {
    const date = text(row, "date");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || byDate.has(date)) {
      throw new TursoUnavailableError();
    }
    const productViews = safeInteger(row.product_view);
    const point: WebsiteAnalyticsDailyPoint = {
      date,
      add_to_cart: safeInteger(row.add_to_cart),
      whatsapp_checkout: safeInteger(row.whatsapp_checkout),
      amount_usd_minor: safeInteger(row.amount_usd_minor, 100_000_000_000),
    };
    if (productViews > 0) {
      byDate.set(date, { ...point, product_view: productViews });
    } else {
      byDate.set(date, point);
    }
  }

  const start = new Date(`${range.from}T00:00:00.000Z`);
  return Array.from({ length: range.days }, (_, index) => {
    const date = dateOnly(addDays(start, index));
    return (
      byDate.get(date) ?? {
        date,
        add_to_cart: 0,
        whatsapp_checkout: 0,
        amount_usd_minor: 0,
      }
    );
  });
}

function mapTopProducts(rows: readonly SqlRow[]): WebsiteAnalyticsTopProduct[] {
  return rows.map((row) => {
    const productViews = safeInteger(row.product_views);
    const product = {
      product_slug: text(row, "product_slug"),
      product_name: text(row, "product_name", "Producto"),
      add_to_cart: safeInteger(row.add_to_cart),
      units_added: safeInteger(row.units_added),
    };
    return productViews > 0 ? { ...product, product_views: productViews } : product;
  });
}

function mapSources(rows: readonly SqlRow[]): WebsiteAnalyticsSource[] {
  return rows.map((row) => {
    const productViews = safeInteger(row.product_view);
    const source = {
      source: text(row, "source", "unknown"),
      add_to_cart: safeInteger(row.add_to_cart),
      whatsapp_checkout: safeInteger(row.whatsapp_checkout),
    };
    return productViews > 0 ? { ...source, product_view: productViews } : source;
  });
}

export class AnalyticsRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock = systemClock,
  ) {}

  async recordEvent(
    input: CreateCatalogAnalyticsEventRequest,
    snapshot?: AnalyticsProductSnapshot,
    product?: AnalyticsPricingProduct,
  ): Promise<void> {
    const isProductEvent =
      input.event_type === "product_view" || input.event_type === "add_to_cart";
    if (isProductEvent && !snapshot) {
      throw new AnalyticsValidationError("El producto de la métrica no está disponible.");
    }
    const amountUsdMinor = resolveTrustedAnalyticsAmount(input, product);
    const isAddToCart = input.event_type === "add_to_cart";
    await this.executor.execute(
      `INSERT OR IGNORE INTO analytics_events
       (id, occurred_at, event_type, product_slug, product_name, category_name,
        source, variant_name, quantity, item_count, amount_usd_minor)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.event_id,
        this.clock.nowIso(),
        input.event_type,
        isProductEvent ? snapshot?.product_slug : null,
        isProductEvent ? snapshot?.product_name : null,
        isProductEvent ? snapshot?.category_name : null,
        input.source ?? "catalog",
        isAddToCart ? (input.variant_name ?? null) : null,
        isAddToCart ? (input.quantity ?? null) : null,
        isAddToCart
          ? null
          : input.event_type === "whatsapp_checkout"
            ? (input.item_count ?? null)
            : null,
        amountUsdMinor,
      ],
    );
  }

  async get(
    query: WebsiteAnalyticsQuery,
    trafficProvider?: AnalyticsTrafficProvider,
  ): Promise<AnalyticsPayload> {
    const range = rangeFor(query, this.clock.nowIso());
    const trafficPromise: Promise<WebsiteAnalyticsTraffic> = trafficProvider
      ? trafficProvider(range).catch(() => ({
          visitors: null,
          pageviews: null,
          daily: [],
          status: "unavailable" as const,
        }))
      : Promise.resolve({
          visitors: null,
          pageviews: null,
          daily: [],
          status: "not_configured" as const,
        });
    const [dailyResult, totalsResult, topProductsResult, sourcesResult, traffic] =
      await Promise.all([
        this.executor.execute(
          `SELECT substr(occurred_at, 1, 10) AS date,
                SUM(CASE WHEN event_type = 'product_view' THEN 1 ELSE 0 END) AS product_view,
                SUM(CASE WHEN event_type = 'add_to_cart' THEN 1 ELSE 0 END) AS add_to_cart,
                SUM(CASE WHEN event_type = 'whatsapp_checkout' THEN 1 ELSE 0 END) AS whatsapp_checkout,
                COALESCE(SUM(CASE WHEN event_type = 'whatsapp_checkout' THEN amount_usd_minor ELSE 0 END), 0) AS amount_usd_minor
           FROM analytics_events
          WHERE occurred_at >= ? AND occurred_at < ?
          GROUP BY date
          ORDER BY date ASC`,
          [range.startIso, range.endExclusiveIso],
        ),
        this.executor.execute(
          `SELECT
            COALESCE(SUM(CASE WHEN event_type = 'product_view' THEN 1 ELSE 0 END), 0) AS product_view_events,
            COALESCE(SUM(CASE WHEN event_type = 'add_to_cart' THEN 1 ELSE 0 END), 0) AS add_to_cart_events,
            COALESCE(SUM(CASE WHEN event_type = 'add_to_cart' THEN quantity ELSE 0 END), 0) AS units_added,
            COALESCE(SUM(CASE WHEN event_type = 'whatsapp_checkout' THEN 1 ELSE 0 END), 0) AS whatsapp_intents,
            COALESCE(SUM(CASE WHEN event_type = 'whatsapp_checkout' THEN amount_usd_minor ELSE 0 END), 0) AS potential_value_usd_minor
           FROM analytics_events
          WHERE occurred_at >= ? AND occurred_at < ?`,
          [range.startIso, range.endExclusiveIso],
        ),
        this.executor.execute(
          `SELECT product_slug, MAX(product_name) AS product_name,
                SUM(CASE WHEN event_type = 'product_view' THEN 1 ELSE 0 END) AS product_views,
                SUM(CASE WHEN event_type = 'add_to_cart' THEN 1 ELSE 0 END) AS add_to_cart,
                COALESCE(SUM(quantity), 0) AS units_added
           FROM analytics_events
          WHERE event_type IN ('product_view', 'add_to_cart')
            AND product_slug IS NOT NULL
            AND occurred_at >= ? AND occurred_at < ?
          GROUP BY product_slug
          ORDER BY units_added DESC, add_to_cart DESC, product_slug ASC
          LIMIT 10`,
          [range.startIso, range.endExclusiveIso],
        ),
        this.executor.execute(
          `SELECT COALESCE(source, 'unknown') AS source,
                SUM(CASE WHEN event_type = 'product_view' THEN 1 ELSE 0 END) AS product_view,
                SUM(CASE WHEN event_type = 'add_to_cart' THEN 1 ELSE 0 END) AS add_to_cart,
                SUM(CASE WHEN event_type = 'whatsapp_checkout' THEN 1 ELSE 0 END) AS whatsapp_checkout
           FROM analytics_events
          WHERE occurred_at >= ? AND occurred_at < ?
          GROUP BY source
          ORDER BY (product_view + add_to_cart + whatsapp_checkout) DESC, source ASC
          LIMIT 20`,
          [range.startIso, range.endExclusiveIso],
        ),
        trafficPromise,
      ]);

    const totals = totalsResult.rows[0] ?? {};
    const productViewEvents = safeInteger(totals.product_view_events);
    const commerceBase = {
      add_to_cart_events: safeInteger(totals.add_to_cart_events),
      units_added: safeInteger(totals.units_added),
      whatsapp_intents: safeInteger(totals.whatsapp_intents),
      potential_value_usd_minor: safeInteger(totals.potential_value_usd_minor, 100_000_000_000),
      daily: mapDailyRows(dailyResult.rows, range),
      top_products: mapTopProducts(topProductsResult.rows),
      sources: mapSources(sourcesResult.rows),
    };
    const commerce: WebsiteAnalyticsCommerce =
      productViewEvents > 0
        ? { ...commerceBase, product_view_events: productViewEvents }
        : commerceBase;

    return {
      range: { from: range.from, to: range.to, days: range.days },
      traffic,
      commerce,
      warnings:
        traffic.status === "not_configured"
          ? ["Las visitas y el rendimiento se habilitarán al conectar Cloudflare Web Analytics."]
          : traffic.status === "unavailable"
            ? ["Cloudflare Web Analytics no está disponible; se muestran los eventos comerciales."]
            : [],
    };
  }
}
