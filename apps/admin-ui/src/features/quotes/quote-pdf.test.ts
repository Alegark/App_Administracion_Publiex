import { afterEach, describe, expect, it, vi } from "vitest";
import type { Quote } from "@publiex/api-contract";

import { buildQuotePdf, downloadQuotePdf } from "./quote-pdf";

const baseQuote: Quote = {
  id: "quote-1",
  document_number: "00042",
  status: "open",
  currency: "USD",
  business_date: "2026-08-31",
  expires_at: "2026-09-03",
  customer_id: "customer-1",
  customer_name_snapshot: "María González",
  contact_phone_snapshot: "+584121234567",
  contact_email_snapshot: "maria@example.test",
  document_snapshot: null,
  address_snapshot: "Av. Bella Vista 123, Maracaibo",
  tax_enabled: true,
  tax_rate_basis_points: 1600,
  payment_terms_snapshot: "50% de anticipo",
  delivery_terms_snapshot: "5 días hábiles",
  conditions_snapshot: "Precios sujetos a aprobación final.",
  notes: "Referencia de diseño incluida.",
  converted_order_id: null,
  closed_at: null,
  close_reason: null,
  items_subtotal_minor: 2500,
  general_discount_minor: 100,
  tax_minor: 384,
  total_minor: 2784,
  revision: 2,
  created_by: "owner",
  updated_by: "owner",
  created_at: "2026-08-31T12:00:00.000Z",
  updated_at: "2026-08-31T12:00:00.000Z",
  item_count: 1,
  items: [
    {
      id: "quote-item-1",
      quote_id: "quote-1",
      sort_order: 0,
      product_id: "product-1",
      product_variant_id: null,
      category_name_snapshot: "Carteles",
      product_name_snapshot: "Cartel de bienvenida",
      variant_name_snapshot: "Acrílico",
      description_snapshot: "Impresión a color",
      quantity: 2,
      listed_unit_price_minor: 1250,
      applied_unit_price_minor: 1250,
      quantity_discount_per_unit_minor: 0,
      manual_line_discount_minor: 50,
      gross_minor: 2500,
      quantity_discount_total_minor: 0,
      manual_line_discount_total_minor: 100,
      allocated_general_discount_minor: 100,
      taxable_minor: 2300,
      tax_minor: 384,
      line_total_minor: 2784,
      is_custom: false,
      created_at: "2026-08-31T12:00:00.000Z",
    },
  ],
};

describe("quote PDF export", () => {
  it("genera un presupuesto A4 desde el snapshot, con condiciones y nombre seguro", async () => {
    const result = await buildQuotePdf(baseQuote);
    const text = new TextDecoder().decode(result.bytes);

    expect(result.filename).toBe("presupuesto-00042.pdf");
    expect(result.pageCount).toBe(1);
    expect(result.usedLogo).toBe(false);
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text).toContain("Presupuesto");
    expect(text).toContain("Abierta");
    expect(text).toContain("Forma de pago");
    expect(text).not.toContain("Pagado");
    expect(text).not.toContain("Pendiente");
    expect(text).toContain("%%EOF");
  });

  it("no intenta descargar fuera del navegador", async () => {
    await expect(downloadQuotePdf(baseQuote)).resolves.toBeUndefined();
  });

  it("añade una segunda página solo con referencias visuales cargadas", async () => {
    vi.stubGlobal("document", {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({ drawImage: vi.fn() }),
        toDataURL: () => "data:image/jpeg;base64,AA==",
      }),
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        blob: async () => new Blob(["image"], { type: "image/png" }),
      })),
    );
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(async () => ({ width: 320, height: 180, close: vi.fn() })),
    );

    const result = await buildQuotePdf(baseQuote, {
      referenceImages: [
        {
          url: "/api/v1/products/product-1/media/media-1/content",
          label: "Cartel de bienvenida · portada",
        },
      ],
    });
    const text = new TextDecoder().decode(result.bytes);

    expect(result.pageCount).toBe(2);
    expect(text).toContain("Referencias visuales");
    expect(text).toContain("Cartel de bienvenida");
    expect(text.match(/\/Type \/Page \/Parent/g)?.length).toBe(2);
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});
