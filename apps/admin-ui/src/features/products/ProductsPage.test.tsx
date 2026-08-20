import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ProductsPage } from "./ProductsPage";

describe("ProductsPage", () => {
  it("expone el catálogo conectado al estado remoto y la creación de productos", () => {
    const html = renderToString(<ProductsPage />);

    expect(html).toContain("Productos");
    expect(html).toContain("Nuevo producto");
    expect(html).toContain("Cargando productos");
    expect(html).toContain("Categorías");
  });
});
