// @vitest-environment happy-dom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { MarketingCampaignResults } from "@publiex/api-contract";
import { ToastProvider } from "@publiex/ui";

import { MarketingCampaignResultsPanel } from "./MarketingCampaignResultsPanel";

const results: MarketingCampaignResults = {
  campaign_id: "campaign-1",
  recipient_count: 5,
  queued_count: 1,
  sending_count: 0,
  sent_count: 2,
  error_count: 1,
  retry_count: 1,
  not_queued_count: 0,
  accepted_event_count: 2,
  temporary_failure_event_count: 1,
  permanent_failure_event_count: 0,
  unknown_count: 0,
  unknown_event_count: 0,
  last_activity_at: "2026-08-28T12:00:00.000Z",
};

describe("MarketingCampaignResultsPanel", () => {
  let root: ReturnType<typeof createRoot> | undefined;
  let container: HTMLDivElement | undefined;

  afterEach(() => {
    root?.unmount();
    container?.remove();
    root = undefined;
    container = undefined;
  });

  it("muestra carga y luego los contadores reales de una campaña", async () => {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    let resolveResults: ((value: MarketingCampaignResults) => void) | undefined;
    const load = vi.fn(
      () =>
        new Promise<MarketingCampaignResults>((resolve) => {
          resolveResults = resolve;
        }),
    );

    await act(async () => {
      root!.render(
        <ToastProvider>
          <MarketingCampaignResultsPanel
            campaignId="campaign-1"
            campaignName="Reactivación"
            load={load}
            onClose={vi.fn()}
          />
        </ToastProvider>,
      );
    });

    expect(document.body.textContent).toContain("Cargando resultados…");
    await act(async () => {
      resolveResults?.(results);
      await Promise.resolve();
    });
    expect(load).toHaveBeenCalledWith("campaign-1");
    expect(document.body.textContent).toContain("Resultados de Reactivación");
    expect(document.body.textContent).toContain("5 destinatarios");
    expect(document.body.textContent).toContain("2 enviados");
    expect(document.body.textContent).toContain("1 con error");
    expect(document.body.textContent).toContain("En reintento");
    expect(document.body.textContent).toContain("1 mensaje");
    expect(document.body.textContent).toContain("Aceptados por Gmail");
    expect(document.body.textContent).toContain("2 eventos");
    expect(document.body.textContent).toContain("28 ago. 2026, 12:00");
  });

  it("muestra error y permite reintentar la consulta", async () => {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    const load = vi.fn().mockRejectedValueOnce(new Error("fallo")).mockResolvedValueOnce(results);

    await act(async () => {
      root!.render(
        <MarketingCampaignResultsPanel
          campaignId="campaign-1"
          campaignName="Reactivación"
          load={load}
          onClose={vi.fn()}
        />,
      );
    });
    await act(async () => undefined);
    expect(document.body.textContent).toContain("No se pudieron cargar los resultados");
    const retry = [...document.body.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("Reintentar"),
    );
    await act(async () => retry?.click());
    await act(async () => undefined);
    expect(load).toHaveBeenCalledTimes(2);
    expect(document.body.textContent).toContain("5 destinatarios");
  });
});
