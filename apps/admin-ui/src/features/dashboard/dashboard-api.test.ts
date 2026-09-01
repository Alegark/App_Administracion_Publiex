import { afterEach, describe, expect, it, vi } from "vitest";

import { getDashboard } from "./dashboard-api";

const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const body = {
  period: { key: "2026-08", label: "Agosto 2026", days: 31 },
  metrics: { sales_minor: 100, receivable_minor: 50, pending_orders: 1, ready_orders: 0 },
  daily_sales: Array.from({ length: 31 }, (_, index) => ({
    day: index + 1,
    sales_minor: index === 0 ? 100 : 0,
    order_count: index === 0 ? 1 : 0,
  })),
  pending_orders: [],
  attention: [],
  activity: [],
  opportunities: [],
  request_id: "request-1",
};

afterEach(() => vi.restoreAllMocks());

describe("dashboard API client", () => {
  it("solicita el mes opcional y devuelve el contrato validado", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(response(body));
    vi.stubGlobal("fetch", fetchMock);

    await expect(getDashboard("2026-08")).resolves.toEqual(body);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/dashboard?month=2026-08");
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      headers: { accept: "application/json" },
    });
  });

  it("rechaza respuestas HTTP o contratos inválidos", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(response({ error: true }, 503))
      .mockResolvedValueOnce(response({ ...body, metrics: { ...body.metrics, sales_minor: -1 } }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(getDashboard()).rejects.toThrow("dashboard");
    await expect(getDashboard()).rejects.toThrow("dashboard");
  });
});
