import { describe, expect, it } from "vitest";

import {
  countCustomerAdvancedFilters,
  customerAdvancedDraftFromFilters,
  customerListRequest,
  EMPTY_CUSTOMER_ADVANCED_FILTERS,
  EMPTY_CUSTOMER_ADVANCED_DRAFT,
  parseCustomerAdvancedFilters,
} from "./customer-filters";

describe("customer advanced filters", () => {
  it("converts the draft to bounded server filters", () => {
    expect(
      parseCustomerAdvancedFilters({
        inactivity: "6m",
        customBefore: "",
        minSpend: "125,50",
        minOrders: "2",
      }),
    ).toEqual({
      filters: {
        inactive_months: 6,
        min_spend_minor: 12550,
        min_orders: 2,
      },
    });
    expect(parseCustomerAdvancedFilters(EMPTY_CUSTOMER_ADVANCED_DRAFT)).toEqual({ filters: {} });
  });

  it("requires a real date for a custom inactivity cutoff", () => {
    expect(
      parseCustomerAdvancedFilters({
        ...EMPTY_CUSTOMER_ADVANCED_DRAFT,
        inactivity: "custom",
        customBefore: "2026-02-30",
      }),
    ).toEqual({ error: "Selecciona una fecha válida para el corte de inactividad." });
  });

  it("rejects malformed thresholds instead of sending ambiguous values", () => {
    expect(
      parseCustomerAdvancedFilters({ ...EMPTY_CUSTOMER_ADVANCED_DRAFT, minSpend: "1.234" }),
    ).toEqual({ error: "El gasto mínimo debe tener hasta dos decimales." });
    expect(
      parseCustomerAdvancedFilters({ ...EMPTY_CUSTOMER_ADVANCED_DRAFT, minOrders: "2.5" }),
    ).toEqual({ error: "La cantidad mínima de pedidos debe ser un número entero." });
  });

  it("combines quick and advanced filters without client-side filtering", () => {
    expect(
      customerListRequest("  Ana  ", "saldo", {
        inactive_months: 3,
        min_spend_minor: 12550,
        min_orders: 2,
      }),
    ).toEqual({
      q: "Ana",
      balance: "positive",
      inactive_months: 3,
      min_spend_minor: 12550,
      min_orders: 2,
    });
    expect(customerListRequest("", "inactivos", EMPTY_CUSTOMER_ADVANCED_FILTERS)).toEqual({
      inactive_months: 6,
    });
    expect(customerListRequest("", "inactivos", { inactive_before: "2026-02-28" })).toEqual({
      inactive_before: "2026-02-28",
    });
    expect(customerListRequest("", "todos", EMPTY_CUSTOMER_ADVANCED_FILTERS)).toBeUndefined();
  });

  it("counts only the filters represented in the request", () => {
    expect(countCustomerAdvancedFilters({})).toBe(0);
    expect(countCustomerAdvancedFilters({ min_orders: 2 })).toBe(1);
    expect(countCustomerAdvancedFilters({ inactive_months: 6, min_spend_minor: 100 })).toBe(2);
  });

  it("restores an applied filter set when the draft is cancelled", () => {
    expect(
      customerAdvancedDraftFromFilters({
        inactive_before: "2026-02-28",
        min_spend_minor: 12550,
        min_orders: 2,
      }),
    ).toEqual({
      inactivity: "custom",
      customBefore: "2026-02-28",
      minSpend: "125.50",
      minOrders: "2",
    });
  });
});
