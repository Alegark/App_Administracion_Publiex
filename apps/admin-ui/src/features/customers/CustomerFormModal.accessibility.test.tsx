// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CustomerFormModal } from "./CustomerFormModal";

const reactGlobal = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
reactGlobal.IS_REACT_ACT_ENVIRONMENT = true;

function CustomerModalHarness({ onClose }: { onClose: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button id="customer-opener" type="button" onClick={() => setOpen(true)}>
        Nuevo cliente
      </button>
      <CustomerFormModal
        mode="create"
        open={open}
        onClose={() => {
          setOpen(false);
          onClose();
        }}
        onSaved={() => undefined}
      />
    </>
  );
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("CustomerFormModal accessibility", () => {
  it("lleva el foco al nombre y lo restaura al cerrar el alta rápida", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    const onClose = vi.fn();

    await act(async () => root.render(<CustomerModalHarness onClose={onClose} />));
    const opener = container.querySelector<HTMLButtonElement>("#customer-opener");
    opener?.focus();
    await act(async () => opener?.click());
    await act(async () => undefined);

    const dialog = container.querySelector('[role="dialog"]');
    const name = dialog?.querySelector<HTMLInputElement>("input[required]");
    expect(name).not.toBeNull();
    expect(document.activeElement).toBe(name);

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    await act(async () => undefined);
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(onClose).toHaveBeenCalledOnce();
    root.unmount();
  });
});
