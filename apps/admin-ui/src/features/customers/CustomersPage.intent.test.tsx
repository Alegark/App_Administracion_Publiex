// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CustomersPage } from "./CustomersPage";

const mockUseCustomers = vi.hoisted(() => vi.fn());

vi.mock("./useCustomers", async () => {
  const actual = await vi.importActual<typeof import("./useCustomers")>("./useCustomers");
  return { ...actual, useCustomers: mockUseCustomers };
});

describe("CustomersPage create intent", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  beforeEach(() => {
    mockUseCustomers.mockReturnValue({
      status: "ready",
      customers: [],
      reload: vi.fn().mockResolvedValue(undefined),
      begin: vi.fn(),
    });
  });

  it("abre el modal Nuevo cliente al consumir el intent y permite cancelarlo", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    const onIntentConsumed = vi.fn();

    await act(async () => {
      root.render(
        <CustomersPage
          onNavigate={() => undefined}
          initialIntent="create-customer"
          onIntentConsumed={onIntentConsumed}
        />,
      );
    });
    await act(async () => undefined);

    expect(container.querySelector('[role="dialog"]')?.getAttribute("aria-label")).toBe(
      "Nuevo cliente",
    );
    expect(onIntentConsumed).toHaveBeenCalledOnce();

    const cancel = [...container.querySelectorAll("button")].find(
      (button) => button.textContent?.trim() === "Cancelar",
    );
    expect(cancel).not.toBeNull();
    await act(async () => (cancel as HTMLButtonElement).click());
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    root.unmount();
  });
});
