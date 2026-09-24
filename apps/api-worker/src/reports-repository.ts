import type {
  CustomersReportResponse,
  PaymentsReportResponse,
  ProductsReportResponse,
  ReportPaymentCurrency,
  ReportQuery,
  SalesReportResponse,
} from "@publiex/api-contract";

import { TursoUnavailableError } from "./turso";
import type { SqlRow, TursoExecutor } from "./turso";

type ReportPayload =
  | Omit<SalesReportResponse, "request_id">
  | Omit<ProductsReportResponse, "request_id">
  | Omit<CustomersReportResponse, "request_id">
  | Omit<PaymentsReportResponse, "request_id">;

const MONTH_LABELS = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
] as const;

const MONTH_SHORT_LABELS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
] as const;

export class ReportValidationError extends Error {
  constructor(message = "El periodo del informe no es valido.") {
    super(message);
    this.name = "ReportValidationError";
  }
}

function safeInteger(value: unknown, allowNegative = false): number {
  const number = typeof value === "bigint" ? Number(value) : Number(value);
  if (!Number.isSafeInteger(number) || (!allowNegative && number < 0)) {
    throw new TursoUnavailableError();
  }
  return number;
}

function rowNumber(row: SqlRow, field: string): number {
  return safeInteger(row[field]);
}

function rowText(row: SqlRow, field: string, required = true): string {
  const value = row[field];
  if (value === null || value === undefined) {
    if (required) throw new TursoUnavailableError();
    return "";
  }
  const text = String(value).trim();
  if (required && text.length === 0) throw new TursoUnavailableError();
  return text;
}

function rowNullableText(row: SqlRow, field: string): string | null {
  const value = row[field];
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text.length > 0 ? text : null;
}

function rowBoolean(row: SqlRow, field: string): boolean {
  const value = rowNumber(row, field);
  if (value !== 0 && value !== 1) throw new TursoUnavailableError();
  return value === 1;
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

function validateQuery(query: ReportQuery): void {
  if (!isIsoDate(query.from) || !isIsoDate(query.to) || query.from > query.to) {
    throw new ReportValidationError();
  }
  const from = Date.parse(`${query.from}T00:00:00.000Z`);
  const to = Date.parse(`${query.to}T00:00:00.000Z`);
  const days = Math.floor((to - from) / 86_400_000) + 1;
  if (days > 366)
    throw new ReportValidationError("El rango del informe no puede superar 366 dias.");
  if (query.category_id !== undefined && !/^[A-Za-z0-9_-]{1,120}$/.test(query.category_id)) {
    throw new ReportValidationError("La categoria del informe no es valida.");
  }
  if (query.payment_method_codes !== undefined) {
    if (
      query.report !== "payments" ||
      query.payment_method_codes.length === 0 ||
      query.payment_method_codes.length > 20 ||
      query.payment_method_codes.some((code) => !/^[A-Za-z0-9_-]{1,80}$/.test(code)) ||
      new Set(query.payment_method_codes).size !== query.payment_method_codes.length
    ) {
      throw new ReportValidationError("Los metodos de pago del informe no son validos.");
    }
  }
  if (
    query.compare &&
    (query.compare.length > 3 || query.compare.some((month) => !isMonth(month)))
  ) {
    throw new ReportValidationError("Las comparaciones del informe no son validas.");
  }
}

function nextDate(date: string): string {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + 1);
  return value.toISOString().slice(0, 10);
}

function dateStart(date: string): string {
  return `${date}T00:00:00.000Z`;
}

function monthRange(month: string): { readonly from: string; readonly to: string } {
  if (!isMonth(month)) throw new ReportValidationError("El mes de comparacion no es valido.");
  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5, 7));
  const to = new Date(Date.UTC(year, monthNumber, 1)).toISOString().slice(0, 10);
  return { from: `${month}-01`, to };
}

function monthLabel(month: string): string {
  return `${MONTH_LABELS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
}

function periodLabel(from: string, to: string): string {
  if (from.slice(0, 7) === to.slice(0, 7)) return monthLabel(from.slice(0, 7));
  return `${from} - ${to}`;
}

function dayLabel(date: string): string {
  const monthIndex = Number(date.slice(5, 7)) - 1;
  return `${Number(date.slice(8, 10))} ${MONTH_SHORT_LABELS[monthIndex]}`;
}

function subtractMonths(date: string, months: number): string {
  const current = new Date(`${date}T00:00:00.000Z`);
  const originalDay = current.getUTCDate();
  const targetMonth = current.getUTCMonth() - months;
  const lastDay = new Date(Date.UTC(current.getUTCFullYear(), targetMonth + 1, 0)).getUTCDate();
  current.setUTCDate(1);
  current.setUTCMonth(targetMonth);
  current.setUTCDate(Math.min(originalDay, lastDay));
  return current.toISOString().slice(0, 10);
}

function mapSalesRows(rows: readonly SqlRow[]) {
  return rows.map((row) => {
    const key = rowText(row, "key");
    if (!isIsoDate(key)) throw new TursoUnavailableError();
    const sold = rowNumber(row, "sold_minor");
    const collected = rowNumber(row, "collected_minor");
    const pending = rowNumber(row, "pending_minor");
    if (collected + pending !== sold) throw new TursoUnavailableError();
    return {
      key,
      label: dayLabel(key),
      sold_minor: sold,
      collected_minor: collected,
      pending_minor: pending,
      order_count: rowNumber(row, "order_count"),
    };
  });
}

export class ReportsRepository {
  constructor(private readonly executor: TursoExecutor) {}

  async get(query: ReportQuery): Promise<ReportPayload> {
    validateQuery(query);
    switch (query.report) {
      case "sales":
        return this.sales(query);
      case "products":
        return this.products(query);
      case "customers":
        return this.customers(query);
      case "payments":
        return this.payments(query);
      default:
        throw new ReportValidationError("El tipo de informe no es valido.");
    }
  }

  private async sales(query: ReportQuery): Promise<Omit<SalesReportResponse, "request_id">> {
    const endExclusive = nextDate(query.to);
    const result = await this.executor.execute(
      `SELECT o.business_date AS key,
              COALESCE(SUM(o.total_minor), 0) AS sold_minor,
              COALESCE(SUM(o.paid_minor), 0) AS collected_minor,
              COALESCE(SUM(o.balance_minor), 0) AS pending_minor,
              COUNT(*) AS order_count
       FROM orders o
       WHERE o.business_date >= ? AND o.business_date < ?
       GROUP BY o.business_date
       ORDER BY o.business_date ASC
       LIMIT 366`,
      [query.from, endExclusive],
    );
    const rows = mapSalesRows(result.rows);
    const kpis = rows.reduce(
      (totals, row) => ({
        total_sold_minor: totals.total_sold_minor + row.sold_minor,
        total_collected_minor: totals.total_collected_minor + row.collected_minor,
        total_pending_minor: totals.total_pending_minor + row.pending_minor,
        order_count: totals.order_count + row.order_count,
      }),
      {
        total_sold_minor: 0,
        total_collected_minor: 0,
        total_pending_minor: 0,
        order_count: 0,
      },
    );

    const comparisons = [];
    for (const month of query.compare ?? []) {
      const range = monthRange(month);
      const comparisonResult = await this.executor.execute(
        `SELECT COALESCE(SUM(total_minor), 0) AS total_sold_minor
         FROM orders
         WHERE business_date >= ? AND business_date < ?`,
        [range.from, range.to],
      );
      const total = comparisonResult.rows[0]
        ? rowNumber(comparisonResult.rows[0], "total_sold_minor")
        : 0;
      const difference = kpis.total_sold_minor - total;
      const differencePercent = total === 0 ? 0 : Math.trunc((difference * 10_000) / total);
      comparisons.push({
        key: month,
        label: monthLabel(month),
        total_sold_minor: total,
        difference_minor: difference,
        difference_percent_basis_points: differencePercent,
      });
    }

    return {
      report: "sales",
      period: { from: query.from, to: query.to, label: periodLabel(query.from, query.to) },
      filters: { category_id: query.category_id ?? null },
      kpis,
      series: rows.map((row) => ({
        key: row.key,
        label: row.label,
        value_minor: row.sold_minor,
        order_count: row.order_count,
      })),
      rows,
      comparisons,
    };
  }

  private async products(query: ReportQuery): Promise<Omit<ProductsReportResponse, "request_id">> {
    const result = await this.executor.execute(
      `SELECT oi.product_id,
              oi.product_name_snapshot AS product_name,
              oi.category_name_snapshot AS category_name,
              COALESCE(SUM(oi.quantity), 0) AS unit_count,
              COALESCE(SUM(oi.line_total_minor), 0) AS revenue_minor,
              COALESCE(SUM(CASE WHEN oi.quantity_discount_per_unit_minor > 0 THEN 1 ELSE 0 END), 0)
                AS quantity_discount_uses
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       LEFT JOIN products p ON p.id = oi.product_id
       -- TODO/DECISION: el filtro por category_id usa p.category_id y excluye
       -- líneas cuyo producto ya no existe. No hay category_id_snapshot; filtrar
       -- solo por category_name_snapshot es ambiguo (categories.name no es UNIQUE)
       -- y se rompe si la categoría se renombra. Pendiente: snapshot de id o slug.
       WHERE o.business_date >= ? AND o.business_date < ?
         AND (? IS NULL OR p.category_id = ?)
       GROUP BY oi.product_id, oi.product_name_snapshot, oi.category_name_snapshot
       ORDER BY unit_count DESC, revenue_minor DESC, product_name ASC
       LIMIT 100`,
      [query.from, nextDate(query.to), query.category_id ?? null, query.category_id ?? null],
    );
    const rows = result.rows.map((row) => ({
      product_id: rowNullableText(row, "product_id"),
      product_name: rowText(row, "product_name"),
      category_name: rowText(row, "category_name"),
      unit_count: rowNumber(row, "unit_count"),
      revenue_minor: rowNumber(row, "revenue_minor"),
      quantity_discount_uses: rowNumber(row, "quantity_discount_uses"),
    }));

    return {
      report: "products",
      period: { from: query.from, to: query.to, label: periodLabel(query.from, query.to) },
      filters: { category_id: query.category_id ?? null },
      kpis: {
        product_count: rows.length,
        unit_count: rows.reduce((sum, row) => sum + row.unit_count, 0),
        revenue_minor: rows.reduce((sum, row) => sum + row.revenue_minor, 0),
      },
      rows,
    };
  }

  private async customers(
    query: ReportQuery,
  ): Promise<Omit<CustomersReportResponse, "request_id">> {
    const endExclusive = nextDate(query.to);
    const result = await this.executor.execute(
      `WITH filtered_orders AS (
         SELECT o.id, o.customer_id, o.total_minor, o.balance_minor, o.business_date
         FROM orders o
         WHERE o.business_date >= ? AND o.business_date < ?
       ),
       customer_orders AS (
         SELECT customer_id,
                SUM(total_minor) AS spent_minor,
                COUNT(*) AS order_count,
                SUM(balance_minor) AS balance_minor,
                MAX(business_date) AS last_order_date
         FROM filtered_orders
         GROUP BY customer_id
       ),
       customer_units AS (
         SELECT fo.customer_id, SUM(i.quantity) AS unit_count
         FROM filtered_orders fo
         JOIN order_items i ON i.order_id = fo.id
         GROUP BY fo.customer_id
       )
       SELECT c.id AS customer_id,
              COALESCE(NULLIF(TRIM(c.name), ''), NULLIF(TRIM(c.trade_name), ''),
                       NULLIF(TRIM(c.legal_name), '')) AS customer_name,
              COALESCE(co.spent_minor, 0) AS spent_minor,
              COALESCE(co.order_count, 0) AS order_count,
              COALESCE(cu.unit_count, 0) AS unit_count,
              COALESCE(co.balance_minor, 0) AS balance_minor,
              co.last_order_date AS last_order_date,
              CASE WHEN c.created_at >= ? AND c.created_at < ? THEN 1 ELSE 0 END AS is_new
       FROM customers c
       LEFT JOIN customer_orders co ON co.customer_id = c.id
       LEFT JOIN customer_units cu ON cu.customer_id = c.id
       WHERE c.deleted_at IS NULL
       ORDER BY spent_minor DESC, customer_name ASC
       LIMIT 100`,
      [query.from, endExclusive, dateStart(query.from), dateStart(endExclusive)],
    );
    const inactiveSince = subtractMonths(query.to, 6);
    const rows = result.rows.map((row) => {
      const lastOrderDate = rowNullableText(row, "last_order_date");
      if (lastOrderDate !== null && !isIsoDate(lastOrderDate)) throw new TursoUnavailableError();
      return {
        customer_id: rowText(row, "customer_id"),
        customer_name: rowText(row, "customer_name"),
        spent_minor: rowNumber(row, "spent_minor"),
        order_count: rowNumber(row, "order_count"),
        unit_count: rowNumber(row, "unit_count"),
        balance_minor: rowNumber(row, "balance_minor"),
        last_order_date: lastOrderDate,
        is_new: rowBoolean(row, "is_new"),
        is_inactive: lastOrderDate === null || lastOrderDate < inactiveSince,
      };
    });

    return {
      report: "customers",
      period: { from: query.from, to: query.to, label: periodLabel(query.from, query.to) },
      filters: { category_id: query.category_id ?? null },
      kpis: {
        customer_count: rows.length,
        new_customer_count: rows.filter((row) => row.is_new).length,
        inactive_customer_count: rows.filter((row) => row.is_inactive).length,
        balance_minor: rows.reduce((sum, row) => sum + row.balance_minor, 0),
      },
      rows,
    };
  }

  private async payments(query: ReportQuery): Promise<Omit<PaymentsReportResponse, "request_id">> {
    const methodFilter = query.payment_method_codes?.length
      ? ` AND p.payment_method_code IN (${query.payment_method_codes.map(() => "?").join(", ")})`
      : "";
    const result = await this.executor.execute(
      `SELECT p.payment_method_code AS method_code,
              p.method_label_snapshot AS method_label,
              p.currency,
              COALESCE(SUM(p.amount_minor), 0) AS amount_minor,
              COUNT(*) AS payment_count
       FROM payments p
       WHERE p.received_at >= ? AND p.received_at < ?
       ${methodFilter}
       GROUP BY p.payment_method_code, p.method_label_snapshot, p.currency
       ORDER BY amount_minor DESC, method_label ASC
       LIMIT 100`,
      [dateStart(query.from), dateStart(nextDate(query.to)), ...(query.payment_method_codes ?? [])],
    );
    const rows = result.rows.map((row) => {
      const currencyValue = rowText(row, "currency");
      if (currencyValue !== "USD" && currencyValue !== "VES") throw new TursoUnavailableError();
      const currency: ReportPaymentCurrency = currencyValue;
      return {
        method_code: rowNullableText(row, "method_code"),
        method_label: rowText(row, "method_label"),
        currency,
        amount_minor: rowNumber(row, "amount_minor"),
        payment_count: rowNumber(row, "payment_count"),
      };
    });

    return {
      report: "payments",
      period: { from: query.from, to: query.to, label: periodLabel(query.from, query.to) },
      filters: {
        category_id: query.category_id ?? null,
        ...(query.payment_method_codes
          ? { payment_method_codes: [...query.payment_method_codes] }
          : {}),
      },
      kpis: {
        payment_count: rows.reduce((sum, row) => sum + row.payment_count, 0),
        usd_minor: rows
          .filter((row) => row.currency === "USD")
          .reduce((sum, row) => sum + row.amount_minor, 0),
        ves_minor: rows
          .filter((row) => row.currency === "VES")
          .reduce((sum, row) => sum + row.amount_minor, 0),
      },
      rows,
    };
  }
}
