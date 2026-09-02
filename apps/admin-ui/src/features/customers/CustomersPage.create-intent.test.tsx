// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Customer } from "@publiex/api-contract";

import { CustomersPage } from "./CustomersPage";

const mocks = vi.hoisted(() => ({
  createCustomer: vi.fn(),
  reload: vi.fn(),
  useCustomers: vi.fn(),
}));

vi.mock("./customers-api", async () => {
  const actual = await vi.importActual<typeof import("./customers-api")>("./customers-api");
  return { ...actual, createCustomer: mocks.createCustomer };
});

vi.mock("./useCustomers", async () => {
  const actual = await vi.importActual<typeof import("./useCustomers")>("./useCustomers");
  return { ...actual, useCustomers: mocks.useCustomers };
});

const savedCustomer: Customer = {
  id: "customer-quick-1",
  type: "persona",
  name: "Ana Quick",
  legal_name: null,
  trade_name: null,
  document_type: null,
  document_number: null,
  phone: null,
  whatsapp_available: false,
  whatsapp_phone: null,
  email: "ana.quick@example.test",
  address: null,
  city: null,
  revision: 1,
  created_at: "2026-09-02T00:00:00.000Z",
  updated_at: "2026-09-02T00:00:00.000Z",
};

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("CustomersPage create intent persistence handoff", () => {
  afterEach(() => {
    vi.clearAllMocks();
    document.body.replaceChildren();
  });

  beforeEach(() => {
    mocks.useCustomers.mockReturnValue({
      status: "ready",
      customers: [],
      reload: mocks.reload.mockResolvedValue(undefined),
      begin: vi.fn(),
    });
    mocks.createCustomer.mockResolvedValue(savedCustomer);
  });

  it("envía el alta iniciada desde Nuevo cliente y recarga la lista después de guardar", async () => {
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

    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog?.getAttribute("aria-label")).toBe("Nuevo cliente");
    const name = dialog?.querySelector("input[required]") as HTMLInputElement;
    const email = [...(dialog?.querySelectorAll("input") ?? [])].find(
      (input) => input.getAttribute("type") === "email",
    ) as HTMLInputElement;
    setInputValue(name, "Ana Quick");
    setInputValue(email, "ana.quick@example.test");

    const save = [...(dialog?.querySelectorAll("button") ?? [])].find(
      (button) => button.textContent?.trim() === "Guardar",
    );
    expect(save).not.toBeNull();
    await act(async () => (save as HTMLButtonElement).click());
    await act(async () => undefined);

    expect(mocks.createCustomer).toHaveBeenCalledWith({
      type: "persona",
      name: "Ana Quick",
      phone: undefined,
      whatsapp_available: false,
      email: "ana.quick@example.test",
      address: undefined,
    });
    expect(mocks.reload).toHaveBeenCalledWith(undefined);
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(onIntentConsumed).toHaveBeenCalledOnce();
    root.unmount();
  });
});
