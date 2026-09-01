import { describe, expect, it } from "vitest";

import { resolveProductNavigation } from "./product-navigation";

describe("product navigation intents", () => {
  it("opens the product editor when the global Nuevo menu chooses Nuevo producto", () => {
    expect(resolveProductNavigation("Nuevo producto")).toEqual({
      module: "Productos",
      intent: "create-product",
    });
  });

  it("keeps ordinary module navigation free of product-editor intents", () => {
    expect(resolveProductNavigation("Productos")).toEqual({
      module: "Productos",
      intent: null,
    });
  });
});
