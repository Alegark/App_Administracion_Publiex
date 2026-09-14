// @vitest-environment happy-dom

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { QuoteNumberDialog } from "./QuoteNumberDialog";

describe("QuoteNumberDialog", () => {
  it("muestra el número anterior/nuevo, razón y advertencias históricas", () => {
    const html = renderToStaticMarkup(
      <QuoteNumberDialog
        open
        quote={{ document_number: "COT-00150", status: "converted" }}
        newNumber="151"
        reason="Corrección del consecutivo"
        saving={false}
        onNewNumberChange={vi.fn()}
        onReasonChange={vi.fn()}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );
    expect(html).toContain("Cambiar número");
    expect(html).toContain("COT-00150");
    expect(html).toContain("151");
    expect(html).toContain("Corrección del consecutivo");
    expect(html).toContain("El número de pedido no cambia");
    expect(html).toContain("PDF o mensaje anterior conserva el número previo");
  });
});
