import { describe, expect, it } from "vitest";
import { createElement } from "react";

import type { Product } from "@publiex/api-contract";
import { ToastProvider } from "@publiex/ui";
import { renderToString } from "react-dom/server";

import {
  buildProductRequest,
  parseProductKeywords,
  productToForm,
  ProductEditor,
} from "./ProductEditor";

const product: Product = {
  id: "product-1",
  legacy_id: null,
  category_id: "category-1",
  name: "Reparación de Cubos",
  slug: "reparacion-de-cubos",
  description: "Servicio",
  base_price_minor_usd: 1000,
  lead_time_min_days: 2,
  lead_time_max_days: 5,
  lead_time_basis: "calendar_days",
  lead_time_note: "Según disponibilidad",
  is_active: true,
  is_web_visible: true,
  web_available_quantity: 0,
  revision: 4,
  created_at: "2026-08-20T00:00:00.000Z",
  updated_at: "2026-08-20T00:00:00.000Z",
  variants: [
    {
      id: "variant-1",
      product_id: "product-1",
      sort_order: 1,
      name: "Pega",
      price_minor_usd: 0,
      measurements_text: "A medida",
      acrylic_thickness_mm: 2.7,
      acrylic_color: "Transparente",
      is_active: true,
    },
  ],
  quantity_discounts: [
    {
      id: "discount-1",
      product_id: "product-1",
      sort_order: 1,
      minimum_quantity: 10,
      amount_off_minor_usd: 50,
      is_active: true,
    },
  ],
  keywords: [
    {
      product_id: "product-1",
      sort_order: 1,
      value: "Reparación",
      normalized_value: "reparacion",
    },
  ],
};

describe("ProductEditor request mapping", () => {
  it("hydrates two-decimal money, free variants and offers from the product", () => {
    const form = productToForm(product);

    expect(form.base_price).toBe("10.00");
    expect(form.variants[0]?.price).toBe("0.00");
    expect(form.quantity_discounts[0]?.amount_off).toBe("0.50");
    expect(form.web_available_quantity).toBe("0");
    expect(form.variants[0]?.thickness).toBe("2.7");
    expect(form.keywords).toEqual(["Reparación"]);
  });

  it("parsea keywords por coma o línea sin perder acentos ni mayúsculas", () => {
    expect(parseProductKeywords("Pega, Reparación\nCUBOS acrílicos")).toEqual([
      "Pega",
      "Reparación",
      "CUBOS acrílicos",
    ]);
  });

  it("preserves zero and decimal amounts while mapping create requests", () => {
    const result = buildProductRequest(
      {
        name: "Servicio gratis",
        slug: "",
        category_id: "category-1",
        description: "",
        keywords: ["Servicio gratis", "Reparación"],
        base_price: "0.00",
        lead_time_min_days: "",
        lead_time_max_days: "",
        lead_time_basis: "unspecified",
        lead_time_note: "",
        is_active: true,
        is_web_visible: false,
        web_available_quantity: "0",
        variants: [
          {
            name: "Pega",
            price: "1.25",
            measurements: "",
            thickness: "2.7",
            color: "",
            is_active: true,
          },
        ],
        quantity_discounts: [{ minimum_quantity: "10", amount_off: "0.50", is_active: true }],
      },
      "create",
    );

    expect(result).toEqual({
      input: {
        name: "Servicio gratis",
        category_id: "category-1",
        description: null,
        base_price_minor_usd: 0,
        lead_time_min_days: null,
        lead_time_max_days: null,
        lead_time_basis: "unspecified",
        lead_time_note: null,
        is_active: true,
        is_web_visible: false,
        web_available_quantity: 0,
        variants: [
          {
            sort_order: 1,
            name: "Pega",
            price_minor_usd: 125,
            measurements_text: null,
            acrylic_thickness_mm: 2.7,
            acrylic_color: null,
            is_active: true,
          },
        ],
        quantity_discounts: [
          { sort_order: 1, minimum_quantity: 10, amount_off_minor_usd: 50, is_active: true },
        ],
        keywords: ["Servicio gratis", "Reparación"],
      },
    });
  });

  it("rechaza una precision de grosor mayor a tres decimales", () => {
    const result = buildProductRequest(
      {
        ...productToForm(product),
        variants: [{ ...productToForm(product).variants[0]!, thickness: "2.7001" }],
      },
      "edit",
      product,
    );

    expect(result).toEqual({
      error: "El grosor de la variante 1 debe tener hasta tres decimales.",
    });
  });

  it("rejects an empty name before the API call", () => {
    const result = buildProductRequest({ ...productToForm(product), name: "" }, "edit", product);

    expect(result).toEqual({ error: "El nombre es obligatorio." });
  });

  it("requires a slug on edit because the API does not accept an empty slug", () => {
    const result = buildProductRequest({ ...productToForm(product), slug: "" }, "edit", product);

    expect(result).toEqual({ error: "El slug no puede quedar vacío." });
  });

  it("rejects duplicate minimum quantities with a specific offer error", () => {
    const result = buildProductRequest(
      {
        ...productToForm(product),
        quantity_discounts: [
          { minimum_quantity: "10", amount_off: "0.50", is_active: true },
          { minimum_quantity: "10", amount_off: "0.75", is_active: true },
        ],
      },
      "edit",
      product,
    );

    expect(result).toEqual({
      error: "La cantidad mínima de la oferta 2 está duplicada. Usa una cantidad diferente.",
    });
  });

  it("rejects duplicate keywords after normalizing accents and spaces", () => {
    const result = buildProductRequest(
      {
        ...productToForm(product),
        keywords: ["Árbol", " arbol  "],
      },
      "edit",
      product,
    );

    expect(result).toEqual({ error: "La palabra clave 2 está duplicada." });
  });
});

describe("ProductEditor modes", () => {
  it("opens the create flow with a save action and a cancellation action", () => {
    const html = renderToString(
      createElement(
        ToastProvider,
        null,
        createElement(ProductEditor, {
          open: true,
          mode: "create",
          onClose: () => undefined,
          onSaved: () => undefined,
        }),
      ),
    );

    expect(html).toContain('aria-label="Nuevo producto"');
    expect(html).toContain("Cancelar");
    expect(html).toContain("Guardar producto");
  });

  it("opens edit with the same save contract and detail as read-only", () => {
    const editHtml = renderToString(
      createElement(
        ToastProvider,
        null,
        createElement(ProductEditor, {
          open: true,
          mode: "edit",
          product,
          onClose: () => undefined,
          onSaved: () => undefined,
        }),
      ),
    );
    const detailHtml = renderToString(
      createElement(
        ToastProvider,
        null,
        createElement(ProductEditor, {
          open: true,
          mode: "detail",
          product,
          onClose: () => undefined,
          onSaved: () => undefined,
        }),
      ),
    );

    expect(editHtml).toContain('aria-label="Editar producto"');
    expect(editHtml).toContain("Guardar producto");
    expect(detailHtml).toContain('aria-label="Detalle del producto"');
    expect(detailHtml).toContain("Cerrar");
    expect(detailHtml).not.toContain("Guardar producto");
  });
});
