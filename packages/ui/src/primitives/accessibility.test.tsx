// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";

import { Drawer } from "./Drawer";
import { Input } from "./Input";
import { Modal } from "./Modal";
import { Select } from "./Select";
import { Textarea } from "./Textarea";

const reactGlobal = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };

beforeAll(() => {
  reactGlobal.IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(() => {
  document.body.replaceChildren();
});

function FocusHarness({ drawer = false }: { drawer?: boolean }) {
  const [open, setOpen] = useState(false);
  const content = (
    <>
      <label htmlFor="dialog-field">Campo</label>
      <input id="dialog-field" />
    </>
  );
  const footer = <button type="button">Guardar</button>;

  return (
    <>
      <button id="opener" type="button" onClick={() => setOpen(true)}>
        Abrir
      </button>
      {drawer ? (
        <Drawer open={open} onClose={() => setOpen(false)} title="Panel">
          {content}
        </Drawer>
      ) : (
        <Modal open={open} onClose={() => setOpen(false)} title="Diálogo" footer={footer}>
          {content}
        </Modal>
      )}
    </>
  );
}

describe("primitives accessibility", () => {
  it("Modal atrapa Tab, cierra con Escape y restaura el foco al disparador", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    await act(async () => root.render(<FocusHarness />));

    const opener = container.querySelector<HTMLButtonElement>("#opener");
    opener?.focus();
    await act(async () => opener?.click());
    await act(async () => undefined);

    const dialog = container.querySelector<HTMLElement>('[role="dialog"]');
    expect(dialog).not.toBeNull();
    const focusables = [...(dialog?.querySelectorAll<HTMLElement>("button, input") ?? [])];
    expect(focusables.length).toBeGreaterThan(1);
    expect(document.activeElement).toBe(focusables[0]);

    focusables.at(-1)?.focus();
    const forward = new KeyboardEvent("keydown", { key: "Tab", bubbles: true });
    document.dispatchEvent(forward);
    expect(document.activeElement).toBe(focusables[0]);

    focusables[0]?.focus();
    const backward = new KeyboardEvent("keydown", {
      key: "Tab",
      shiftKey: true,
      bubbles: true,
    });
    document.dispatchEvent(backward);
    expect(document.activeElement).toBe(focusables.at(-1));

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await act(async () => undefined);
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(opener);
    root.unmount();
  });

  it("Drawer aplica el mismo ciclo de foco para navegación por teclado", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    await act(async () => root.render(<FocusHarness drawer />));

    const opener = container.querySelector<HTMLButtonElement>("#opener");
    opener?.focus();
    await act(async () => opener?.click());
    await act(async () => undefined);

    const dialog = container.querySelector<HTMLElement>('[role="dialog"]');
    const focusables = [...(dialog?.querySelectorAll<HTMLElement>("button, input") ?? [])];
    expect(document.activeElement).toBe(focusables[0]);
    focusables.at(-1)?.focus();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
    expect(document.activeElement).toBe(focusables[0]);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await act(async () => undefined);
    expect(document.activeElement).toBe(opener);
    root.unmount();
  });

  it("asocia los mensajes de error al control que los necesita", () => {
    const input = renderToString(
      <Input id="name" label="Nombre" error="Requerido" aria-describedby="name-help" />,
    );
    expect(input).toContain('aria-describedby="name-help name-error"');
    expect(input).toContain('id="name-error"');

    const textarea = renderToString(
      <Textarea id="notes" label="Notas" error="Requeridas" aria-describedby="notes-help" />,
    );
    expect(textarea).toContain('aria-describedby="notes-help notes-error"');
    expect(textarea).toContain('id="notes-error"');

    const select = renderToString(
      <Select
        id="category"
        label="Categoría"
        error="Selecciona una categoría"
        aria-describedby="category-help"
      >
        <option value="">Elige</option>
      </Select>,
    );
    expect(select).toContain('aria-describedby="category-help category-error"');
    expect(select).toContain('id="category-error"');
  });
});
