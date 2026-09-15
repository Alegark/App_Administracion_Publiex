// @vitest-environment happy-dom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@publiex/ui";
import type { QuoteSummary } from "@publiex/api-contract";

import { QuotesPage, QuoteListContent } from "./QuotesPage";
import { listQuotes } from "./quotes-api";
import { quoteCreatedFrom } from "./quote-list-window";

vi.mock("./quotes-api", async () => {
  const actual = await vi.importActual<typeof import("./quotes-api")>("./quotes-api");
  return { ...actual, listQuotes: vi.fn() };
});

const quote: QuoteSummary = {
  id: "quote-1",
  document_number: "00042",
  status: "open",
  currency: "USD",
  business_date: "2026-08-22",
  items_subtotal_minor: 2500,
  general_discount_minor: 100,
  tax_minor: 384,
  total_minor: 2784,
  revision: 3,
  created_by: "owner",
  updated_by: "owner",
  created_at: "2026-08-22T00:00:00.000Z",
  updated_at: "2026-08-22T00:00:00.000Z",
  item_count: 2,
  customer_name_snapshot: "Cliente Original",
};

const props = {
  quotes: [quote],
  filter: "all" as const,
  loading: false,
  error: null,
  onRetry: vi.fn(),
  onCreate: vi.fn(),
  onSelect: vi.fn(),
  onEdit: vi.fn(),
};

const reactGlobal = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };

beforeAll(() => {
  reactGlobal.IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  document.body.replaceChildren();
});

describe("QuotesPage rendered states", () => {
  it("calcula la ventana de visibilidad usando created_at y 30 días exactos", () => {
    expect(quoteCreatedFrom(new Date("2026-09-15T12:00:00.000Z"))).toBe("2026-08-16T12:00:00.000Z");
  });

  it("carga los últimos 30 días y permite consultar anteriores sin perder los filtros", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-15T12:00:00.000Z"));
    const older = { ...quote, id: "quote-older", document_number: "00041" };
    vi.mocked(listQuotes).mockResolvedValueOnce([quote]).mockResolvedValueOnce([quote, older]);
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <ToastProvider>
          <QuotesPage onNavigate={vi.fn()} />
        </ToastProvider>,
      );
    });
    await act(async () => undefined);

    expect(listQuotes).toHaveBeenCalledWith({
      q: undefined,
      createdFrom: "2026-08-16T12:00:00.000Z",
    });
    expect(container.textContent).toContain("Mostrar anteriores");
    expect(container.textContent).toContain("últimos 30 días");

    const toggle = [...container.querySelectorAll("button")].find(
      (button) => button.textContent?.trim() === "Mostrar anteriores",
    );
    expect(toggle).not.toBeNull();
    await act(async () => (toggle as HTMLButtonElement).click());
    await act(async () => undefined);

    expect(listQuotes).toHaveBeenLastCalledWith({ q: undefined, createdFrom: undefined });
    expect(container.textContent).toContain("00041");
    expect(container.textContent).toContain("todas las fechas");
    expect(toggle?.getAttribute("aria-pressed")).toBe("true");
    root.unmount();
  });

  it("renderiza la lista real con cliente y el menú de abiertas", () => {
    const html = renderToStaticMarkup(<QuoteListContent {...props} />);
    expect(html).toContain("00042");
    expect(html).toContain("2026-08-22");
    expect(html).toContain("2");
    expect(html).toContain("$27.84");
    expect(html).toContain("Abierta");
    expect(html).toContain("Cliente Original");
    expect(html).toContain("Más acciones");
    expect(html).not.toContain("operational-list__view");
    expect(html).not.toContain("Convertir");
    expect(html).not.toContain("PDF");
    expect(html).not.toContain("demo");
  });

  it("muestra Pasar a pedido y deja Ver como primera acción secundaria en abiertas", async () => {
    const onSelect = vi.fn();
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QuoteListContent {...props} onSelect={onSelect} onConvert={vi.fn()} onClose={vi.fn()} />,
      );
    });

    expect(container.querySelector(".operational-list__view")).toBeNull();
    expect(container.textContent).toContain("Pasar a pedido");

    const trigger = container.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]');
    expect(trigger).not.toBeNull();
    await act(async () => trigger?.click());

    const menuItems = [...container.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
    expect(menuItems.map((item) => item.textContent?.trim())).toEqual(["Ver", "Editar", "Cerrar"]);
    await act(async () => menuItems[0]?.click());
    expect(onSelect).toHaveBeenCalledWith("quote-1");

    await act(async () => root.unmount());
  });

  it("mantiene Ver visible y elimina el menú en cotizaciones cerradas o convertidas", () => {
    for (const status of ["converted", "closed"] as const) {
      const html = renderToStaticMarkup(
        <QuoteListContent
          {...props}
          quotes={[{ ...quote, status }]}
          onConvert={vi.fn()}
          onClose={vi.fn()}
        />,
      );
      expect(html).toContain("operational-list__view");
      expect(html).not.toContain("Más acciones");
    }
  });

  it("ofrece Cambiar número para cualquier estado de cotización", async () => {
    const onRenumber = vi.fn();
    for (const status of ["open", "converted", "closed"] as const) {
      const container = document.createElement("div");
      document.body.append(container);
      const root = createRoot(container);
      await act(async () => {
        root.render(
          <QuoteListContent
            {...props}
            quotes={[{ ...quote, status }]}
            onConvert={vi.fn()}
            onClose={vi.fn()}
            onRenumber={onRenumber}
          />,
        );
      });
      const trigger = container.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]');
      expect(trigger).not.toBeNull();
      await act(async () => trigger?.click());
      expect(container.textContent).toContain("Cambiar número");
      await act(async () => root.unmount());
    }
  });

  it("marca las cotizaciones web abiertas sin cliente y ofrece el filtro operativo", () => {
    const html = renderToStaticMarkup(
      <QuoteListContent
        {...props}
        quotes={[{ ...quote, source: "web", customer_name_snapshot: null }]}
        filter="web_pending"
      />,
    );
    expect(html).toContain("Web · Pendiente de revisión");
    expect(html).toContain("Sin cliente asignado");
  });

  it("renderiza loading, error con retry y empty con crear", () => {
    expect(renderToStaticMarkup(<QuoteListContent {...props} loading />)).toContain(
      'role="status"',
    );
    const errorHtml = renderToStaticMarkup(<QuoteListContent {...props} error="No disponible" />);
    expect(errorHtml).toContain('role="alert"');
    expect(errorHtml).toContain("Reintentar");
    const emptyHtml = renderToStaticMarkup(<QuoteListContent {...props} quotes={[]} />);
    expect(emptyHtml).toContain("Crear cotización");
  });
});
