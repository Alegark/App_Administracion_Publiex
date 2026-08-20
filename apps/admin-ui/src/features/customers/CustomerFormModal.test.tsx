import { describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";

import type { Customer } from "@publiex/api-contract";

import { CustomerFormModal } from "./CustomerFormModal";
import { getCustomerFormInitialValues, submitCustomerForm } from "./customer-form";

const customer: Customer = {
  id: "customer-1",
  type: "empresa",
  name: null,
  legal_name: "Empresa Ficticia C.A.",
  trade_name: "Ficticia",
  document_type: "rif",
  document_number: "J-12345678-9",
  phone: "+584141234567",
  whatsapp_available: true,
  whatsapp_phone: null,
  email: "empresa@example.test",
  address: "Avenida Ficticia 123",
  city: "Maracaibo",
  revision: 3,
  created_at: "2026-08-17T12:00:00.000Z",
  updated_at: "2026-08-17T12:00:00.000Z",
};

describe("CustomerFormModal", () => {
  it("submits create payload, resets, and delivers the saved customer after success", async () => {
    const saved = { ...customer, type: "persona" as const, name: "Ana Ficticia" };
    const create = vi.fn().mockResolvedValue(saved);
    const onReset = vi.fn();
    const onSaved = vi.fn();

    await submitCustomerForm({
      mode: "create",
      values: {
        type: "persona",
        primaryName: "Ana Ficticia",
        phone: "+584141234567",
        whatsappAvailable: true,
        email: "ana@example.test",
        address: "Calle Ficticia 123",
      },
      create,
      update: vi.fn(),
      onReset,
      onSaved,
    });

    expect(create).toHaveBeenCalledWith({
      type: "persona",
      name: "Ana Ficticia",
      phone: "+584141234567",
      whatsapp_available: true,
      email: "ana@example.test",
      address: "Calle Ficticia 123",
    });
    expect(onReset).toHaveBeenCalledOnce();
    expect(onSaved).toHaveBeenCalledWith(saved);
  });

  it("does not reset create values when the API rejects", async () => {
    const create = vi.fn().mockRejectedValue(new Error("network"));
    const onReset = vi.fn();
    const onSaved = vi.fn();

    await expect(
      submitCustomerForm({
        mode: "create",
        values: {
          type: "empresa",
          primaryName: "Empresa Ficticia C.A.",
          phone: "+584141234567",
          whatsappAvailable: false,
          email: "empresa@example.test",
          address: "Avenida Ficticia 123",
        },
        create,
        update: vi.fn(),
        onReset,
        onSaved,
      }),
    ).rejects.toThrow("network");

    expect(onReset).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("provides clean create values for initial and post-save reset", () => {
    expect(getCustomerFormInitialValues("create")).toEqual({
      type: "persona",
      primaryName: "",
      phone: "",
      whatsappAvailable: true,
      email: "",
      address: "",
    });
  });

  it("normalizes raw edit phone values when initializing from a customer", () => {
    expect(
      getCustomerFormInitialValues("edit", {
        ...customer,
        phone: "0414 123 45 67",
      }),
    ).toMatchObject({
      type: "empresa",
      primaryName: "Empresa Ficticia C.A.",
      phone: "+584141234567",
      whatsappAvailable: true,
      email: "empresa@example.test",
      address: "Avenida Ficticia 123",
    });
  });

  it("renders the create fields and checked WhatsApp switch", () => {
    const html = renderToString(
      <CustomerFormModal mode="create" open onClose={() => undefined} onSaved={() => undefined} />,
    );

    expect(html.match(/Teléfono \/ WhatsApp/g)).toHaveLength(1);
    expect(html).toContain("Este número tiene WhatsApp");
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain("Dirección (opcional)");
    expect(html).toContain("Correo");
    expect(html).not.toContain(">WhatsApp<");
  });

  it("renders the complete edit customer with canonical phone and immutable type", () => {
    const html = renderToString(
      <CustomerFormModal
        mode="edit"
        open
        customer={customer}
        onClose={() => undefined}
        onSaved={() => undefined}
      />,
    );

    expect(html).toContain("+584141234567");
    expect(html).toContain("Avenida Ficticia 123");
    expect(html).toContain("Empresa");
    expect(html).toContain("Editar cliente");
  });
});
