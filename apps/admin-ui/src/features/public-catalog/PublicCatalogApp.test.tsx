import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PublicCatalogApp } from "./PublicCatalogApp";

describe("PublicCatalogApp", () => {
  it("renderiza un shell público separado del panel administrativo", () => {
    const html = renderToStaticMarkup(<PublicCatalogApp />);

    expect(html).toContain('class="public-catalog"');
    expect(html).toContain("Publiex Maracaibo");
    expect(html).toContain("Buscar productos");
    expect(html).toContain("Soluciones en acrílico hechas para tu negocio");
    expect(html).toContain('aria-label="Categorías de productos"');
    expect(html).toContain("Cargando productos");
    expect(html).toContain("Fabricación y soluciones en acrílico");
    expect(html).not.toContain("Resumen");
    expect(html).not.toContain("Sesión no validada");
  });
});
