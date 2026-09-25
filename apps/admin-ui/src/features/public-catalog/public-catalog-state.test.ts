import { describe, expect, it } from "vitest";

import type { CatalogProductDetail } from "@publiex/api-contract";

import {
  activeCatalogDiscount,
  availabilityLabel,
  buildWhatsAppMessage,
  cartItemFromProduct,
  cartLineTotal,
  cartTotal,
  formatCatalogMoney,
  formatCatalogProductPrice,
  leadTimeLabel,
  publicCatalogPath,
  publicCatalogSlug,
  selectCatalogVariant,
  shouldHandleCatalogLinkClick,
} from "./public-catalog-state";

const product: CatalogProductDetail = {
  id: "product-1",
  category_id: "category-1",
  category_name: "Carteleras",
  category_slug: "carteleras",
  name: "Hablador",
  slug: "hablador",
  description: "Descripción pública",
  base_price_minor_usd: 1_500,
  web_available_quantity: 4,
  lead_time_min_days: 2,
  lead_time_max_days: 4,
  lead_time_basis: "calendar_days",
  lead_time_note: null,
  variants: [
    {
      id: "variant-1",
      name: "Grande",
      price_minor_usd: 2_000,
      measurements_text: "20 x 30 cm",
      acrylic_thickness_mm: 3,
      acrylic_color: "Transparente",
    },
    {
      id: "variant-2",
      name: "Pequeño",
      price_minor_usd: 1_500,
      measurements_text: null,
      acrylic_thickness_mm: null,
      acrylic_color: null,
    },
  ],
  quantity_discounts: [
    { id: "discount-1", minimum_quantity: 5, amount_off_minor_usd: 100 },
    { id: "discount-2", minimum_quantity: 10, amount_off_minor_usd: 250 },
  ],
  images: [],
};

describe("public-catalog-state", () => {
  it("construye y lee rutas públicas sin aceptar segmentos ambiguos", () => {
    expect(publicCatalogPath("hablador grande")).toBe("/catalog/producto/hablador%20grande");
    expect(publicCatalogSlug("/catalog/producto/hablador%20grande")).toBe("hablador grande");
    expect(publicCatalogSlug("/producto/hablador")).toBe("hablador");
    expect(publicCatalogSlug("/catalog")).toBeNull();
    expect(publicCatalogSlug("/catalog/producto/")).toBeNull();
    expect(publicCatalogSlug("/catalog/producto/%E0%A4%A")).toBeNull();
  });

  it("deja el enlace nativo cuando el clic abre otra pestaña", () => {
    const plain = { metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, button: 0 };
    expect(shouldHandleCatalogLinkClick(plain)).toBe(true);
    expect(shouldHandleCatalogLinkClick({ ...plain, ctrlKey: true })).toBe(false);
    expect(shouldHandleCatalogLinkClick({ ...plain, metaKey: true })).toBe(false);
    expect(shouldHandleCatalogLinkClick({ ...plain, button: 1 })).toBe(false);
  });

  it("formatea USD, BsF y distingue un precio gratis", () => {
    expect(formatCatalogMoney(1_500, "USD", null)).toBe("$15.00");
    expect(formatCatalogMoney(1_500, "VES", 10_050)).toBe("1.507,50 BsF");
    expect(formatCatalogProductPrice(0, "USD", null)).toBe("Gratis");
    expect(formatCatalogProductPrice(0, "VES", 10_050)).toBe("Gratis");
  });

  it("selecciona descuentos por tramo y calcula totales sin importes negativos", () => {
    expect(activeCatalogDiscount(product.quantity_discounts, 1)).toBeNull();
    expect(activeCatalogDiscount(product.quantity_discounts, 5)?.id).toBe("discount-1");
    expect(activeCatalogDiscount(product.quantity_discounts, 12)?.id).toBe("discount-2");

    const item = cartItemFromProduct(product, "variant-1", 12);
    expect(item).toMatchObject({
      key: "product-1:variant-1",
      unitPriceMinorUsd: 2_000,
      quantity: 12,
    });
    expect(cartLineTotal(item)).toBe(21_000);
    expect(cartTotal([item, { ...item, key: "product-1:base", quantity: 1 }])).toBe(23_000);

    const zeroPrice = cartItemFromProduct(
      { ...product, base_price_minor_usd: 0, variants: [] },
      null,
      2,
    );
    expect(cartLineTotal(zeroPrice)).toBe(0);
  });

  it("expone etiquetas de disponibilidad y entrega consistentes", () => {
    expect(availabilityLabel(4)).toBe("4 disponibles");
    expect(availabilityLabel(0)).toBe("Por encargo");
    expect(availabilityLabel(null)).toBe("Por encargo");
    expect(leadTimeLabel(2, 4, "calendar_days")).toBe("2–4 días calendario");
    expect(leadTimeLabel(3, 3, "business_days")).toBe("3 días hábiles");
    expect(leadTimeLabel(null, null, "unspecified")).toBe("Tiempo de entrega por confirmar");
  });

  it("genera una consulta WhatsApp con datos públicos y variante seleccionada", () => {
    const item = cartItemFromProduct(product, "variant-1", 2);
    expect(selectCatalogVariant(product, "missing")?.id).toBe("variant-1");
    const message = buildWhatsAppMessage([item], cartTotal([item]), "USD", null);
    expect(message).toContain("Hablador (Grande) × 2 — $40.00");
    expect(message).toContain("Total estimado: $40.00");
    expect(message).not.toMatch(/password|token|secret|email|phone/i);
  });
});
