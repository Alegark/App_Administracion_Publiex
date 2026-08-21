import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { WebPage } from "./WebPage";

describe("WebPage", () => {
  it("expone la gestión de banners y su estado de carga", () => {
    const html = renderToString(<WebPage />);

    expect(html).toContain("Página web");
    expect(html).toContain('aria-label="Banners"');
    expect(html).toContain("Agregar banner");
    expect(html).toContain("Cargando banners");
  });
});
