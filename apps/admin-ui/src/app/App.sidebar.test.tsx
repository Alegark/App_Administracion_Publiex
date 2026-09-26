// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@publiex/ui";

import { App } from "./App";
import { CurrencyProvider } from "./currency";

vi.mock("./useSession", () => ({
  useSession: () => ({
    status: "authorized",
    user: { id: "owner", display_name: "Owner", roles: ["owner"] },
  }),
}));

vi.mock("./useServiceHealth", () => ({
  useServiceHealth: () => "online",
}));

vi.mock("../features/orders/orders-api", async () => {
  const actual = await vi.importActual<typeof import("../features/orders/orders-api")>(
    "../features/orders/orders-api",
  );
  return { ...actual, listOrders: vi.fn().mockResolvedValue([]) };
});

function sidebarButton(container: HTMLElement, label: string): HTMLButtonElement | undefined {
  const sidebar = container.querySelector('aside[aria-label="Navegación principal"]');
  return [...(sidebar?.querySelectorAll("button") ?? [])].find(
    (button) => button.textContent?.trim() === label,
  );
}

describe("sidebar Dashboard", () => {
  afterEach(() => {
    document.body.replaceChildren();
    window.history.pushState({}, "", "/");
  });

  it("muestra Dashboard en el menú de escritorio y vuelve al inicio", async () => {
    window.history.pushState({}, "", "/orders");
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <ToastProvider>
          <CurrencyProvider>
            <App />
          </CurrencyProvider>
        </ToastProvider>,
      );
    });
    await act(async () => undefined);

    const dashboard = sidebarButton(container, "Dashboard");
    const pedidos = sidebarButton(container, "Pedidos");
    expect(dashboard).toBeTruthy();
    expect(pedidos).toBeTruthy();
    if (!dashboard || !pedidos) return;
    const dashboardPrecedesPedidos = Boolean(
      dashboard.compareDocumentPosition(pedidos) & Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(dashboardPrecedesPedidos).toBe(true);
    expect(dashboard?.getAttribute("aria-current")).toBeNull();

    await act(async () => dashboard?.click());

    expect(window.location.pathname).toBe("/");
    expect(dashboard?.getAttribute("aria-current")).toBe("page");
    expect(
      [...container.querySelectorAll(".mobile-nav__item")].map((item) => item.textContent?.trim()),
    ).toContain("Inicio");

    root.unmount();
  });
});
