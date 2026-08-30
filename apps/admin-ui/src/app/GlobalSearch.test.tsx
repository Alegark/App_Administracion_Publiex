// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  CustomerSummary,
  OrderSummary,
  ProductSummary,
  QuoteSummary,
} from "@publiex/api-contract";

import {
  buildSearchGroups,
  customerResults,
  orderResults,
  productResults,
  quoteResults,
} from "./global-search-state";
import { GlobalSearch } from "./GlobalSearch";
import type { ProductListResult } from "../features/products/products-api";

const apiMocks = vi.hoisted(() => ({
  listCustomers: vi.fn(),
  listProducts: vi.fn(),
  listOrders: vi.fn(),
  listQuotes: vi.fn(),
}));

vi.mock("../features/customers/customers-api", () => ({
  listCustomers: apiMocks.listCustomers,
}));
vi.mock("../features/products/products-api", () => ({
  listProducts: apiMocks.listProducts,
}));
vi.mock("../features/orders/orders-api", () => ({
  listOrders: apiMocks.listOrders,
}));
vi.mock("../features/quotes/quotes-api", () => ({
  listQuotes: apiMocks.listQuotes,
}));

const fulfilled = <T,>(value: T): PromiseFulfilledResult<T> => ({
  status: "fulfilled",
  value,
});

const rejected = (reason = new Error("failed")): PromiseRejectedResult => ({
  status: "rejected",
  reason,
});

const customer: CustomerSummary = {
  id: "customer-1",
  type: "persona",
  name: "Carlos Martínez",
  legal_name: null,
  trade_name: null,
  phone: "+584121234567",
  order_count: 3,
  total_spend_minor: 21000,
  balance_minor: 3500,
  last_purchase_date: "2026-08-21",
  revision: 1,
  created_at: "2026-08-27T00:00:00.000Z",
  updated_at: "2026-08-27T00:00:00.000Z",
};

const product: ProductSummary = {
  id: "product-1",
  category_id: "category-1",
  name: "Cartelera",
  slug: "cartelera",
  base_price_minor_usd: 1000,
  is_active: true,
  is_web_visible: true,
  web_available_quantity: null,
  revision: 1,
  created_at: "2026-08-27T00:00:00.000Z",
  updated_at: "2026-08-27T00:00:00.000Z",
  variant_count: 0,
};

const order = {
  id: "order-1",
  document_number: "00001",
  source_quote_id: null,
  status: "pending",
  cut_requested: false,
  currency: "USD",
  business_date: "2026-08-27",
  items_subtotal_minor: 1000,
  general_discount_minor: 0,
  tax_minor: 0,
  total_minor: 1000,
  paid_minor: 0,
  balance_minor: 1000,
  revision: 1,
  created_by: "owner",
  updated_by: "owner",
  created_at: "2026-08-27T00:00:00.000Z",
  updated_at: "2026-08-27T00:00:00.000Z",
  item_count: 1,
} satisfies OrderSummary;

const quote = {
  id: "quote-1",
  document_number: "00001",
  status: "open",
  currency: "USD",
  business_date: "2026-08-27",
  items_subtotal_minor: 1000,
  general_discount_minor: 0,
  tax_minor: 0,
  total_minor: 1000,
  revision: 1,
  created_by: "owner",
  updated_by: "owner",
  created_at: "2026-08-27T00:00:00.000Z",
  updated_at: "2026-08-27T00:00:00.000Z",
  item_count: 1,
} satisfies QuoteSummary;

const productPage: ProductListResult = { products: [product], total: 1 };

describe("GlobalSearch", () => {
  it("agrupa resultados de clientes, pedidos, cotizaciones y productos", () => {
    const batch = buildSearchGroups([
      fulfilled([customer]),
      fulfilled(productPage),
      fulfilled([order]),
      fulfilled([quote]),
    ]);

    expect(batch.failures).toBe(0);
    expect(batch.allFailed).toBe(false);
    expect(batch.groups.map((group) => group.label)).toEqual([
      "Clientes",
      "Pedidos",
      "Cotizaciones",
      "Productos",
    ]);
    expect(customerResults([customer])[0]).toMatchObject({
      module: "Clientes",
      title: "Carlos Martínez",
      context: "+584121234567",
    });
    expect(orderResults([order])[0]?.title).toBe("#00001");
    expect(quoteResults([quote])[0]?.context).toContain("Abierta");
    expect(productResults([product])[0]?.module).toBe("Productos");
  });

  it("conserva resultados disponibles y marca fallos parciales", () => {
    const batch = buildSearchGroups([fulfilled([customer]), rejected(), rejected(), fulfilled([])]);

    expect(batch.failures).toBe(2);
    expect(batch.allFailed).toBe(false);
    expect(batch.groups.map((group) => group.label)).toEqual(["Clientes"]);
  });

  it("distingue fallo total y no abre resultados sin autorización o consulta", () => {
    const batch = buildSearchGroups([rejected(), rejected(), rejected(), rejected()]);
    expect(batch.allFailed).toBe(true);
    const html = renderToStaticMarkup(
      <GlobalSearch enabled={false} onNavigate={() => undefined} />,
    );
    expect(html).toContain('aria-label="Búsqueda global"');
    expect(html).not.toContain('role="listbox"');
  });

  describe("interacción", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      apiMocks.listCustomers.mockResolvedValue([customer]);
      apiMocks.listProducts.mockResolvedValue({ products: [], total: 0 });
      apiMocks.listOrders.mockResolvedValue([]);
      apiMocks.listQuotes.mockResolvedValue([]);
    });

    afterEach(() => {
      vi.useRealTimers();
      apiMocks.listCustomers.mockReset();
      apiMocks.listProducts.mockReset();
      apiMocks.listOrders.mockReset();
      apiMocks.listQuotes.mockReset();
    });

    it("entrega el identificador del resultado al seleccionar un registro", async () => {
      const container = document.createElement("div");
      document.body.append(container);
      const root = createRoot(container);
      const onNavigate = vi.fn();

      await act(async () => {
        root.render(<GlobalSearch enabled onNavigate={onNavigate} />);
      });
      const input = container.querySelector("input");
      expect(input).not.toBeNull();
      if (!input) throw new Error("No se encontró el campo de búsqueda");

      await act(async () => {
        const setNativeValue = Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          "value",
        )?.set;
        setNativeValue?.call(input, "Carlos");
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      });
      await act(async () => {
        vi.advanceTimersByTime(220);
        await Promise.resolve();
        await Promise.resolve();
      });

      const result = container.querySelector(".global-search__result");
      expect(result?.textContent).toContain("Carlos Martínez");
      await act(async () => {
        result?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      });
      expect(onNavigate).toHaveBeenCalledWith("Clientes", "customer-1");

      root.unmount();
      container.remove();
    });
  });
});
