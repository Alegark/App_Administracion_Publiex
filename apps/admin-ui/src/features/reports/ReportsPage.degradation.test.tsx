// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { SalesReportResponse } from "@publiex/api-contract";

import { CurrencyProvider } from "../../app/currency";
import { getReport } from "./reports-api";
import { ReportsPage } from "./ReportsPage";

vi.mock("./reports-api", async () => {
  const actual = await vi.importActual<typeof import("./reports-api")>("./reports-api");
  return { ...actual, getReport: vi.fn() };
});

const report: SalesReportResponse = {
  report: "sales",
  period: { from: "2026-08-01", to: "2026-08-31", label: "Agosto 2026" },
  filters: { category_id: null },
  kpis: {
    total_sold_minor: 1000,
    total_collected_minor: 800,
    total_pending_minor: 200,
    order_count: 1,
  },
  series: [{ key: "2026-08-01", label: "1 ago", value_minor: 1000, order_count: 1 }],
  rows: [
    {
      key: "2026-08-01",
      label: "1 ago",
      sold_minor: 1000,
      collected_minor: 800,
      pending_minor: 200,
      order_count: 1,
    },
  ],
  comparisons: [],
  request_id: "report-request-1",
};

afterEach(() => {
  vi.clearAllMocks();
  document.body.replaceChildren();
});

describe("ReportsPage degradación local", () => {
  it("ofrece reintento explícito y muestra el informe cuando vuelve la dependencia", async () => {
    vi.mocked(getReport)
      .mockRejectedValueOnce(new Error("503 Turso interno"))
      .mockResolvedValueOnce(report);
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <CurrencyProvider>
          <ReportsPage />
        </CurrencyProvider>,
      );
    });
    await act(async () => undefined);

    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      "No se pudo cargar el informe",
    );
    expect(container.textContent).toContain("Reintentar");
    expect(getReport).toHaveBeenCalledTimes(1);

    const retry = [...container.querySelectorAll("button")].find(
      (button) => button.textContent?.trim() === "Reintentar",
    );
    expect(retry).toBeTruthy();
    await act(async () => (retry as HTMLButtonElement).click());
    await act(async () => undefined);

    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.textContent).toContain("Informe de ventas");
    expect(container.textContent).toContain("$10.00");
    expect(getReport).toHaveBeenCalledTimes(2);
    root.unmount();
  });
});
