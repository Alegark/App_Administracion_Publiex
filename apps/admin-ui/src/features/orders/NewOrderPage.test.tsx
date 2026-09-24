// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@publiex/ui";
import type { Order } from "@publiex/api-contract";

import type { DocumentSettingsResponse } from "@publiex/api-contract";

import { NewOrderPage } from "./NewOrderPage";
import { createOrder, getOrder, OrderMutationError, updateOrder } from "./orders-api";
import { formatOrderMoney } from "./orders-data";
import { listProducts } from "../products/products-api";
import { getDocumentSettings } from "../settings/settings-api";

vi.mock("./orders-api", async () => {
  const actual = await vi.importActual<typeof import("./orders-api")>("./orders-api");
  return { ...actual, createOrder: vi.fn(), getOrder: vi.fn(), updateOrder: vi.fn() };
});
vi.mock("../settings/settings-api", async () => {
  const actual = await vi.importActual<typeof import("../settings/settings-api")>(
    "../settings/settings-api",
  );
  return { ...actual, getDocumentSettings: vi.fn() };
});
vi.mock("../products/products-api", async () => {
  const actual = await vi.importActual<typeof import("../products/products-api")>(
    "../products/products-api",
  );
  return { ...actual, listProducts: vi.fn().mockResolvedValue({ products: [], total: 0 }) };
});

const order: Order = {
  id: "order-1",
  document_number: "PED-00001",
  source_quote_id: null,
  status: "pending",
  cut_requested: false,
  currency: "USD",
  business_date: "2026-08-22",
  items_subtotal_minor: 1000,
  general_discount_minor: 0,
  tax_minor: 0,
  total_minor: 1000,
  paid_minor: 0,
  balance_minor: 1000,
  revision: 2,
  created_by: "owner",
  updated_by: "owner",
  created_at: "2026-08-22T00:00:00.000Z",
  updated_at: "2026-08-22T00:00:00.000Z",
  item_count: 1,
  expires_at: null,
  customer_id: null,
  customer_name_snapshot: "Cliente snapshot",
  contact_phone_snapshot: null,
  contact_email_snapshot: null,
  document_snapshot: null,
  address_snapshot: null,
  tax_enabled: false,
  tax_rate_basis_points: 0,
  payment_terms_snapshot: null,
  delivery_terms_snapshot: null,
  conditions_snapshot: null,
  notes: null,
  items: [
    {
      id: "item-1",
      order_id: "order-1",
      sort_order: 0,
      product_id: null,
      product_variant_id: null,
      category_name_snapshot: "Personalizado",
      product_name_snapshot: "Línea",
      variant_name_snapshot: null,
      description_snapshot: null,
      quantity: 1,
      listed_unit_price_minor: 1000,
      applied_unit_price_minor: 1000,
      quantity_discount_per_unit_minor: 0,
      manual_line_discount_minor: 0,
      gross_minor: 1000,
      quantity_discount_total_minor: 0,
      manual_line_discount_total_minor: 0,
      allocated_general_discount_minor: 0,
      taxable_minor: 1000,
      tax_minor: 0,
      line_total_minor: 1000,
      is_custom: true,
      created_at: "2026-08-22T00:00:00.000Z",
    },
  ],
};

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

const documentSettings: DocumentSettingsResponse = {
  tax_enabled: true,
  tax_rate_basis_points: 1600,
  default_payment_method: "Transferencia bancaria",
  default_delivery_note: "Entrega estimada según producción.",
  default_terms: "Presupuesto válido por 15 días.",
  revision: 3,
  sequences: [
    {
      document_type: "quote",
      prefix: "",
      next_value: 9,
      padding: 5,
      revision: 1,
      updated_at: "2026-08-27T12:00:00.000Z",
      has_issued_documents: true,
    },
    {
      document_type: "order",
      prefix: "",
      next_value: 16,
      padding: 5,
      revision: 2,
      updated_at: "2026-08-27T12:00:00.000Z",
      has_issued_documents: true,
    },
    {
      document_type: "receipt",
      prefix: "",
      next_value: 4,
      padding: 5,
      revision: 1,
      updated_at: "2026-08-27T12:00:00.000Z",
      has_issued_documents: false,
    },
  ],
  request_id: "request-documents",
};

async function addCustomLine(container: HTMLElement, name = "Línea prueba") {
  const customButton = [...container.querySelectorAll("button")].find((button) =>
    button.textContent?.includes("Personalizado"),
  );
  await act(async () => {
    (customButton as HTMLButtonElement | undefined)?.click();
    await Promise.resolve();
  });
  const nameInput = container.querySelector(".order-custom input");
  expect(nameInput).toBeTruthy();
  await act(async () => {
    setInputValue(nameInput as HTMLInputElement, name);
  });
  const addLine = [...container.querySelectorAll(".order-custom button")].find((button) =>
    button.textContent?.includes("Agregar línea"),
  );
  await act(async () => {
    (addLine as HTMLButtonElement | undefined)?.click();
    await Promise.resolve();
  });
}

afterEach(() => {
  vi.clearAllMocks();
  vi.mocked(listProducts).mockResolvedValue({ products: [], total: 0 });
  vi.mocked(getDocumentSettings).mockRejectedValue(new Error("settings unavailable"));
});

describe("NewOrderPage real editor", () => {
  it("renderiza alta operativa sin pagos, PDF ni imágenes demo", () => {
    const html = renderToStaticMarkup(
      <ToastProvider>
        <NewOrderPage mode="pedido" onBack={() => undefined} onSaved={() => undefined} />
      </ToastProvider>,
    );
    expect(html).toContain("Nuevo pedido");
    expect(html).toContain("Cliente");
    expect(html).toContain("Productos");
    expect(html).toContain("Guardar pedido");
    expect(html).not.toContain("Registrar pago");
    expect(html).not.toContain("Imagen para el PDF");
    expect(html).not.toContain("foto-1");
  });

  it("mantiene el catálogo cerrado hasta enfocar el buscador y oculta IDs internos", async () => {
    vi.mocked(listProducts).mockResolvedValue({
      products: [
        {
          id: "product-1",
          category_id: "category-internal-id",
          name: "Biombo Giratorio",
          slug: "biombo-giratorio",
          base_price_minor_usd: 8000,
          is_active: true,
          is_web_visible: true,
          web_available_quantity: null,
          revision: 1,
          created_at: "2026-08-22T00:00:00.000Z",
          updated_at: "2026-08-22T00:00:00.000Z",
          variant_count: 1,
        },
      ],
      total: 1,
    });
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <ToastProvider>
          <NewOrderPage mode="pedido" onBack={() => undefined} onSaved={() => undefined} />
        </ToastProvider>,
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    const input = container.querySelector('input[aria-label="Buscar producto"]');
    expect(input).toBeTruthy();
    expect(container.querySelector(".order-picker__accordion")).toBeNull();
    expect(container.textContent).not.toContain("Biombo Giratorio");

    await act(async () => (input as HTMLInputElement).focus());
    expect(container.querySelector(".order-picker__accordion")).not.toBeNull();
    expect(container.textContent).toContain("Biombo Giratorio");
    expect(container.textContent).not.toContain("category-internal-id");

    root.unmount();
    container.remove();
  });

  it("bloquea la edición si falla la hidratación y reintenta el pedido completo", async () => {
    vi.mocked(getOrder).mockRejectedValueOnce(new Error("offline")).mockResolvedValue(order);
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <ToastProvider>
          <NewOrderPage orderId="order-1" mode="pedido" onBack={vi.fn()} onSaved={vi.fn()} />
        </ToastProvider>,
      );
    });
    await act(async () => undefined);
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      "No se pudo cargar el pedido",
    );
    const retry = [...container.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("Reintentar carga del pedido"),
    );
    expect(retry).toBeTruthy();
    await act(async () => retry?.click());
    await act(async () => undefined);
    expect(container.textContent).toContain("Editar pedido");
    expect(
      [...container.querySelectorAll("input")].map((input) => (input as HTMLInputElement).value),
    ).toContain("Cliente snapshot");
    expect(getOrder).toHaveBeenCalledTimes(2);
    root.unmount();
    container.remove();
  });

  it("expone recarga explícita cuando guardar encuentra conflicto de revisión", async () => {
    vi.mocked(getOrder).mockResolvedValue(order);
    vi.mocked(updateOrder).mockRejectedValue(new OrderMutationError(409, "REVISION_CONFLICT"));
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <ToastProvider>
          <NewOrderPage orderId="order-1" mode="pedido" onBack={vi.fn()} onSaved={vi.fn()} />
        </ToastProvider>,
      );
    });
    await act(async () => undefined);
    const save = [...container.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("Guardar pedido"),
    );
    expect(save).toBeTruthy();
    await act(async () => save?.click());
    expect(container.textContent).toContain("Recargar versión");
    const reload = [...container.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("Recargar versión"),
    );
    expect(reload).toBeTruthy();
    await act(async () => reload?.click());
    await act(async () => undefined);
    expect(getOrder).toHaveBeenCalledTimes(2);
    root.unmount();
    container.remove();
  });

  it("conserva el IVA del pedido al editarlo y guardarlo", async () => {
    vi.mocked(getOrder).mockResolvedValue({
      ...order,
      tax_enabled: true,
      tax_rate_basis_points: 1600,
      tax_minor: 160,
      total_minor: 1160,
      balance_minor: 1160,
    });
    vi.mocked(updateOrder).mockResolvedValue(order);
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <ToastProvider>
          <NewOrderPage orderId="order-1" mode="pedido" onBack={vi.fn()} onSaved={vi.fn()} />
        </ToastProvider>,
      );
    });
    await act(async () => undefined);

    const summary = container.querySelector(".order-summary")?.textContent ?? "";
    expect(summary).toContain("IVA estimado");
    expect(summary).toContain(formatOrderMoney(160));
    expect(summary).toContain(formatOrderMoney(1160));
    const taxCheckbox = container.querySelector(
      '.order-summary input[type="checkbox"]',
    ) as HTMLInputElement | null;
    expect(taxCheckbox?.checked).toBe(true);

    const save = [...container.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("Guardar pedido"),
    );
    await act(async () => {
      (save as HTMLButtonElement).click();
      await Promise.resolve();
    });

    expect(updateOrder).toHaveBeenCalledWith(
      "order-1",
      2,
      expect.objectContaining({ tax_enabled: true, tax_rate_basis_points: 1600 }),
    );
    root.unmount();
    container.remove();
  });

  it("precarga el IVA de documentos al crear y lo envía al guardar", async () => {
    vi.mocked(getDocumentSettings).mockResolvedValue(documentSettings);
    vi.mocked(createOrder).mockResolvedValue(order);
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <ToastProvider>
          <NewOrderPage mode="pedido" onBack={vi.fn()} onSaved={vi.fn()} />
        </ToastProvider>,
      );
    });
    await act(async () => undefined);

    const taxCheckbox = container.querySelector(
      '.order-summary input[type="checkbox"]',
    ) as HTMLInputElement | null;
    expect(taxCheckbox?.checked).toBe(true);
    expect(container.textContent).toContain("Tasa IVA (%)");

    await addCustomLine(container);
    const save = [...container.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("Guardar pedido"),
    );
    await act(async () => {
      save?.click();
      await Promise.resolve();
    });

    expect(createOrder).toHaveBeenCalledWith(
      expect.objectContaining({ tax_enabled: true, tax_rate_basis_points: 1600 }),
    );
    root.unmount();
    container.remove();
  });

  it("guarda sin IVA si falla la configuración de documentos", async () => {
    vi.mocked(getDocumentSettings).mockRejectedValue(new Error("offline"));
    vi.mocked(createOrder).mockResolvedValue(order);
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <ToastProvider>
          <NewOrderPage mode="pedido" onBack={vi.fn()} onSaved={vi.fn()} />
        </ToastProvider>,
      );
    });
    await act(async () => undefined);

    const taxCheckbox = container.querySelector(
      '.order-summary input[type="checkbox"]',
    ) as HTMLInputElement | null;
    expect(taxCheckbox?.checked).toBe(false);

    await addCustomLine(container);
    const save = [...container.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("Guardar pedido"),
    );
    await act(async () => {
      save?.click();
      await Promise.resolve();
    });

    expect(createOrder).toHaveBeenCalledWith(
      expect.objectContaining({ tax_enabled: false, tax_rate_basis_points: 0 }),
    );
    root.unmount();
    container.remove();
  });

  it("bloquea guardar cuando la tasa de IVA supera 100%", async () => {
    vi.mocked(getDocumentSettings).mockResolvedValue(documentSettings);
    vi.mocked(createOrder).mockResolvedValue(order);
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <ToastProvider>
          <NewOrderPage mode="pedido" onBack={vi.fn()} onSaved={vi.fn()} />
        </ToastProvider>,
      );
    });
    await act(async () => undefined);

    const rateInput = [...container.querySelectorAll("input")].find((input) => {
      const label = input.closest(".publiex-field")?.querySelector("label");
      return label?.textContent?.includes("Tasa IVA");
    }) as HTMLInputElement | undefined;
    expect(rateInput).toBeTruthy();
    await act(async () => {
      setInputValue(rateInput!, "101.00");
    });

    await addCustomLine(container);
    const save = [...container.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("Guardar pedido"),
    );
    await act(async () => {
      save?.click();
      await Promise.resolve();
    });

    expect(container.textContent).toContain("La tasa de IVA debe estar entre 0% y 100%.");
    expect(createOrder).not.toHaveBeenCalled();
    root.unmount();
    container.remove();
  });

  it("conserva el borrador y no llama onSaved si el Worker rechaza el guardado", async () => {
    vi.mocked(getOrder).mockResolvedValue(order);
    vi.mocked(updateOrder).mockRejectedValue(new OrderMutationError(503, "SERVICE_UNAVAILABLE"));
    const onSaved = vi.fn();
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <ToastProvider>
          <NewOrderPage orderId="order-1" mode="pedido" onBack={vi.fn()} onSaved={onSaved} />
        </ToastProvider>,
      );
    });
    await act(async () => undefined);

    const save = [...container.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("Guardar pedido"),
    );
    expect(save).toBeTruthy();
    await act(async () => {
      (save as HTMLButtonElement).click();
      await Promise.resolve();
    });

    expect(onSaved).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Editar pedido");
    expect(container.textContent).toContain("No se pudo modificar el pedido");
    expect(
      [...container.querySelectorAll("input")].map((input) => (input as HTMLInputElement).value),
    ).toContain("Cliente snapshot");
    root.unmount();
    container.remove();
  });
});
