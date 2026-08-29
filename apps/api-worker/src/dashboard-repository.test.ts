import { describe, expect, it } from "vitest";

import { DashboardRepository } from "./dashboard-repository";
import type { TursoExecutor } from "./turso";

class QueueExecutor implements TursoExecutor {
  readonly calls: Array<{ sql: string; args: readonly unknown[] }> = [];

  constructor(private readonly queue: readonly Record<string, unknown>[][]) {}

  async execute(sql: string, args: readonly unknown[] = []) {
    this.calls.push({ sql, args });
    const rows = this.queue[this.calls.length - 1] ?? [];
    return { rows, rowsAffected: rows.length };
  }
}

const clock = {
  nowIso: () => "2026-08-26T12:00:00.000Z",
  uuid: () => "unused",
};

describe("DashboardRepository", () => {
  it("agrega métricas, días, pendientes, atención y actividad con fechas deterministas", async () => {
    const executor = new QueueExecutor([
      [{ sales_minor: 12300, receivable_minor: 4500, pending_orders: 2, ready_orders: 1 }],
      [
        { day: 1, sales_minor: 10000, order_count: 1 },
        { day: 26, sales_minor: 2300, order_count: 1 },
      ],
      [
        {
          document_number: "00001",
          customer_name: "Cliente",
          item_count: 2,
          total_minor: 12300,
          paid_minor: 7800,
          balance_minor: 4500,
          cut_requested: 1,
        },
      ],
      [{ count: 3 }],
      [{ count: 2 }],
      [{ count: 1 }],
      [{ count: 4 }],
      [
        {
          kind: "payment_recorded",
          document_number: "00001",
          amount_minor: 7800,
          occurred_at: "2026-08-26T11:00:00.000Z",
          event_id: "event-1",
        },
      ],
    ]);

    const result = await new DashboardRepository(executor, clock).get("2026-08");

    expect(result.period).toEqual({ key: "2026-08", label: "Agosto 2026", days: 31 });
    expect(result.metrics).toEqual({
      sales_minor: 12300,
      receivable_minor: 4500,
      pending_orders: 2,
      ready_orders: 1,
    });
    expect(result.daily_sales).toHaveLength(31);
    expect(result.daily_sales[0]).toEqual({ day: 1, sales_minor: 10000, order_count: 1 });
    expect(result.daily_sales[25]).toEqual({ day: 26, sales_minor: 2300, order_count: 1 });
    expect(result.pending_orders[0]).toMatchObject({
      document_number: "00001",
      item_count: 2,
      cut_requested: true,
      status: "pending",
    });
    expect(result.attention).toEqual([
      { key: "done-undelivered", count: 3, action: "Ver", target: "Pedidos" },
      { key: "outstanding-balances", count: 2, action: "Ver", target: "Clientes" },
      { key: "stale-quotes", count: 1, action: "Revisar", target: "Cotizaciones" },
      { key: "inactive-customers", count: 4, action: "Ver", target: "Clientes" },
    ]);
    expect(result.opportunities).toEqual([
      { key: "inactive-customers", count: 4, target: "Clientes" },
    ]);
    expect(result.activity[0]).toMatchObject({
      kind: "payment_recorded",
      document_number: "00001",
      amount_minor: 7800,
    });
    expect(executor.calls[0]?.args).toEqual(["2026-08-01", "2026-09-01"]);
  });

  it("rechaza meses inválidos antes de consultar la base", async () => {
    const executor = new QueueExecutor([]);
    await expect(new DashboardRepository(executor, clock).get("2026-13")).rejects.toThrow(/mes/i);
    expect(executor.calls).toHaveLength(0);
  });
});
