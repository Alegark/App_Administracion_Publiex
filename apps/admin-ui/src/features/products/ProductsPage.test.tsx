import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@publiex/ui";

import { CurrencyProvider } from "../../app/currency";
import { ProductsPage } from "./ProductsPage";

const mockUseProducts = vi.hoisted(() => vi.fn());

vi.mock("./useProducts", async () => {
  const actual = await vi.importActual<typeof import("./useProducts")>("./useProducts");
  return { ...actual, useProducts: mockUseProducts };
});

const product = {
  id: "product-1",
  category_id: null,
  name: "Cartelera de acrílico",
  slug: "cartelera-de-acrilico",
  base_price_minor_usd: 0,
  is_active: true,
  is_web_visible: false,
  web_available_quantity: null,
  revision: 1,
  created_at: "2026-08-22T00:00:00.000Z",
  updated_at: "2026-08-22T00:00:00.000Z",
  variant_count: 2,
  cover_media: {
    media_id: "media-1",
    alt_text: "Cartelera frontal",
    width: 1200,
    height: 900,
  },
};

function loadingProducts() {
  return {
    status: "loading" as const,
    products: [],
    total: 0,
    limit: 12,
    offset: 0,
    query: "",
    visibility: "todos" as const,
    search: vi.fn(),
    clearSearch: vi.fn(),
    goToOffset: vi.fn(),
    changeVisibility: vi.fn(),
    retry: vi.fn(),
    replaceProduct: vi.fn(),
  };
}

function renderPage(): string {
  return renderToString(
    <ToastProvider>
      <CurrencyProvider>
        <ProductsPage />
      </CurrencyProvider>
    </ToastProvider>,
  );
}

describe("ProductsPage", () => {
  beforeEach(() => {
    mockUseProducts.mockReturnValue(loadingProducts());
  });

  it("expone tabs de sección y filtros con etiquetas íntegras", () => {
    const html = renderPage();

    expect(html).toContain("Sección de catálogo");
    expect(html).toContain("Filtrar productos");
    for (const label of [
      "Productos",
      "Categorías",
      "Todos",
      "En web",
      "Solo interno",
      "Por encargo",
    ]) {
      expect(html).toContain(label);
    }
  });

  it("muestra el estado de carga accesible antes del primer dato", () => {
    const html = renderPage();

    expect(html).toContain('role="status"');
    expect(html).toContain("Cargando productos…");
  });

  it("expone búsqueda etiquetada, acción principal y paginación ausente sin datos", () => {
    const html = renderPage();

    expect(html).toContain('aria-label="Buscar productos"');
    expect(html).toContain("Nuevo producto");
    expect(html).not.toContain("Paginación de productos");
    expect(html).not.toContain('role="table"');
  });

  it("presenta productos como tarjetas semánticas con detalles agrupados", () => {
    mockUseProducts.mockReturnValue({
      ...loadingProducts(),
      status: "ready" as const,
      products: [product],
      total: 1,
    });

    const html = renderPage();

    expect(html).toContain('class="product-grid"');
    expect(html).toContain('<article class="product-card">');
    expect(html).toContain("Cartelera de acrílico");
    expect(html).toContain('src="/api/v1/products/product-1/media/media-1/content"');
    expect(html).toContain('alt="Cartelera frontal"');
    expect(html).toContain('loading="lazy"');
    expect(html).toContain("Gratis");
    expect(html).toContain("2 variantes");
    expect(html).toContain("Por encargo");
    expect(html).toContain("Activo");
    expect(html).toContain("Solo interno");
    expect(html).toContain('class="publiex-switch__label">Activo</span>');
    expect(html).toContain('class="publiex-switch__label">Web</span>');
    expect(html).toContain('role="switch"');
    expect(html).toContain('aria-label="Desactivar “Cartelera de acrílico”"');
    expect(html).toContain('aria-label="Mostrar “Cartelera de acrílico” en la web"');
    expect(html).toContain("Editar");
    expect(html).toContain("Ver");
    expect(html).not.toContain('role="table"');
    expect(html).not.toContain('role="row"');
    expect(html).not.toContain('role="cell"');

    const card = html.slice(
      html.indexOf('<article class="product-card">'),
      html.indexOf("</article>") + 10,
    );
    expect(card.match(/Por encargo/g)).toHaveLength(1);
    expect(card.match(/Solo interno/g)).toHaveLength(1);
  });
});
