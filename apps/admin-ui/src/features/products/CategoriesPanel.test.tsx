import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CategoriesPanel } from "./CategoriesPanel";

describe("CategoriesPanel", () => {
  it("expone el apartado de categorías y sus acciones principales", () => {
    const html = renderToString(<CategoriesPanel />);

    expect(html).toContain("Categorías");
    expect(html).toContain("Nueva categoría");
    expect(html).toContain('aria-label="Lista de categorías"');
  });
});
