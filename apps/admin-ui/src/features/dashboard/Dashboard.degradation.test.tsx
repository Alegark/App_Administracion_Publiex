// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DashboardResponse } from "@publiex/api-contract";

import { CurrencyProvider } from "../../app/currency";
import { getDashboard } from "./dashboard-api";
import { Dashboard } from "./Dashboard";

vi.mock("./dashboard-api", async () => {
  const actual = await vi.importActual<typeof import("./dashboard-api")>("./dashboard-api");
  return { ...actual, getDashboard: vi.fn() };
});

const dashboard: DashboardResponse = {
  period: { key: "2026-08", label: "Agosto 2026", days: 31 },
  metrics: { sales_minor: 1000, receivable_minor: 200, pending_orders: 1, ready_orders: 0 },
  daily_sales: [{ day: 1, sales_minor: 1000, order_count: 1 }],
  pending_orders: [],
  attention: [],
  activity: [],
  opportunities: [],
  request_id: "dashboard-request-1",
};

afterEach(() => {
  vi.clearAllMocks();
  document.body.replaceChildren();
});

describe("Dashboard degradación local", () => {
  it("muestra error accionable y recupera los datos después de reintentar", async () => {
    vi.mocked(getDashboard)
      .mockRejectedValueOnce(new Error("503 Turso interno"))
      .mockResolvedValueOnce(dashboard);
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <CurrencyProvider>
          <Dashboard onNavigate={() => undefined} />
        </CurrencyProvider>,
      );
    });
    await act(async () => undefined);

    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      "No se pudo cargar el resumen",
    );
    expect(container.textContent).toContain("Reintentar");
    expect(getDashboard).toHaveBeenCalledTimes(1);

    const retry = [...container.querySelectorAll("button")].find(
      (button) => button.textContent?.trim() === "Reintentar",
    );
    expect(retry).toBeTruthy();
    await act(async () => (retry as HTMLButtonElement).click());
    await act(async () => undefined);

    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.textContent).toContain("Ventas del mes");
    expect(container.textContent).toContain("$10.00");
    expect(getDashboard).toHaveBeenCalledTimes(2);
    root.unmount();
  });
});
