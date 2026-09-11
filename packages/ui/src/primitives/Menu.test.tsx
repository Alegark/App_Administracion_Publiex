// @vitest-environment happy-dom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { Menu } from "./Menu";

const reactGlobal = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };

beforeAll(() => {
  reactGlobal.IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(() => {
  document.body.replaceChildren();
});

describe("Menu", () => {
  it("enfoca la primera acción, salta deshabilitadas y restaura el foco al cerrar", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <Menu
          label="Más acciones"
          trigger={<span>Más acciones</span>}
          items={[
            { label: "Editar", onSelect: vi.fn() },
            { label: "No disponible", disabled: true, onSelect: vi.fn() },
            { label: "Eliminar", separatorBefore: true, danger: true, onSelect: vi.fn() },
          ]}
        />,
      );
    });

    const trigger = container.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]');
    expect(trigger).not.toBeNull();

    await act(async () => trigger?.click());

    const menuItems = [...container.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
    expect(menuItems).toHaveLength(3);
    expect(document.activeElement).toBe(menuItems[0]);
    expect(menuItems[1].disabled).toBe(true);
    expect(container.querySelector('[role="separator"]')).not.toBeNull();

    await act(async () => {
      menuItems[0].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    });
    expect(document.activeElement).toBe(menuItems[2]);

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(container.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    root.unmount();
  });

  it("abre en la última acción con ArrowUp", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <Menu
          label="Acciones"
          trigger={<span>Acciones</span>}
          items={[
            { label: "Primera", onSelect: vi.fn() },
            { label: "Última", onSelect: vi.fn() },
          ]}
        />,
      );
    });

    const trigger = container.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]');
    trigger?.focus();
    await act(async () => {
      trigger?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
    });

    const menuItems = [...container.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
    expect(document.activeElement).toBe(menuItems[1]);

    root.unmount();
  });
});
