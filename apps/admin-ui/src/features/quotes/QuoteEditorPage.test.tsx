import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@publiex/ui";

import { QuoteEditorPage } from "./QuoteEditorPage";
import { createEmptyDraft } from "./quote-state";

describe("QuoteEditorPage rendered contract", () => {
  it("renderiza alta full-page con campos monetarios y resumen, sin acciones ajenas", () => {
    const html = renderToStaticMarkup(
      <ToastProvider>
        <QuoteEditorPage
          mode="create"
          onBack={vi.fn()}
          onSaved={vi.fn()}
          initialDraft={createEmptyDraft()}
        />
      </ToastProvider>,
    );
    expect(html).toContain("Nueva cotización");
    expect(html).toContain("Cliente");
    expect(html).toContain("Cliente existente");
    expect(html).toContain("Contacto temporal");
    expect(html).toContain("Sin cliente");
    expect(html).toContain("Productos");
    expect(html).toContain("Fecha de negocio");
    expect(html).toContain("Descuento general");
    expect(html).toContain("IVA");
    expect(html).toContain("Resumen");
    expect(html).toContain("$0.00");
    expect(html).not.toContain("Pago registrado");
    expect(html).not.toContain("PDF");
    expect(html).not.toContain("Imagen");
    expect(html).not.toContain("Cambiar número");
    expect(html).not.toContain("<select");
    expect(html).not.toContain("<main");
  });

  it("renderiza edición identificable y conserva acciones de cancelar/guardar", () => {
    const html = renderToStaticMarkup(
      <ToastProvider>
        <QuoteEditorPage
          mode="edit"
          quoteId="quote-1"
          onBack={vi.fn()}
          onSaved={vi.fn()}
          initialDraft={{ ...createEmptyDraft(), customerName: "Cliente existente" }}
        />
      </ToastProvider>,
    );
    expect(html).toContain("Editar cotización");
    expect(html).toContain("Cliente existente");
    expect(html).toContain("Cancelar");
    expect(html).toContain("Cambiar número");
    expect(html).toContain("Guardar cambios");
  });
});
