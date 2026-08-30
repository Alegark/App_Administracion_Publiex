import type { CustomerInsights, CustomerProductInsight } from "@publiex/api-contract";

import { CustomerNoteRepository } from "./customer-note-repository";
import { TursoUnavailableError } from "./turso";
import type { SqlRow, TursoExecutor } from "./turso";

const FREQUENT_PRODUCTS_LIMIT = 5;

function safeNonNegativeInteger(row: SqlRow, key: string): number {
  const value = Number(row[key] ?? 0);
  if (!Number.isSafeInteger(value) || value < 0) throw new TursoUnavailableError();
  return value;
}

function productInsightFromRow(row: SqlRow): CustomerProductInsight {
  const productName = String(row.product_name ?? "").trim();
  if (!productName) throw new TursoUnavailableError();

  return {
    product_name: productName,
    units_purchased: safeNonNegativeInteger(row, "units_purchased"),
    order_count: safeNonNegativeInteger(row, "order_count"),
  };
}

export class CustomerInsightsRepository {
  private readonly notes: CustomerNoteRepository;

  constructor(private readonly executor: TursoExecutor) {
    this.notes = new CustomerNoteRepository(executor);
  }

  async get(customerId: string): Promise<CustomerInsights> {
    const totals = await this.executor.execute(
      `SELECT COALESCE(SUM(oi.quantity), 0) AS units_purchased
       FROM order_items oi
       INNER JOIN orders o ON o.id = oi.order_id
       WHERE o.customer_id = ?`,
      [customerId],
    );
    const frequent = await this.executor.execute(
      `SELECT oi.product_name_snapshot AS product_name,
              COALESCE(SUM(oi.quantity), 0) AS units_purchased,
              COUNT(DISTINCT oi.order_id) AS order_count
       FROM order_items oi
       INNER JOIN orders o ON o.id = oi.order_id
       WHERE o.customer_id = ? AND length(trim(oi.product_name_snapshot)) > 0
       GROUP BY oi.product_name_snapshot
       ORDER BY units_purchased DESC, order_count DESC, product_name COLLATE NOCASE ASC
       LIMIT ?`,
      [customerId, FREQUENT_PRODUCTS_LIMIT],
    );

    return {
      units_purchased: safeNonNegativeInteger(totals.rows[0] ?? {}, "units_purchased"),
      frequent_products: frequent.rows.map(productInsightFromRow),
      important_note: await this.notes.latestImportant(customerId),
    };
  }
}
