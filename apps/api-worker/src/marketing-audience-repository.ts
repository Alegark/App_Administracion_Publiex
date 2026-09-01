import {
  isMarketingAudienceFilter,
  type MarketingAudienceCustomer,
  type MarketingAudienceFilter,
  type MarketingAudienceQuery,
  type MarketingAudienceResponse,
  type MarketingAudienceSegment,
} from "@publiex/api-contract";

import { systemClock } from "./turso";
import type { SqlRow, TursoClock, TursoExecutor } from "./turso";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class MarketingAudienceValidationError extends Error {
  constructor() {
    super("Los filtros de audiencia de marketing no son validos.");
    this.name = "MarketingAudienceValidationError";
  }
}

function isValidEmail(value: string): boolean {
  return value.length <= 320 && EMAIL_PATTERN.test(value);
}

function isoDateFromClock(clock: TursoClock): string {
  const value = clock.nowIso();
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new MarketingAudienceValidationError();
  return date.toISOString().slice(0, 10);
}

function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function subtractCalendarMonths(asOf: string, months: number): string {
  const source = new Date(`${asOf}T00:00:00.000Z`);
  const sourceDay = source.getUTCDate();
  const target = new Date(Date.UTC(source.getUTCFullYear(), source.getUTCMonth() - months, 1));
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(sourceDay, lastDay));
  return formatIsoDate(target);
}

function subtractDays(asOf: string, days: number): string {
  const date = new Date(`${asOf}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return formatIsoDate(date);
}

function inactivityCutoff(
  segment: MarketingAudienceSegment,
  asOf: string,
  inactiveDays: number | null,
): string | null {
  if (segment === "all") return null;
  if (segment === "inactive_3m") return subtractCalendarMonths(asOf, 3);
  if (segment === "inactive_6m") return subtractCalendarMonths(asOf, 6);
  if (segment === "inactive_12m") return subtractCalendarMonths(asOf, 12);
  if (inactiveDays === null || inactiveDays < 1) {
    throw new MarketingAudienceValidationError();
  }
  return subtractDays(asOf, inactiveDays);
}

function rowToAudienceCustomer(row: SqlRow): MarketingAudienceCustomer | undefined {
  const email = typeof row.email === "string" ? row.email.trim() : "";
  if (!isValidEmail(email)) return undefined;

  const nameCandidates = [row.name, row.legal_name, row.trade_name];
  const name = nameCandidates.find(
    (candidate) => typeof candidate === "string" && candidate.trim().length > 0,
  );
  const lastPurchaseDate =
    row.last_purchase_date === null || row.last_purchase_date === undefined
      ? null
      : String(row.last_purchase_date).slice(0, 10);

  return {
    id: String(row.id),
    name: typeof name === "string" ? name.trim() : "Cliente",
    email,
    last_purchase_date: lastPurchaseDate,
    total_spend_minor: Number(row.total_spend_minor ?? 0),
    order_count: Number(row.order_count ?? 0),
  };
}

const AUDIENCE_CTE = `
WITH audience AS (
  SELECT
    c.id,
    c.name,
    c.legal_name,
    c.trade_name,
    trim(c.email) AS email,
    MAX(o.business_date) AS last_purchase_date,
    COALESCE(SUM(o.total_minor), 0) AS total_spend_minor,
    COUNT(o.id) AS order_count
  FROM customers c
  LEFT JOIN orders o ON o.customer_id = c.id
  WHERE c.deleted_at IS NULL
    AND c.email IS NOT NULL
    AND length(trim(c.email)) <= 320
    AND instr(trim(c.email), '@') > 1
    AND (length(trim(c.email)) - length(replace(trim(c.email), '@', ''))) = 1
    AND instr(substr(trim(c.email), instr(trim(c.email), '@') + 1), '.') > 1
    AND trim(c.email) NOT GLOB '*[[:space:]]*'
  GROUP BY c.id, c.name, c.legal_name, c.trade_name, c.email
)
`;

interface QueryPlan {
  readonly where: string;
  readonly args: unknown[];
}

function makeQueryPlan(filter: MarketingAudienceFilter, asOf: string): QueryPlan {
  const predicates = ["total_spend_minor >= ?", "order_count >= ?"];
  const args: unknown[] = [filter.min_spend_minor, filter.min_orders];
  const cutoff = inactivityCutoff(filter.segment, asOf, filter.inactive_days);
  if (cutoff !== null) {
    predicates.push("(last_purchase_date IS NULL OR last_purchase_date <= ?)");
    args.push(cutoff);
  }
  return { where: `WHERE ${predicates.join(" AND ")}`, args };
}

export class MarketingAudienceRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock = systemClock,
  ) {}

  async preview(
    query: MarketingAudienceQuery,
    requestId: string,
  ): Promise<MarketingAudienceResponse> {
    const asOf = isoDateFromClock(this.clock);
    const filter = {
      segment: query.segment,
      inactive_days: query.inactive_days,
      min_spend_minor: query.min_spend_minor,
      min_orders: query.min_orders,
    } satisfies MarketingAudienceFilter;
    if (!isMarketingAudienceFilter(filter)) throw new MarketingAudienceValidationError();
    const audience = await this.queryAudience(filter, asOf, query.limit, query.offset);
    const plan = makeQueryPlan(filter, asOf);

    const totalResult = await this.executor.execute(
      `${AUDIENCE_CTE} SELECT COUNT(*) AS total FROM audience ${plan.where}`,
      plan.args,
    );
    const total = Number(totalResult.rows[0]?.total ?? 0);
    if (!Number.isSafeInteger(total) || total < 0) {
      throw new MarketingAudienceValidationError();
    }

    return {
      audience,
      total,
      query,
      as_of: asOf,
      request_id: requestId,
    };
  }

  /**
   * Resuelve todos los destinatarios válidos para congelar un segmento en una
   * campaña. No aplica paginación: la vista previa sí pagina, pero el snapshot
   * debe representar la consulta completa en el momento de guardar.
   */
  async resolve(filter: MarketingAudienceFilter): Promise<MarketingAudienceCustomer[]> {
    if (!isMarketingAudienceFilter(filter)) throw new MarketingAudienceValidationError();
    const asOf = isoDateFromClock(this.clock);
    return this.queryAudience(filter, asOf);
  }

  private async queryAudience(
    filter: MarketingAudienceFilter,
    asOf: string,
    limit?: number,
    offset?: number,
  ): Promise<MarketingAudienceCustomer[]> {
    const plan = makeQueryPlan(filter, asOf);
    const pagination = limit === undefined ? "" : "LIMIT ? OFFSET ?";
    const args = limit === undefined ? plan.args : [...plan.args, limit, offset ?? 0];
    const rowsResult = await this.executor.execute(
      `${AUDIENCE_CTE}
       SELECT id, name, legal_name, trade_name, email, last_purchase_date,
              total_spend_minor, order_count
         FROM audience
        ${plan.where}
        ORDER BY CASE WHEN last_purchase_date IS NULL THEN 0 ELSE 1 END ASC,
                 last_purchase_date ASC, id ASC
        ${pagination}`,
      args,
    );
    return rowsResult.rows.flatMap((row) => {
      const customer = rowToAudienceCustomer(row);
      return customer ? [customer] : [];
    });
  }
}
