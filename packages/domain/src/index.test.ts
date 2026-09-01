import { describe, expect, it } from "vitest";

import { addMoney, calculateQuote, isFree, money, type QuoteCalculationInput } from "./index";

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

describe("Quote calculation", () => {
  it("conserva Gratis y limita descuentos de linea sin negativos", () => {
    const result = calculateQuote({
      lines: [
        {
          sort_order: 0,
          listed_unit_price_minor: 0,
          quantity: 2,
          quantity_discount_per_unit_minor: 50,
          manual_line_discount_minor: 30,
        },
      ],
      general_discount_minor: 100,
      tax_enabled: false,
      tax_rate_basis_points: 0,
    });

    expect(result.currency).toBe("USD");
    expect(result.items_subtotal_minor).toBe(0);
    expect(result.general_discount_minor).toBe(0);
    expect(result.lines[0]).toMatchObject({
      applied_unit_price_minor: 0,
      gross_minor: 0,
      quantity_discount_total_minor: 0,
      manual_line_discount_total_minor: 0,
      line_total_minor: 0,
    });
    expect(result.total_minor).toBe(0);
  });

  it("capa el descuento por cantidad al unitario y el ajuste manual al neto", () => {
    const result = calculateQuote({
      lines: [
        {
          sort_order: 0,
          listed_unit_price_minor: 100,
          applied_unit_price_minor: 80,
          quantity: 2,
          quantity_discount_per_unit_minor: 200,
          manual_line_discount_minor: 50,
        },
      ],
      general_discount_minor: 0,
      tax_enabled: false,
      tax_rate_basis_points: 0,
    });

    expect(result.lines[0]).toMatchObject({
      applied_unit_price_minor: 80,
      quantity_discount_per_unit_minor: 80,
      quantity_discount_total_minor: 160,
      manual_line_discount_total_minor: 0,
      taxable_minor: 0,
      line_total_minor: 0,
    });
  });

  it("devuelve el ajuste manual de linea como componente aplicado", () => {
    const result = calculateQuote({
      lines: [
        {
          sort_order: 0,
          listed_unit_price_minor: 100,
          quantity: 1,
          quantity_discount_per_unit_minor: 20,
          manual_line_discount_minor: 40,
        },
      ],
      general_discount_minor: 0,
      tax_enabled: false,
      tax_rate_basis_points: 0,
    });

    expect(result.lines[0]?.manual_line_discount_minor).toBe(40);
    expect(result.lines[0]?.manual_line_discount_total_minor).toBe(40);
  });

  it("aplica el mayor resto con desempate por sort_order y calcula IVA", () => {
    const input: QuoteCalculationInput = {
      lines: [
        {
          sort_order: 2,
          listed_unit_price_minor: 101,
          quantity: 1,
          quantity_discount_per_unit_minor: 1,
          manual_line_discount_minor: 0,
        },
        {
          sort_order: 1,
          listed_unit_price_minor: 100,
          quantity: 1,
          quantity_discount_per_unit_minor: 0,
          manual_line_discount_minor: 0,
        },
      ],
      general_discount_minor: 1,
      tax_enabled: true,
      tax_rate_basis_points: 1600,
    };

    const result = calculateQuote(input);

    expect(result.items_subtotal_minor).toBe(200);
    expect(result.general_discount_minor).toBe(1);
    expect(result.lines.map((line) => line.allocated_general_discount_minor)).toEqual([0, 1]);
    expect(result.lines.map((line) => line.taxable_minor)).toEqual([100, 99]);
    expect(result.tax_minor).toBe(31);
    expect(result.total_minor).toBe(230);
  });

  it("excluye lineas Gratis del reparto y capa el descuento general al subtotal", () => {
    const result = calculateQuote({
      lines: [
        { sort_order: 0, listed_unit_price_minor: 0, quantity: 1 },
        { sort_order: 1, listed_unit_price_minor: 100, quantity: 1 },
      ],
      general_discount_minor: 500,
      tax_enabled: false,
      tax_rate_basis_points: 0,
    });

    expect(result.items_subtotal_minor).toBe(100);
    expect(result.general_discount_minor).toBe(100);
    expect(result.lines.map((line) => line.allocated_general_discount_minor)).toEqual([0, 100]);
    expect(result.total_minor).toBe(0);
  });

  it("rechaza importes que no son enteros seguros", () => {
    expect(() =>
      calculateQuote({
        currency: "VES",
        lines: [{ sort_order: 0, listed_unit_price_minor: 1, quantity: 1 }],
        general_discount_minor: 0,
        tax_enabled: false,
        tax_rate_basis_points: 0,
      }),
    ).toThrow(/moneda documental/);
    expect(() =>
      calculateQuote({
        lines: [{ sort_order: 0, listed_unit_price_minor: 1, quantity: 1 }],
        general_discount_minor: 0,
        tax_enabled: true,
        tax_rate_basis_points: 10_001,
      }),
    ).toThrow(/basis points/);
    expect(() =>
      calculateQuote({
        lines: [{ sort_order: 0, listed_unit_price_minor: 1.5, quantity: 1 }],
        general_discount_minor: 0,
        tax_enabled: false,
        tax_rate_basis_points: 0,
      }),
    ).toThrow(/entero seguro/);
    expect(() =>
      calculateQuote({
        lines: [{ sort_order: 0, listed_unit_price_minor: Number.MAX_SAFE_INTEGER, quantity: 2 }],
        general_discount_minor: 0,
        tax_enabled: false,
        tax_rate_basis_points: 0,
      }),
    ).toThrow(/rango entero seguro/);
    expect(() =>
      calculateQuote({
        lines: [
          { sort_order: 0, listed_unit_price_minor: 1, quantity: 1 },
          { sort_order: 0, listed_unit_price_minor: 1, quantity: 1 },
        ],
        general_discount_minor: 0,
        tax_enabled: false,
        tax_rate_basis_points: 0,
      }),
    ).toThrow(/sort_order duplicados/);
  });
});
