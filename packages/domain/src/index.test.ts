import { describe, expect, it } from "vitest";

import { addMoney, isFree, money } from "./index";

describe("Money", () => {
  it("conserva importes exactos en unidades menores", () => {
    expect(money(1_050, "USD")).toEqual({ amountInMinorUnits: 1_050, currency: "USD" });
  });

  it("acepta cero como un precio valido y gratuito", () => {
    expect(isFree(money(0, "VES"))).toBe(true);
  });

  it("suma solo importes de la misma moneda", () => {
    expect(addMoney(money(100, "USD"), money(50, "USD"))).toEqual({
      amountInMinorUnits: 150,
      currency: "USD",
    });
    expect(() => addMoney(money(100, "USD"), money(50, "VES"))).toThrow(/monedas diferentes/);
  });

  it("rechaza decimales y enteros fuera del rango seguro", () => {
    expect(() => money(10.5, "USD")).toThrow(/entero seguro/);
    expect(() => money(Number.MAX_SAFE_INTEGER + 1, "USD")).toThrow(/entero seguro/);
  });
});
