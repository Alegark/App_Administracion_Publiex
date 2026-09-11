export type DashboardAttentionKey =
  "done-undelivered" | "outstanding-balances" | "stale-quotes" | "inactive-customers";

export type DashboardAttentionAction = "Ver" | "Revisar";
export type DashboardAttentionTarget = "Pedidos" | "Clientes" | "Cotizaciones";

export interface DashboardPeriod {
  readonly key: string;
  readonly label: string;
  readonly days: number;
}

export interface DashboardMetrics {
  readonly sales_minor: number;
  readonly receivable_minor: number;
  readonly pending_orders: number;
  readonly ready_orders: number;
}

export interface DashboardDailySale {
  readonly day: number;
  readonly sales_minor: number;
  readonly order_count: number;
}

export interface DashboardPendingOrder {
  readonly document_number: string;
  readonly customer_name: string | null;
  readonly item_count: number;
  readonly total_minor: number;
  readonly paid_minor: number;
  readonly balance_minor: number;
  readonly cut_requested: boolean;
  readonly status: "pending";
}

export type DashboardActivityKind =
  "order_created" | "order_status_changed" | "payment_recorded" | "quote_converted";

export interface DashboardActivity {
  readonly kind: DashboardActivityKind;
  readonly document_number: string;
  readonly amount_minor: number | null;
  readonly occurred_at: string;
}

export interface DashboardAttentionItem {
  readonly key: DashboardAttentionKey;
  readonly count: number;
  readonly action: DashboardAttentionAction;
  readonly target: DashboardAttentionTarget;
}

export interface DashboardOpportunity {
  readonly key: "inactive-customers";
  readonly count: number;
  readonly target: "Clientes";
}

export interface DashboardResponse {
  readonly period: DashboardPeriod;
  readonly metrics: DashboardMetrics;
  readonly daily_sales: readonly DashboardDailySale[];
  readonly pending_orders: readonly DashboardPendingOrder[];
  readonly attention: readonly DashboardAttentionItem[];
  readonly activity: readonly DashboardActivity[];
  readonly opportunities: readonly DashboardOpportunity[];
  readonly request_id: string;
}

export interface DashboardQuery {
  readonly month?: string;
}

const DASHBOARD_ATTENTION_KEYS = new Set<DashboardAttentionKey>([
  "done-undelivered",
  "outstanding-balances",
  "stale-quotes",
  "inactive-customers",
]);

const DASHBOARD_ACTIVITY_KINDS = new Set<DashboardActivityKind>([
  "order_created",
  "order_status_changed",
  "payment_recorded",
  "quote_converted",
]);

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const allowed = new Set(keys);
  return (
    Object.keys(value).every((key) => allowed.has(key)) && Object.keys(value).length === keys.length
  );
}

function boundedString(value: unknown, max: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= max;
}

function safeNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isDashboardPeriod(value: unknown): value is DashboardPeriod {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["key", "label", "days"]) &&
    typeof candidate.key === "string" &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(candidate.key) &&
    boundedString(candidate.label, 80) &&
    safeNonNegativeInteger(candidate.days) &&
    candidate.days >= 28 &&
    candidate.days <= 31
  );
}

function isDashboardMetrics(value: unknown): value is DashboardMetrics {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["sales_minor", "receivable_minor", "pending_orders", "ready_orders"]) &&
    safeNonNegativeInteger(candidate.sales_minor) &&
    safeNonNegativeInteger(candidate.receivable_minor) &&
    safeNonNegativeInteger(candidate.pending_orders) &&
    safeNonNegativeInteger(candidate.ready_orders)
  );
}

function isDashboardDailySale(value: unknown): value is DashboardDailySale {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["day", "sales_minor", "order_count"]) &&
    safeNonNegativeInteger(candidate.day) &&
    safeNonNegativeInteger(candidate.sales_minor) &&
    safeNonNegativeInteger(candidate.order_count)
  );
}

function isDashboardPendingOrder(value: unknown): value is DashboardPendingOrder {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "document_number",
      "customer_name",
      "item_count",
      "total_minor",
      "paid_minor",
      "balance_minor",
      "cut_requested",
      "status",
    ]) &&
    boundedString(candidate.document_number, 120) &&
    (candidate.customer_name === null || boundedString(candidate.customer_name, 300)) &&
    safeNonNegativeInteger(candidate.item_count) &&
    candidate.item_count > 0 &&
    safeNonNegativeInteger(candidate.total_minor) &&
    safeNonNegativeInteger(candidate.paid_minor) &&
    safeNonNegativeInteger(candidate.balance_minor) &&
    candidate.paid_minor <= candidate.total_minor &&
    candidate.balance_minor === candidate.total_minor - candidate.paid_minor &&
    typeof candidate.cut_requested === "boolean" &&
    candidate.status === "pending"
  );
}

function isDashboardAttention(value: unknown): value is DashboardAttentionItem {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["key", "count", "action", "target"]) &&
    typeof candidate.key === "string" &&
    DASHBOARD_ATTENTION_KEYS.has(candidate.key as DashboardAttentionKey) &&
    safeNonNegativeInteger(candidate.count) &&
    candidate.count > 0 &&
    (candidate.action === "Ver" || candidate.action === "Revisar") &&
    (candidate.target === "Pedidos" ||
      candidate.target === "Clientes" ||
      candidate.target === "Cotizaciones")
  );
}

function isDashboardActivity(value: unknown): value is DashboardActivity {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["kind", "document_number", "amount_minor", "occurred_at"]) &&
    typeof candidate.kind === "string" &&
    DASHBOARD_ACTIVITY_KINDS.has(candidate.kind as DashboardActivityKind) &&
    boundedString(candidate.document_number, 120) &&
    (candidate.amount_minor === null || safeNonNegativeInteger(candidate.amount_minor)) &&
    boundedString(candidate.occurred_at, 80)
  );
}

function isDashboardOpportunity(value: unknown): value is DashboardOpportunity {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["key", "count", "target"]) &&
    candidate.key === "inactive-customers" &&
    safeNonNegativeInteger(candidate.count) &&
    candidate.count > 0 &&
    candidate.target === "Clientes"
  );
}

export function isDashboardResponse(value: unknown): value is DashboardResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  if (
    !hasOnlyKeys(candidate, [
      "period",
      "metrics",
      "daily_sales",
      "pending_orders",
      "attention",
      "activity",
      "opportunities",
      "request_id",
    ]) ||
    !isDashboardPeriod(candidate.period) ||
    !isDashboardMetrics(candidate.metrics) ||
    !boundedString(candidate.request_id, 200) ||
    !Array.isArray(candidate.daily_sales) ||
    !Array.isArray(candidate.pending_orders) ||
    !Array.isArray(candidate.attention) ||
    !Array.isArray(candidate.activity) ||
    !Array.isArray(candidate.opportunities)
  ) {
    return false;
  }

  const period = candidate.period as DashboardPeriod;
  const dailySales = candidate.daily_sales as unknown[];
  return (
    dailySales.length === period.days &&
    dailySales.every((entry, index) => {
      return isDashboardDailySale(entry) && entry.day === index + 1;
    }) &&
    (candidate.pending_orders as unknown[]).length <= 100 &&
    (candidate.pending_orders as unknown[]).every(isDashboardPendingOrder) &&
    (candidate.attention as unknown[]).length <= 10 &&
    (candidate.attention as unknown[]).every(isDashboardAttention) &&
    (candidate.activity as unknown[]).length <= 20 &&
    (candidate.activity as unknown[]).every(isDashboardActivity) &&
    (candidate.opportunities as unknown[]).length <= 10 &&
    (candidate.opportunities as unknown[]).every(isDashboardOpportunity)
  );
}

export function parseDashboardQuery(params: URLSearchParams): DashboardQuery | undefined {
  const keys = [...params.keys()];
  if (keys.some((key) => key !== "month") || keys.filter((key) => key === "month").length > 1) {
    return undefined;
  }

  const rawMonth = params.get("month");
  if (rawMonth === null) return {};
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(rawMonth)) return undefined;
  const year = Number(rawMonth.slice(0, 4));
  if (year < 2000 || year > 2100) return undefined;
  return { month: rawMonth };
}
