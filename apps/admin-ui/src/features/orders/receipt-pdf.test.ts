import { afterEach, describe, expect, it, vi } from "vitest";
import type { Receipt } from "@publiex/api-contract";

import { buildReceiptPdf, downloadPdfResult, downloadReceiptPdf } from "./receipt-pdf";

const baseReceipt: Receipt = {
  id: "receipt-1",
  document_number: "00042",
  order_id: "order-1",
  order_document_number: "PED-00042",
  order_status: "pending",
  customer_id: "customer-1",
  customer_name_snapshot: "María González",
  contact_phone_snapshot: "+584121234567",
  contact_email_snapshot: "maria@example.test",
  document_snapshot: null,
  address_snapshot: "Av. Bella Vista 123, Maracaibo",
  currency: "USD",
  business_date: "2026-08-28",
  items_subtotal_minor: 2500,
  general_discount_minor: 100,
  tax_enabled: false,
  tax_rate_basis_points: 0,
  tax_minor: 0,
  total_minor: 2400,
  paid_minor: 500,
  balance_minor: 1900,
  generated_for_payment_id: null,
  supersedes_receipt_id: null,
  created_by: "owner",
  created_at: "2026-08-28T12:00:00.000Z",
  items: [
    {
      id: "receipt-item-1",
      receipt_id: "receipt-1",
      sort_order: 0,
      category_name_snapshot: "Carteles",
      product_name_snapshot: "Cartel de bienvenida",
      variant_name_snapshot: null,
      description_snapshot: null,
      quantity: 2,
      unit_price_minor: 1250,
      discount_minor: 100,
      line_total_minor: 2400,
    },
  ],
};

describe("receipt PDF export", () => {
  it("genera un PDF A4 con nombre seguro y contenido final", async () => {
    const result = await buildReceiptPdf(baseReceipt);
    const text = new TextDecoder().decode(result.bytes);

    expect(result.filename).toBe("recibo-00042.pdf");
    expect(result.pageCount).toBe(1);
    expect(result.usedLogo).toBe(false);
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text).toContain("startxref");
    expect(text).toContain("%%EOF");
  });

  it("normaliza el nombre solicitado y evita rutas al descargar", async () => {
    const result = await buildReceiptPdf(baseReceipt, { filename: "../recibo cliente.PDF" });

    expect(result.filename).toBe("recibo-cliente.pdf");
  });

  it("divide recibos con muchas líneas sin perder el pie del documento", async () => {
    const receipt: Receipt = {
      ...baseReceipt,
      items: Array.from({ length: 60 }, (_, index) => ({
        ...baseReceipt.items[0]!,
        id: `receipt-item-${index + 1}`,
        sort_order: index,
        product_name_snapshot: `Producto ${index + 1} con una descripción suficientemente larga`,
      })),
    };

    const result = await buildReceiptPdf(receipt);
    const text = new TextDecoder().decode(result.bytes);

    expect(result.pageCount).toBeGreaterThan(1);
    expect(text.match(/\/Type \/Page \/Parent/g)?.length).toBe(result.pageCount);
    expect(text.match(/\(Producto\)/g)?.length).toBe(result.pageCount);
    expect(text).toContain("%%EOF");
  });

  it("no intenta descargar fuera del navegador", async () => {
    await expect(downloadReceiptPdf(baseReceipt)).resolves.toBeUndefined();
  });

  it("crea una descarga temporal y revoca su Blob sin llamar al API", async () => {
    const click = vi.fn();
    const createObjectURL = vi.fn(() => "blob:receipt-test");
    const revokeObjectURL = vi.fn();
    const fetchMock = vi.fn();
    vi.stubGlobal("document", {
      createElement: vi.fn(() => ({ href: "", download: "", click })),
    });
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("window", { setTimeout: (callback: () => void) => callback() });

    const result = await downloadReceiptPdf(baseReceipt);

    expect(result?.filename).toBe("recibo-00042.pdf");
    expect(createObjectURL).toHaveBeenCalledOnce();
    expect(click).toHaveBeenCalledOnce();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:receipt-test");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("descarga un resultado PDF ya generado sin volver a construirlo", () => {
    const click = vi.fn();
    const createObjectURL = vi.fn(() => "blob:result-test");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("document", {
      createElement: vi.fn(() => ({ href: "", download: "", click })),
    });
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });
    vi.stubGlobal("window", { setTimeout: (callback: () => void) => callback() });

    downloadPdfResult({
      bytes: new Uint8Array([37, 80, 68, 70]),
      filename: "recibo-00042.pdf",
      pageCount: 1,
      usedLogo: false,
    });

    expect(createObjectURL).toHaveBeenCalledOnce();
    expect(click).toHaveBeenCalledOnce();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:result-test");
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});
