import type {
  DashboardActivity,
  DashboardAttentionItem,
  DashboardDailySale,
  DashboardMetrics,
  DashboardOpportunity,
  DashboardPendingOrder,
  DashboardPeriod,
  DashboardResponse,
} from "@publiex/api-contract";

import { systemClock, TursoUnavailableError } from "./turso";
import type { SqlRow, TursoClock, TursoExecutor } from "./turso";

type DashboardPayload = Omit<DashboardResponse, "request_id">;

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

const ATTENTION_DEFINITIONS = [
  { key: "done-undelivered", action: "Ver", target: "Pedidos" },
  { key: "outstanding-balances", action: "Ver", target: "Clientes" },
  { key: "stale-quotes", action: "Revisar", target: "Cotizaciones" },
  { key: "inactive-customers", action: "Ver", target: "Clientes" },
] as const;

export class DashboardValidationError extends Error {
  constructor(message = "El periodo del dashboard no es valido.") {
    super(message);
    this.name = "DashboardValidationError";
  }
}

function safeInteger(value: unknown): number {
  const number = typeof value === "bigint" ? Number(value) : Number(value);
  if (!Number.isSafeInteger(number) || number < 0) {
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

function rowOptionalText(row: SqlRow, field: string): string | null {
  const value = row[field];
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text.length > 0 ? text : null;
}

function rowNullableNumber(row: SqlRow, field: string): number | null {
  if (row[field] === null || row[field] === undefined) return null;
  return rowNumber(row, field);
}

function parsePeriod(
  month: string | undefined,
  nowIso: string,
): {
  readonly key: string;
  readonly year: number;
  readonly monthIndex: number;
  readonly start: string;
  readonly next: string;
  readonly days: number;
  readonly label: string;
} {
  const fallback = nowIso.slice(0, 7);
  const key = month ?? fallback;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(key)) {
    throw new DashboardValidationError("El mes del dashboard no es valido.");
  }

  const year = Number(key.slice(0, 4));
  const monthNumber = Number(key.slice(5, 7));
  if (year < 2000 || year > 2100) {
    throw new DashboardValidationError("El año del dashboard no es valido.");
  }

  const monthIndex = monthNumber - 1;
  const nextDate = new Date(Date.UTC(year, monthNumber, 1));
  const days = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return {
    key,
    year,
    monthIndex,
    start: `${key}-01`,
    next: nextDate.toISOString().slice(0, 10),
    days,
    label: `${MONTH_LABELS[monthIndex]} ${year}`,
  };
}

function currentDate(nowIso: string): Date {
  const date = new Date(nowIso);
  if (Number.isNaN(date.getTime()))
    throw new DashboardValidationError("La fecha actual no es valida.");
  return date;
}

function startOfDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function subtractDays(date: Date, days: number): string {
  const result = new Date(date.getTime());
  result.setUTCDate(result.getUTCDate() - days);
  return `${result.toISOString().slice(0, 10)}T00:00:00.000Z`;
}

function subtractMonths(date: Date, months: number): string {
  const result = new Date(date.getTime());
  result.setUTCMonth(result.getUTCMonth() - months);
  return result.toISOString().slice(0, 10);
}

function countFrom(rows: readonly SqlRow[]): number {
  return rows.length === 0 ? 0 : rowNumber(rows[0]!, "count");
}

function mapDailySales(rows: readonly SqlRow[], days: number): DashboardDailySale[] {
  const byDay = new Map<number, DashboardDailySale>();
  for (const row of rows) {
    const day = rowNumber(row, "day");
    if (day < 1 || day > days || byDay.has(day)) throw new TursoUnavailableError();
    byDay.set(day, {
      day,
      sales_minor: rowNumber(row, "sales_minor"),
      order_count: rowNumber(row, "order_count"),
    });
  }
  return Array.from(
    { length: days },
    (_, index) =>
      byDay.get(index + 1) ?? {
        day: index + 1,
        sales_minor: 0,
        order_count: 0,
      },
  );
}

function mapPendingOrders(rows: readonly SqlRow[]): DashboardPendingOrder[] {
  return rows.map((row) => {
    const total = rowNumber(row, "total_minor");
    const paid = rowNumber(row, "paid_minor");
    const balance = rowNumber(row, "balance_minor");
    if (paid > total || balance !== total - paid) throw new TursoUnavailableError();
    const itemCount = rowNumber(row, "item_count");
    if (itemCount < 1) throw new TursoUnavailableError();
    return {
      document_number: rowText(row, "document_number"),
      customer_name: rowOptionalText(row, "customer_name"),
      item_count: itemCount,
      total_minor: total,
      paid_minor: paid,
      balance_minor: balance,
      cut_requested: rowNumber(row, "cut_requested") === 1,
      status: "pending",
    };
  });
}

function mapActivity(rows: readonly SqlRow[]): DashboardActivity[] {
  return rows.map((row) => {
    const kind = rowText(row, "kind") as DashboardActivity["kind"];
    if (
      kind !== "order_created" &&
      kind !== "order_status_changed" &&
      kind !== "payment_recorded" &&
      kind !== "quote_converted"
    ) {
      throw new TursoUnavailableError();
    }
    return {
      kind,
      document_number: rowText(row, "document_number"),
      amount_minor: rowNullableNumber(row, "amount_minor"),
      occurred_at: rowText(row, "occurred_at"),
    };
  });
}

function mapAttention(counts: readonly number[]): DashboardAttentionItem[] {
  return ATTENTION_DEFINITIONS.flatMap((definition, index) => {
    const count = counts[index] ?? 0;
    if (count <= 0) return [];
    return [{ ...definition, count }];
  });
}

export class DashboardRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock = systemClock,
  ) {}

  async get(month?: string): Promise<DashboardPayload> {
    const period = parsePeriod(month, this.clock.nowIso());
    const today = startOfDay(currentDate(this.clock.nowIso()));
    const staleBefore = subtractDays(today, 3);
    const inactiveSince = subtractMonths(today, 6);

    const metricsResult = await this.executor.execute(
      `SELECT
         COALESCE(SUM(CASE WHEN business_date >= ? AND business_date < ? THEN total_minor ELSE 0 END), 0) AS sales_minor,
         COALESCE(SUM(CASE WHEN balance_minor > 0 THEN balance_minor ELSE 0 END), 0) AS receivable_minor,
         COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pending_orders,
         COALESCE(SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END), 0) AS ready_orders
       FROM orders`,
      [period.start, period.next],
    );
    const metricsRow = metricsResult.rows[0] ?? {};
    const metrics: DashboardMetrics = {
      sales_minor: rowNumber(metricsRow, "sales_minor"),
      receivable_minor: rowNumber(metricsRow, "receivable_minor"),
      pending_orders: rowNumber(metricsRow, "pending_orders"),
      ready_orders: rowNumber(metricsRow, "ready_orders"),
    };

    const dailyResult = await this.executor.execute(
      `SELECT CAST(strftime('%d', business_date) AS INTEGER) AS day,
              COALESCE(SUM(total_minor), 0) AS sales_minor,
              COUNT(*) AS order_count
       FROM orders
       WHERE business_date >= ? AND business_date < ?
       GROUP BY day
       ORDER BY day ASC`,
      [period.start, period.next],
    );

    const pendingResult = await this.executor.execute(
      `SELECT o.document_number,
              o.customer_name_snapshot AS customer_name,
              COUNT(i.id) AS item_count,
              o.total_minor,
              o.paid_minor,
              o.balance_minor,
              o.cut_requested
       FROM orders o
       LEFT JOIN order_items i ON i.order_id = o.id
       WHERE o.status = 'pending'
       GROUP BY o.id
       ORDER BY o.updated_at DESC, o.id ASC
       LIMIT 100`,
    );

    const doneResult = await this.executor.execute(
      "SELECT COUNT(*) AS count FROM orders WHERE status = 'done' AND updated_at < ?",
      [staleBefore],
    );
    const balancesResult = await this.executor.execute(
      "SELECT COUNT(DISTINCT customer_id) AS count FROM orders WHERE customer_id IS NOT NULL AND balance_minor > 0",
    );
    const staleQuotesResult = await this.executor.execute(
      "SELECT COUNT(*) AS count FROM quotes WHERE status = 'open' AND updated_at < ?",
      [staleBefore],
    );
    const inactiveResult = await this.executor.execute(
      `SELECT COUNT(*) AS count
       FROM customers c
       WHERE c.deleted_at IS NULL
         AND NOT EXISTS (
           SELECT 1 FROM orders o
           WHERE o.customer_id = c.id AND o.business_date >= ?
         )`,
      [inactiveSince],
    );

    const activityResult = await this.executor.execute(
      `SELECT 'order_created' AS kind, o.document_number, NULL AS amount_minor,
              e.occurred_at, e.id AS event_id
       FROM order_events e
       JOIN orders o ON o.id = e.order_id
       WHERE e.event_type = 'created'
       UNION ALL
       SELECT 'order_status_changed' AS kind, o.document_number, NULL AS amount_minor,
              e.occurred_at, e.id AS event_id
       FROM order_events e
       JOIN orders o ON o.id = e.order_id
       WHERE e.event_type = 'status_changed'
       UNION ALL
       SELECT 'payment_recorded' AS kind, o.document_number, p.amount_minor,
              p.received_at AS occurred_at, p.id AS event_id
       FROM payments p
       JOIN orders o ON o.id = p.order_id
       UNION ALL
       SELECT 'quote_converted' AS kind, q.document_number, q.total_minor,
              e.occurred_at, e.id AS event_id
       FROM quote_events e
       JOIN quotes q ON q.id = e.quote_id
       WHERE e.event_type = 'converted'
       ORDER BY occurred_at DESC, event_id DESC
       LIMIT 8`,
    );

    const attention = mapAttention([
      countFrom(doneResult.rows),
      countFrom(balancesResult.rows),
      countFrom(staleQuotesResult.rows),
      countFrom(inactiveResult.rows),
    ]);
    const inactiveCount = countFrom(inactiveResult.rows);
    const opportunities: DashboardOpportunity[] =
      inactiveCount > 0
        ? [{ key: "inactive-customers", count: inactiveCount, target: "Clientes" }]
        : [];
    const periodValue: DashboardPeriod = {
      key: period.key,
      label: period.label,
      days: period.days,
    };

    return {
      period: periodValue,
      metrics,
      daily_sales: mapDailySales(dailyResult.rows, period.days),
      pending_orders: mapPendingOrders(pendingResult.rows),
      attention,
      activity: mapActivity(activityResult.rows),
      opportunities,
    };
  }
}
