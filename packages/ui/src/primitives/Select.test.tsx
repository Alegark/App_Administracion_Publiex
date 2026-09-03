// @vitest-environment happy-dom

import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { Select } from "./Select";

const reactGlobal = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };

beforeAll(() => {
  reactGlobal.IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(() => {
  document.body.replaceChildren();
});

function SelectHarness() {
  const [value, setValue] = useState("");

  return (
    <>
      <Select
        id="lead-time-basis"
        label="Base de días"
        value={value}
        onChange={(event) => setValue(event.target.value)}
      >
        <option value="">Sin especificar</option>
        <option value="calendar_days">Días calendario</option>
        <option value="business_days">Días hábiles</option>
      </Select>
      <output data-testid="selected-value">{value}</output>
    </>
  );
}

describe("Select", () => {
  it("usa un listbox de la aplicación y conserva el valor del formulario", () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    act(() => root.render(<SelectHarness />));

    const trigger = container.querySelector<HTMLButtonElement>('[role="combobox"]');
    expect(trigger?.textContent).toContain("Sin especificar");
    expect(container.querySelector(".publiex-select__native")).not.toBeNull();
    expect(container.querySelector('[role="listbox"]')).toBeNull();

    act(() => trigger?.click());
    expect(container.querySelector('[role="listbox"]')?.textContent).toContain("Días hábiles");
    expect(
      [...container.querySelectorAll<HTMLButtonElement>('[role="option"]')].every(
        (option) => option.tabIndex === -1,
      ),
    ).toBe(true);

    const option = [...container.querySelectorAll('[role="option"]')].find(
      (element) => element.textContent?.trim() === "Días hábiles",
    ) as HTMLButtonElement | undefined;
    act(() => option?.click());

    expect(container.querySelector('[role="combobox"]')?.textContent).toContain("Días hábiles");
    expect(container.querySelector('[data-testid="selected-value"]')?.textContent).toBe(
      "business_days",
    );
    expect(container.querySelector('[role="listbox"]')).toBeNull();

    root.unmount();
    container.remove();
  });

  it("permite abrir, recorrer y confirmar con teclado", () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    act(() => root.render(<SelectHarness />));
    const trigger = container.querySelector<HTMLButtonElement>('[role="combobox"]');
    expect(trigger).not.toBeNull();

    act(() => {
      trigger?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    });
    act(() => {
      trigger?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    });
    act(() => {
      trigger?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });

    expect(container.querySelector('[data-testid="selected-value"]')?.textContent).toBe(
      "calendar_days",
    );
    expect(container.querySelector('[role="listbox"]')).toBeNull();

    root.unmount();
    container.remove();
  });
});
