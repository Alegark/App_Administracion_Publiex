import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { QuoteSummary } from "@publiex/api-contract";

import { QuoteListContent } from "./QuotesPage";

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

describe("QuotesPage rendered states", () => {
  it("renderiza la lista real con cliente sin acciones no configuradas", () => {
    const html = renderToStaticMarkup(<QuoteListContent {...props} />);
    expect(html).toContain("00042");
    expect(html).toContain("2026-08-22");
    expect(html).toContain("2");
    expect(html).toContain("$27.84");
    expect(html).toContain("Abierta");
    expect(html).toContain("Cliente Original");
    expect(html).toContain("Ver");
    expect(html).toContain("Más acciones");
    expect(html).not.toContain("Convertir");
    expect(html).not.toContain("PDF");
    expect(html).not.toContain("demo");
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
