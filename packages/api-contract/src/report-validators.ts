export type ReportKind = "sales" | "products" | "customers" | "payments";

export interface ReportQuery {
  readonly report: ReportKind;
  /** Inclusive ISO calendar date. */
  readonly from: string;
  /** Inclusive ISO calendar date. */
  readonly to: string;
  readonly category_id?: string;
  readonly compare?: readonly string[];
  readonly payment_method_codes?: readonly string[];
}

export interface ReportPeriod {
  readonly from: string;
  readonly to: string;
  readonly label: string;
}

export interface ReportFilters {
  readonly category_id: string | null;
  readonly payment_method_codes?: readonly string[];
}

export interface SalesReportKpis {
  readonly total_sold_minor: number;
  readonly total_collected_minor: number;
  readonly total_pending_minor: number;
  readonly order_count: number;
}

export interface SalesReportSeriesPoint {
  readonly key: string;
  readonly label: string;
  readonly value_minor: number;
  readonly order_count: number;
}

export interface SalesReportRow {
  readonly key: string;
  readonly label: string;
  readonly sold_minor: number;
  readonly collected_minor: number;
  readonly pending_minor: number;
  readonly order_count: number;
}

export interface SalesReportComparison {
  readonly key: string;
  readonly label: string;
  readonly total_sold_minor: number;
  readonly difference_minor: number;
  /** Percentage difference in basis points; avoids floating-point money. */
  readonly difference_percent_basis_points: number;
}

export interface SalesReportResponse {
  readonly report: "sales";
  readonly period: ReportPeriod;
  readonly filters: ReportFilters;
  readonly kpis: SalesReportKpis;
  readonly series: readonly SalesReportSeriesPoint[];
  readonly rows: readonly SalesReportRow[];
  readonly comparisons: readonly SalesReportComparison[];
  readonly request_id: string;
}

export interface ProductsReportKpis {
  readonly product_count: number;
  readonly unit_count: number;
  readonly revenue_minor: number;
}

export interface ProductsReportRow {
  readonly product_id: string | null;
  readonly product_name: string;
  readonly category_name: string;
  readonly unit_count: number;
  readonly revenue_minor: number;
  readonly quantity_discount_uses: number;
}

export interface ProductsReportResponse {
  readonly report: "products";
  readonly period: ReportPeriod;
  readonly filters: ReportFilters;
  readonly kpis: ProductsReportKpis;
  readonly rows: readonly ProductsReportRow[];
  readonly request_id: string;
}

export interface CustomersReportKpis {
  readonly customer_count: number;
  readonly new_customer_count: number;
  readonly inactive_customer_count: number;
  readonly balance_minor: number;
}

export interface CustomersReportRow {
  readonly customer_id: string;
  readonly customer_name: string;
  readonly spent_minor: number;
  readonly order_count: number;
  readonly unit_count: number;
  readonly balance_minor: number;
  readonly last_order_date: string | null;
  readonly is_new: boolean;
  readonly is_inactive: boolean;
}

export interface CustomersReportResponse {
  readonly report: "customers";
  readonly period: ReportPeriod;
  readonly filters: ReportFilters;
  readonly kpis: CustomersReportKpis;
  readonly rows: readonly CustomersReportRow[];
  readonly request_id: string;
}

export type ReportPaymentCurrency = "USD" | "VES";

export interface PaymentsReportKpis {
  readonly payment_count: number;
  readonly usd_minor: number;
  readonly ves_minor: number;
}

export interface PaymentsReportRow {
  readonly method_code: string | null;
  readonly method_label: string;
  readonly currency: ReportPaymentCurrency;
  readonly amount_minor: number;
  readonly payment_count: number;
}

export interface PaymentsReportResponse {
  readonly report: "payments";
  readonly period: ReportPeriod;
  readonly filters: ReportFilters;
  readonly kpis: PaymentsReportKpis;
  readonly rows: readonly PaymentsReportRow[];
  readonly request_id: string;
}

export type ReportResponse =
  SalesReportResponse | ProductsReportResponse | CustomersReportResponse | PaymentsReportResponse;

export const REPORTS_ENDPOINT = "/api/v1/reports" as const;

const REPORT_KINDS = new Set<ReportKind>(["sales", "products", "customers", "payments"]);
const QUERY_KEYS = [
  "report",
  "from",
  "to",
  "category_id",
  "compare",
  "payment_method_codes",
] as const;

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const allowed = new Set(keys);
  const actual = Object.keys(value);
  return actual.length === keys.length && actual.every((key) => allowed.has(key));
}

function boundedString(value: unknown, max: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= max;
}

function safeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value);
}

function safeNonNegativeInteger(value: unknown): value is number {
  return safeInteger(value) && value >= 0;
}

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isMonth(value: string): boolean {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return false;
  const year = Number(value.slice(0, 4));
  return year >= 2000 && year <= 2100;
}

function daysBetweenInclusive(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00.000Z`);
  const end = Date.parse(`${to}T00:00:00.000Z`);
  return Math.floor((end - start) / 86_400_000) + 1;
}

export function parseReportQuery(params: URLSearchParams): ReportQuery | undefined {
  const keys = [...params.keys()];
  const allowedKeys = new Set<string>(QUERY_KEYS);
  if (
    keys.some((key) => !allowedKeys.has(key)) ||
    keys.some((key) => keys.filter((candidate) => candidate === key).length > 1)
  ) {
    return undefined;
  }

  const report = params.get("report");
  const from = params.get("from");
  const to = params.get("to");
  if (
    report === null ||
    !REPORT_KINDS.has(report as ReportKind) ||
    from === null ||
    to === null ||
    !isIsoDate(from) ||
    !isIsoDate(to) ||
    from > to ||
    daysBetweenInclusive(from, to) > 366
  ) {
    return undefined;
  }

  const categoryId = params.get("category_id");
  if (categoryId !== null && !/^[A-Za-z0-9_-]{1,120}$/.test(categoryId)) return undefined;

  const compareValue = params.get("compare");
  let compare: string[] | undefined;
  if (compareValue !== null) {
    const values = compareValue.split(",");
    if (
      values.length === 0 ||
      values.length > 3 ||
      values.some((value) => !isMonth(value)) ||
      new Set(values).size !== values.length
    ) {
      return undefined;
    }
    compare = values;
  }

  const paymentMethodValue = params.get("payment_method_codes");
  let paymentMethodCodes: string[] | undefined;
  if (paymentMethodValue !== null) {
    if (report !== "payments") return undefined;
    const values = paymentMethodValue.split(",").map((value) => value.trim());
    if (
      values.length === 0 ||
      values.length > 20 ||
      values.some((value) => !/^[A-Za-z0-9_-]{1,80}$/.test(value)) ||
      new Set(values).size !== values.length
    ) {
      return undefined;
    }
    paymentMethodCodes = values;
  }

  return {
    report: report as ReportKind,
    from,
    to,
    ...(categoryId === null ? {} : { category_id: categoryId }),
    ...(compare ? { compare } : {}),
    ...(paymentMethodCodes ? { payment_method_codes: paymentMethodCodes } : {}),
  };
}

function isReportPeriod(value: unknown): value is ReportPeriod {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["from", "to", "label"]) &&
    typeof candidate.from === "string" &&
    typeof candidate.to === "string" &&
    isIsoDate(candidate.from) &&
    isIsoDate(candidate.to) &&
    candidate.from <= candidate.to &&
    boundedString(candidate.label, 80)
  );
}

function isReportFilters(value: unknown): value is ReportFilters {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  const validCategory =
    candidate.category_id === null ||
    (typeof candidate.category_id === "string" &&
      /^[A-Za-z0-9_-]{1,120}$/.test(candidate.category_id));
  if (!validCategory) return false;
  if (hasOnlyKeys(candidate, ["category_id"])) return true;
  return (
    hasOnlyKeys(candidate, ["category_id", "payment_method_codes"]) &&
    Array.isArray(candidate.payment_method_codes) &&
    candidate.payment_method_codes.length <= 20 &&
    candidate.payment_method_codes.every(
      (code) => typeof code === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(code),
    ) &&
    new Set(candidate.payment_method_codes).size === candidate.payment_method_codes.length
  );
}

function isSalesRow(value: unknown): value is SalesReportRow {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "key",
      "label",
      "sold_minor",
      "collected_minor",
      "pending_minor",
      "order_count",
    ]) &&
    boundedString(candidate.key, 80) &&
    boundedString(candidate.label, 120) &&
    safeNonNegativeInteger(candidate.sold_minor) &&
    safeNonNegativeInteger(candidate.collected_minor) &&
    safeNonNegativeInteger(candidate.pending_minor) &&
    safeNonNegativeInteger(candidate.order_count)
  );
}

function isSalesSeriesPoint(value: unknown): value is SalesReportSeriesPoint {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["key", "label", "value_minor", "order_count"]) &&
    boundedString(candidate.key, 80) &&
    boundedString(candidate.label, 120) &&
    safeNonNegativeInteger(candidate.value_minor) &&
    safeNonNegativeInteger(candidate.order_count)
  );
}

function isSalesComparison(value: unknown): value is SalesReportComparison {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "key",
      "label",
      "total_sold_minor",
      "difference_minor",
      "difference_percent_basis_points",
    ]) &&
    typeof candidate.key === "string" &&
    isMonth(candidate.key) &&
    boundedString(candidate.label, 80) &&
    safeNonNegativeInteger(candidate.total_sold_minor) &&
    safeInteger(candidate.difference_minor) &&
    safeInteger(candidate.difference_percent_basis_points)
  );
}

function isSalesResponse(value: unknown): value is SalesReportResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  const kpis = candidate.kpis as Record<string, unknown>;
  return (
    candidate.report === "sales" &&
    isReportPeriod(candidate.period) &&
    isReportFilters(candidate.filters) &&
    !!kpis &&
    hasOnlyKeys(kpis, [
      "total_sold_minor",
      "total_collected_minor",
      "total_pending_minor",
      "order_count",
    ]) &&
    safeNonNegativeInteger(kpis.total_sold_minor) &&
    safeNonNegativeInteger(kpis.total_collected_minor) &&
    safeNonNegativeInteger(kpis.total_pending_minor) &&
    safeNonNegativeInteger(kpis.order_count) &&
    Array.isArray(candidate.series) &&
    candidate.series.length <= 366 &&
    candidate.series.every(isSalesSeriesPoint) &&
    Array.isArray(candidate.rows) &&
    candidate.rows.length <= 366 &&
    candidate.rows.every(isSalesRow) &&
    Array.isArray(candidate.comparisons) &&
    candidate.comparisons.length <= 3 &&
    candidate.comparisons.every(isSalesComparison)
  );
}

function isProductsRow(value: unknown): value is ProductsReportRow {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "product_id",
      "product_name",
      "category_name",
      "unit_count",
      "revenue_minor",
      "quantity_discount_uses",
    ]) &&
    (candidate.product_id === null || boundedString(candidate.product_id, 120)) &&
    boundedString(candidate.product_name, 300) &&
    boundedString(candidate.category_name, 200) &&
    safeNonNegativeInteger(candidate.unit_count) &&
    safeNonNegativeInteger(candidate.revenue_minor) &&
    safeNonNegativeInteger(candidate.quantity_discount_uses)
  );
}

function isProductsResponse(value: unknown): value is ProductsReportResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  const kpis = candidate.kpis as Record<string, unknown>;
  return (
    candidate.report === "products" &&
    isReportPeriod(candidate.period) &&
    isReportFilters(candidate.filters) &&
    !!kpis &&
    hasOnlyKeys(kpis, ["product_count", "unit_count", "revenue_minor"]) &&
    safeNonNegativeInteger(kpis.product_count) &&
    safeNonNegativeInteger(kpis.unit_count) &&
    safeNonNegativeInteger(kpis.revenue_minor) &&
    Array.isArray(candidate.rows) &&
    candidate.rows.length <= 100 &&
    candidate.rows.every(isProductsRow)
  );
}

function isCustomersRow(value: unknown): value is CustomersReportRow {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "customer_id",
      "customer_name",
      "spent_minor",
      "order_count",
      "unit_count",
      "balance_minor",
      "last_order_date",
      "is_new",
      "is_inactive",
    ]) &&
    boundedString(candidate.customer_id, 120) &&
    boundedString(candidate.customer_name, 300) &&
    safeNonNegativeInteger(candidate.spent_minor) &&
    safeNonNegativeInteger(candidate.order_count) &&
    safeNonNegativeInteger(candidate.unit_count) &&
    safeNonNegativeInteger(candidate.balance_minor) &&
    (candidate.last_order_date === null || isIsoDate(String(candidate.last_order_date))) &&
    typeof candidate.is_new === "boolean" &&
    typeof candidate.is_inactive === "boolean"
  );
}

function isCustomersResponse(value: unknown): value is CustomersReportResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  const kpis = candidate.kpis as Record<string, unknown>;
  return (
    candidate.report === "customers" &&
    isReportPeriod(candidate.period) &&
    isReportFilters(candidate.filters) &&
    !!kpis &&
    hasOnlyKeys(kpis, [
      "customer_count",
      "new_customer_count",
      "inactive_customer_count",
      "balance_minor",
    ]) &&
    safeNonNegativeInteger(kpis.customer_count) &&
    safeNonNegativeInteger(kpis.new_customer_count) &&
    safeNonNegativeInteger(kpis.inactive_customer_count) &&
    safeNonNegativeInteger(kpis.balance_minor) &&
    Array.isArray(candidate.rows) &&
    candidate.rows.length <= 100 &&
    candidate.rows.every(isCustomersRow)
  );
}

function isPaymentsRow(value: unknown): value is PaymentsReportRow {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, [
      "method_code",
      "method_label",
      "currency",
      "amount_minor",
      "payment_count",
    ]) &&
    (candidate.method_code === null || boundedString(candidate.method_code, 80)) &&
    boundedString(candidate.method_label, 200) &&
    (candidate.currency === "USD" || candidate.currency === "VES") &&
    safeNonNegativeInteger(candidate.amount_minor) &&
    safeNonNegativeInteger(candidate.payment_count)
  );
}

function isPaymentsResponse(value: unknown): value is PaymentsReportResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  const kpis = candidate.kpis as Record<string, unknown>;
  return (
    candidate.report === "payments" &&
    isReportPeriod(candidate.period) &&
    isReportFilters(candidate.filters) &&
    !!kpis &&
    hasOnlyKeys(kpis, ["payment_count", "usd_minor", "ves_minor"]) &&
    safeNonNegativeInteger(kpis.payment_count) &&
    safeNonNegativeInteger(kpis.usd_minor) &&
    safeNonNegativeInteger(kpis.ves_minor) &&
    Array.isArray(candidate.rows) &&
    candidate.rows.length <= 100 &&
    candidate.rows.every(isPaymentsRow)
  );
}

export function isReportResponse(value: unknown): value is ReportResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  if (!boundedString(candidate.request_id, 200)) return false;
  if (candidate.report === "sales") {
    return (
      hasOnlyKeys(candidate, [
        "report",
        "period",
        "filters",
        "kpis",
        "series",
        "rows",
        "comparisons",
        "request_id",
      ]) && isSalesResponse(candidate)
    );
  }
  if (candidate.report === "products") {
    return (
      hasOnlyKeys(candidate, ["report", "period", "filters", "kpis", "rows", "request_id"]) &&
      isProductsResponse(candidate)
    );
  }
  if (candidate.report === "customers") {
    return (
      hasOnlyKeys(candidate, ["report", "period", "filters", "kpis", "rows", "request_id"]) &&
      isCustomersResponse(candidate)
    );
  }
  if (candidate.report === "payments") {
    return (
      hasOnlyKeys(candidate, ["report", "period", "filters", "kpis", "rows", "request_id"]) &&
      isPaymentsResponse(candidate)
    );
  }
  return false;
}
