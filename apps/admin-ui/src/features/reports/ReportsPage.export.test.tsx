// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import path from "node:path";

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { SalesReportResponse } from "@publiex/api-contract";

import { CurrencyProvider } from "../../app/currency";

const exportMocks = vi.hoisted(() => {
  let resolvePdfGate: (() => void) | undefined;
  let pdfGate: Promise<void> = Promise.resolve();

  return {
    downloadReportPdf: vi.fn(),
    downloadReportXlsx: vi.fn(),
    reset() {
      this.downloadReportPdf.mockReset();
      this.downloadReportXlsx.mockReset();
      pdfGate = Promise.resolve();
      resolvePdfGate = undefined;
    },
    holdPdfImport() {
      pdfGate = new Promise<void>((resolve) => {
        resolvePdfGate = resolve;
      });
    },
    releasePdfImport() {
      resolvePdfGate?.();
    },
    awaitPdfImport() {
      return pdfGate;
    },
  };
});

vi.mock("./reports-pdf", async () => {
  await exportMocks.awaitPdfImport();
  return {
    downloadReportPdf: (...args: unknown[]) => exportMocks.downloadReportPdf(...args),
    buildReportPdf: vi.fn(),
  };
});

vi.mock("./reports-xlsx", () => ({
  downloadReportXlsx: (...args: unknown[]) => exportMocks.downloadReportXlsx(...args),
  buildReportXlsx: vi.fn(),
}));

import { ReportsView } from "./ReportsPage";

const sales: SalesReportResponse = {
  report: "sales",
  period: { from: "2026-08-01", to: "2026-08-31", label: "Agosto 2026" },
  filters: { category_id: null },
  kpis: {
    total_sold_minor: 9500,
    total_collected_minor: 6000,
    total_pending_minor: 3500,
    order_count: 3,
  },
  series: [{ key: "2026-08-01", label: "1 ago", value_minor: 9500, order_count: 3 }],
  rows: [
    {
      key: "2026-08-01",
      label: "1 ago",
      sold_minor: 9500,
      collected_minor: 6000,
      pending_minor: 3500,
      order_count: 3,
    },
  ],
  comparisons: [],
  request_id: "r1",
};

afterEach(() => {
  exportMocks.reset();
  document.body.replaceChildren();
});

describe("ReportsView exportacion dinamica", () => {
  it("no importa estaticamente los exportadores PDF/XLSX", () => {
    const source = readFileSync(
      path.resolve(process.cwd(), "src/features/reports/ReportsPage.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/from ["']\.\/reports-pdf["']/);
    expect(source).not.toMatch(/from ["']\.\/reports-xlsx["']/);
    expect(source).toMatch(/import\(["']\.\/reports-pdf["']\)/);
    expect(source).toMatch(/import\(["']\.\/reports-xlsx["']\)/);
  });

  it("carga el exportador PDF bajo demanda con estado de carga", async () => {
    exportMocks.holdPdfImport();

    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <CurrencyProvider>
          <ReportsView report={sales} kind="sales" onKindChange={() => undefined} />
        </CurrencyProvider>,
      );
    });

    const exportPdf = [...container.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("Exportar PDF"),
    );
    expect(exportPdf).toBeTruthy();

    await act(async () => {
      (exportPdf as HTMLButtonElement).click();
    });

    expect(container.textContent).toContain("Preparando PDF");
    expect((exportPdf as HTMLButtonElement).disabled).toBe(true);

    await act(async () => {
      exportMocks.releasePdfImport();
    });
    await act(async () => undefined);

    expect(exportMocks.downloadReportPdf).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain("Vista previa lista");
    expect((exportPdf as HTMLButtonElement).disabled).toBe(false);
  });

  it("muestra error cuando la exportacion Excel falla", async () => {
    exportMocks.downloadReportXlsx.mockImplementation(() => {
      throw new Error("chunk Excel no disponible");
    });

    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <CurrencyProvider>
          <ReportsView report={sales} kind="sales" onKindChange={() => undefined} />
        </CurrencyProvider>,
      );
    });

    const exportXlsx = [...container.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("Exportar Excel"),
    );
    expect(exportXlsx).toBeTruthy();

    await act(async () => {
      (exportXlsx as HTMLButtonElement).click();
    });
    await act(async () => undefined);

    expect(container.textContent).toContain("chunk Excel no disponible");
  });
});
