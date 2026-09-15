// @vitest-environment happy-dom

import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@publiex/ui";
import type { Quote } from "@publiex/api-contract";

import { QuoteCloseDialog, QuoteDetailPage } from "./QuoteDetailPage";
import { QuotePreview } from "./QuotePreview";
import { closeQuote, getQuote } from "./quotes-api";
import { convertQuoteToOrder } from "../orders/orders-api";

vi.mock("./quotes-api", () => ({
  closeQuote: vi.fn(),
  getQuote: vi.fn(),
  renumberQuote: vi.fn(),
  reopenQuote: vi.fn(),
  QuoteMutationError: class QuoteMutationError extends Error {
    readonly code = "REVISION_CONFLICT";
  },
}));

vi.mock("../orders/orders-api", () => ({
  convertQuoteToOrder: vi.fn(),
  OrderMutationError: class OrderMutationError extends Error {
    readonly code = "REVISION_CONFLICT";
  },
}));

afterEach(() => vi.unstubAllGlobals());
const reactGlobal = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };

beforeAll(() => {
  reactGlobal.IS_REACT_ACT_ENVIRONMENT = true;
});

afterAll(() => {
  delete reactGlobal.IS_REACT_ACT_ENVIRONMENT;
});

const quoteFixture: Quote = {
  id: "quote-1",
  document_number: "00001",
  status: "open",
  currency: "USD",
  business_date: "2026-08-22",
  expires_at: null,
  customer_id: null,
  customer_name_snapshot: "Cliente de prueba",
  contact_phone_snapshot: "555-0100",
  contact_email_snapshot: null,
  document_snapshot: null,
  address_snapshot: null,
  tax_enabled: false,
  tax_rate_basis_points: 0,
  payment_terms_snapshot: null,
  delivery_terms_snapshot: null,
  conditions_snapshot: null,
  notes: null,
  converted_order_id: null,
  closed_at: null,
  close_reason: null,
  items_subtotal_minor: 1000,
  general_discount_minor: 0,
  tax_minor: 0,
  total_minor: 1000,
  revision: 1,
  created_by: "owner",
  updated_by: "owner",
  created_at: "2026-08-22T00:00:00.000Z",
  updated_at: "2026-08-22T00:00:00.000Z",
  item_count: 1,
  items: [
    {
      id: "item-1",
      quote_id: "quote-1",
      sort_order: 0,
      product_id: null,
      product_variant_id: null,
      category_name_snapshot: "Personalizado",
      product_name_snapshot: "Servicio",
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

describe("QuoteCloseDialog", () => {
  it("enfoca la razón al abrir y Escape cierra restaurando el foco real", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    const trigger = document.createElement("button");
    trigger.id = "quote-close-trigger";
    document.body.append(trigger);
    trigger.focus();

    function Harness() {
      const [open, setOpen] = useState(true);
      return (
        <>
          <button id="reopen-dialog" type="button" onClick={() => setOpen(true)}>
            Abrir de nuevo
          </button>
          <QuoteCloseDialog
            open={open}
            reason=""
            saving={false}
            onReasonChange={vi.fn()}
            onClose={() => setOpen(false)}
            onConfirm={() => setOpen(false)}
          />
        </>
      );
    }

    await act(async () => {
      root.render(<Harness />);
    });
    expect(document.activeElement).toBe(document.getElementById("close-reason"));

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    await act(async () => {
      (container.querySelector("#reopen-dialog") as HTMLButtonElement).click();
    });
    const cancel = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("Cancelar"),
    ) as HTMLButtonElement;
    await act(async () => cancel.click());
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    await act(async () => root.unmount());
    trigger.remove();
    container.remove();
  });

  it("renderiza un diálogo modal accesible para confirmar el cierre", () => {
    const html = renderToStaticMarkup(
      <ToastProvider>
        <QuoteCloseDialog
          open
          reason="Cliente no confirmó"
          saving={false}
          onReasonChange={vi.fn()}
          onClose={vi.fn()}
          onConfirm={vi.fn()}
        />
      </ToastProvider>,
    );
    expect(html).toContain('role="dialog"');
    expect(html).toContain("Cerrar cotización");
    expect(html).toContain("Cliente no confirmó");
    expect(html).toContain("Confirmar cierre");
    expect(html).not.toContain("<main");
  });

  it("ignora Escape mientras confirma el cierre", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    const onClose = vi.fn();

    await act(async () => {
      root.render(
        <QuoteCloseDialog
          open
          reason=""
          saving
          onReasonChange={vi.fn()}
          onClose={onClose}
          onConfirm={vi.fn()}
        />,
      );
    });

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });

    expect(onClose).not.toHaveBeenCalled();
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    root.unmount();
    container.remove();
  });

  it("restaura el foco tras una confirmación exitosa de la página", async () => {
    vi.mocked(getQuote).mockResolvedValue(quoteFixture);
    vi.mocked(closeQuote).mockResolvedValue({
      ...quoteFixture,
      status: "closed",
      revision: 2,
      closed_at: "2026-08-22T01:00:00.000Z",
      close_reason: "No confirmó",
    });
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <ToastProvider>
          <QuoteDetailPage
            quoteId="quote-1"
            onBack={vi.fn()}
            onEdit={vi.fn()}
            onChanged={vi.fn()}
          />
        </ToastProvider>,
      );
      await Promise.resolve();
    });
    const trigger = container.querySelector("#quote-close-trigger") as HTMLButtonElement;
    trigger.focus();
    await act(async () => {
      trigger.click();
      await Promise.resolve();
    });
    const confirm = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("Confirmar cierre"),
    ) as HTMLButtonElement;
    await act(async () => {
      confirm.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(vi.mocked(closeQuote)).toHaveBeenCalledWith("quote-1", 1, { reason: null });
    expect(document.activeElement).toBe(container.querySelector("#quote-detail-title"));

    await act(async () => root.unmount());
    container.remove();
  });

  it("ofrece conversión real a pedido desde una cotización abierta", async () => {
    vi.mocked(getQuote).mockResolvedValue(quoteFixture);
    vi.mocked(convertQuoteToOrder).mockResolvedValue({ id: "order-1" } as never);
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <ToastProvider>
          <QuoteDetailPage
            quoteId="quote-1"
            onBack={vi.fn()}
            onEdit={vi.fn()}
            onChanged={vi.fn()}
          />
        </ToastProvider>,
      );
      await Promise.resolve();
    });
    const convert = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("Convertir en pedido"),
    ) as HTMLButtonElement;
    expect(convert).toBeTruthy();
    await act(async () => {
      convert.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(vi.mocked(convertQuoteToOrder)).toHaveBeenCalledWith("quote-1");

    await act(async () => root.unmount());
    container.remove();
  });

  it("mantiene Cambiar número dentro del detalle", async () => {
    vi.mocked(getQuote).mockResolvedValue(quoteFixture);
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <ToastProvider>
          <QuoteDetailPage
            quoteId="quote-1"
            onBack={vi.fn()}
            onEdit={vi.fn()}
            onChanged={vi.fn()}
          />
        </ToastProvider>,
      );
      await Promise.resolve();
    });

    const renumber = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("Cambiar número"),
    ) as HTMLButtonElement;
    expect(renumber).toBeTruthy();
    await act(async () => renumber.click());
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    expect(container.textContent).toContain("Cambiar número");

    await act(async () => root.unmount());
    container.remove();
  });

  it("muestra la revisión pendiente dentro del detalle de una cotización web sin cliente", async () => {
    vi.mocked(getQuote).mockResolvedValue({
      ...quoteFixture,
      source: "web",
      customer_name_snapshot: null,
    });
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <ToastProvider>
          <QuoteDetailPage
            quoteId="quote-1"
            onBack={vi.fn()}
            onEdit={vi.fn()}
            onChanged={vi.fn()}
          />
        </ToastProvider>,
      );
      await Promise.resolve();
    });

    expect(container.textContent).toContain("Pendiente de revisión");
    expect(container.textContent).toContain("Origen: Web");

    await act(async () => root.unmount());
    container.remove();
  });

  it("abre la vista previa del presupuesto desde el detalle", async () => {
    vi.mocked(getQuote).mockResolvedValue(quoteFixture);
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <ToastProvider>
          <QuoteDetailPage
            quoteId="quote-1"
            onBack={vi.fn()}
            onEdit={vi.fn()}
            onChanged={vi.fn()}
          />
        </ToastProvider>,
      );
      await Promise.resolve();
    });

    const preview = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("Vista previa PDF"),
    ) as HTMLButtonElement;
    expect(preview).toBeTruthy();
    await act(async () => preview.click());

    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    expect(container.textContent).toContain("Presupuesto");
    expect(container.textContent).toContain("Descargar PDF");
    expect(container.textContent).not.toContain("Guardar en documentos");
    expect(container.textContent).not.toContain("Documentos guardados");

    await act(async () => root.unmount());
    container.remove();
  });

  it("ofrece compartir por WhatsApp desde el preview cuando hay teléfono válido", () => {
    const html = renderToStaticMarkup(
      <ToastProvider>
        <QuotePreview
          open
          onClose={vi.fn()}
          quote={{ ...quoteFixture, contact_phone_snapshot: "+584141234567" }}
        />
      </ToastProvider>,
    );

    expect(html).toContain("Compartir por WhatsApp");
    expect(html).not.toContain("Abrir WhatsApp");
  });
});
