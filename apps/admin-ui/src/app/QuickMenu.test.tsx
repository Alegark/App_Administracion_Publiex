// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { QuickMenu } from "./QuickMenu";

describe("QuickMenu", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it("expone las cinco acciones globales y cierra el menú después de elegir", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    const onNavigate = vi.fn();

    await act(async () => {
      root.render(<QuickMenu onNavigate={onNavigate} />);
    });

    const trigger = container.querySelector('button[aria-haspopup="menu"]');
    expect(trigger).not.toBeNull();
    await act(async () => (trigger as HTMLButtonElement).click());

    expect(
      [...container.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent?.trim()),
    ).toEqual([
      "Nuevo pedido",
      "Registrar pago",
      "Nuevo cliente",
      "Nueva cotización",
      "Nuevo producto",
    ]);

    const item = [...container.querySelectorAll('[role="menuitem"]')].find(
      (candidate) => candidate.textContent?.trim() === "Nuevo cliente",
    );
    expect(item).not.toBeNull();
    await act(async () => (item as HTMLButtonElement).click());

    expect(onNavigate).toHaveBeenCalledWith("Nuevo cliente");
    expect(container.querySelector('[role="menu"]')).toBeNull();
    root.unmount();
  });

  it("cierra el menú con Escape y al pulsar fuera", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<QuickMenu onNavigate={() => undefined} />);
    });
    const trigger = container.querySelector('button[aria-haspopup="menu"]') as HTMLButtonElement;
    await act(async () => trigger.click());
    expect(container.querySelector('[role="menu"]')).not.toBeNull();

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(container.querySelector('[role="menu"]')).toBeNull();

    await act(async () => trigger.click());
    await act(async () => {
      document.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    });
    expect(container.querySelector('[role="menu"]')).toBeNull();
    root.unmount();
  });
});
