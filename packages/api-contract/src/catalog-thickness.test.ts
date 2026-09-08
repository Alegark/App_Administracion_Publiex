import { describe, expect, it } from "vitest";

import { micrometersToMillimeters, millimetersToMicrometers } from "./catalog-thickness";

describe("conversion de espesores del catalogo", () => {
  it("conserva un espesor decimal de milimetros sin usar floats en Turso", () => {
    expect(millimetersToMicrometers(2.7)).toBe(2700);
    expect(micrometersToMillimeters(2700)).toBe(2.7);
  });

  it("rechaza valores negativos y precisiones mayores a tres decimales", () => {
    expect(() => millimetersToMicrometers(-1)).toThrow();
    expect(() => millimetersToMicrometers(2.7001)).toThrow();
  });
});
