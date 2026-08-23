import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Order } from "@publiex/api-contract";

import { OrderDetailContent } from "./OrderDetailPage";

const order: Order = {
  id: "order-1",
  document_number: "PED-00001",
  source_quote_id: "quote-1",
  status: "pending",
  cut_requested: true,
  currency: "USD",
  business_date: "2026-08-22",
  items_subtotal_minor: 2500,
  general_discount_minor: 100,
  tax_minor: 0,
  total_minor: 2400,
  paid_minor: 0,
  balance_minor: 2400,
  revision: 2,
  created_by: "owner",
  updated_by: "owner",
  created_at: "2026-08-22T00:00:00.000Z",
  updated_at: "2026-08-22T00:00:00.000Z",
  item_count: 1,
  expires_at: null,
  customer_id: null,
  customer_name_snapshot: "Cliente",
  contact_phone_snapshot: null,
  contact_email_snapshot: null,
  document_snapshot: null,
  address_snapshot: null,
  tax_enabled: false,
  tax_rate_basis_points: 0,
  payment_terms_snapshot: null,
  delivery_terms_snapshot: null,
  conditions_snapshot: null,
  notes: "Nota interna",
  items: [
    {
      id: "item-1",
      order_id: "order-1",
      sort_order: 0,
      product_id: "product-1",
      product_variant_id: null,
      category_name_snapshot: "Carteles",
      product_name_snapshot: "Cartel",
      variant_name_snapshot: null,
      description_snapshot: null,
      quantity: 2,
      listed_unit_price_minor: 1250,
      applied_unit_price_minor: 1250,
      quantity_discount_per_unit_minor: 0,
      manual_line_discount_minor: 0,
      gross_minor: 2500,
      quantity_discount_total_minor: 0,
      manual_line_discount_total_minor: 0,
      allocated_general_discount_minor: 100,
      taxable_minor: 2400,
      tax_minor: 0,
      line_total_minor: 2400,
      is_custom: false,
      created_at: "2026-08-22T00:00:00.000Z",
    },
  ],
};

describe("OrderDetailContent", () => {
  it("muestra snapshots, líneas y resumen exactos sin pagos/recibos mock", () => {
    const html = renderToStaticMarkup(
      <OrderDetailContent
        order={order}
        onBack={vi.fn()}
        onEdit={vi.fn()}
        onStatus={vi.fn()}
        onCut={vi.fn()}
        saving={false}
      />,
    );
    expect(html).toContain("PED-00001");
    expect(html).toContain("Cliente");
    expect(html).toContain("Cartel");
    expect(html).toContain("$24.00");
    expect(html).toContain("Corte solicitado");
    expect(html).toContain("Marcar hecho");
    expect(html).not.toContain("Registrar pago");
    expect(html).not.toContain("Recibo");
  });
});
