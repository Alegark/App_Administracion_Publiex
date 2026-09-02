import { describe, expect, it } from "vitest";

import { resolveCustomerNavigation } from "./customer-navigation";

describe("customer navigation intents", () => {
  it("opens the customer editor when the global Nuevo menu chooses Nuevo cliente", () => {
    expect(resolveCustomerNavigation("Nuevo cliente")).toEqual({
      module: "Clientes",
      intent: "create-customer",
    });
  });

  it("keeps ordinary customer navigation free of create intents", () => {
    expect(resolveCustomerNavigation("Clientes")).toEqual({
      module: "Clientes",
      intent: null,
    });
  });
});
