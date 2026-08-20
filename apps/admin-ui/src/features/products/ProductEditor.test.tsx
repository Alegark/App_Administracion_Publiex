import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ProductEditor } from "./ProductEditor";

const category = {
  id: "category-1",
  legacy_id: null,
  name: "Habladores",
  slug: "habladores",
  is_active: true,
  revision: 1,
  created_at: "2026-08-20T00:00:00.000Z",
  updated_at: "2026-08-20T00:00:00.000Z",
};

describe("ProductEditor", () => {
  it("organiza todas las secciones del producto sin mezclar imágenes", () => {
    const html = renderToString(
      <ProductEditor
        open
        mode="create"
        product={null}
        categories={[category]}
        onClose={() => undefined}
        onSaved={() => undefined}
      />,
    );

    expect(html).toContain("Nuevo producto");
    expect(html).toContain("Información general");
    expect(html).toContain("Variantes");
    expect(html).toContain("Palabras clave");
    expect(html).toContain("Ofertas por cantidad");
    expect(html).toContain("Mostrar en página web");
    expect(html).not.toContain("Subir imagen");
  });
});
