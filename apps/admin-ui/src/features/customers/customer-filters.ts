import type { CustomerListRequest } from "./customers-api";

export type CustomerQuickFilter = "todos" | "saldo" | "inactivos";
export type CustomerInactivityPreset = "none" | "3m" | "6m" | "12m" | "custom";

export interface CustomerAdvancedFilterDraft {
  readonly inactivity: CustomerInactivityPreset;
  readonly customBefore: string;
  readonly minSpend: string;
  readonly minOrders: string;
}

export interface CustomerAdvancedFilters {
  readonly inactive_months?: 3 | 6 | 12;
  readonly inactive_before?: string;
  readonly min_spend_minor?: number;
  readonly min_orders?: number;
}

export const EMPTY_CUSTOMER_ADVANCED_FILTERS: CustomerAdvancedFilters = {};

export const EMPTY_CUSTOMER_ADVANCED_DRAFT: CustomerAdvancedFilterDraft = {
  inactivity: "none",
  customBefore: "",
  minSpend: "",
  minOrders: "",
};

export function customerAdvancedDraftFromFilters(
  filters: CustomerAdvancedFilters,
): CustomerAdvancedFilterDraft {
  const inactivity: CustomerInactivityPreset =
    filters.inactive_before !== undefined
      ? "custom"
      : filters.inactive_months === 3
        ? "3m"
        : filters.inactive_months === 6
          ? "6m"
          : filters.inactive_months === 12
            ? "12m"
            : "none";

  return {
    inactivity,
    customBefore: filters.inactive_before ?? "",
    minSpend:
      filters.min_spend_minor === undefined ? "" : (filters.min_spend_minor / 100).toFixed(2),
    minOrders: filters.min_orders === undefined ? "" : String(filters.min_orders),
  };
}

const MAX_SPEND_MINOR = 1_000_000_000_000;
const MAX_ORDERS = 1_000_000;

function parseMoneyMinor(value: string): number | undefined {
  const normalized = value.trim().replace(",", ".");
  if (normalized === "") return 0;
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return undefined;
  const [whole = "0", fraction = ""] = normalized.split(".");
  const minor = Number(`${whole}${fraction.padEnd(2, "0")}`);
  return Number.isSafeInteger(minor) && minor <= MAX_SPEND_MINOR ? minor : undefined;
}

function parseOrders(value: string): number | undefined {
  const normalized = value.trim();
  if (normalized === "") return 0;
  if (!/^\d+$/.test(normalized)) return undefined;
  const parsed = Number(normalized);
  return Number.isSafeInteger(parsed) && parsed <= MAX_ORDERS ? parsed : undefined;
}

function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function parseCustomerAdvancedFilters(
  draft: CustomerAdvancedFilterDraft,
): { readonly filters: CustomerAdvancedFilters } | { readonly error: string } {
  const minSpend = parseMoneyMinor(draft.minSpend);
  if (minSpend === undefined) {
    return { error: "El gasto mínimo debe tener hasta dos decimales." };
  }

  const minOrders = parseOrders(draft.minOrders);
  if (minOrders === undefined) {
    return { error: "La cantidad mínima de pedidos debe ser un número entero." };
  }

  const filters: CustomerAdvancedFilters = {
    ...(minSpend > 0 ? { min_spend_minor: minSpend } : {}),
    ...(minOrders > 0 ? { min_orders: minOrders } : {}),
  };

  if (draft.inactivity === "3m" || draft.inactivity === "6m" || draft.inactivity === "12m") {
    return {
      filters: {
        ...filters,
        inactive_months: draft.inactivity === "3m" ? 3 : draft.inactivity === "6m" ? 6 : 12,
      },
    };
  }

  if (draft.inactivity === "custom") {
    if (!isCalendarDate(draft.customBefore)) {
      return { error: "Selecciona una fecha válida para el corte de inactividad." };
    }
    return { filters: { ...filters, inactive_before: draft.customBefore } };
  }

  return { filters };
}

export function customerListRequest(
  term: string,
  quickFilter: CustomerQuickFilter,
  advanced: CustomerAdvancedFilters,
): CustomerListRequest | undefined {
  const request = {} as {
    -readonly [Key in keyof CustomerListRequest]?: CustomerListRequest[Key];
  };
  const trimmed = term.trim();
  if (trimmed) request.q = trimmed;
  if (quickFilter === "saldo") request.balance = "positive";

  if (advanced.inactive_before) {
    request.inactive_before = advanced.inactive_before;
  } else if (advanced.inactive_months !== undefined) {
    request.inactive_months = advanced.inactive_months;
  } else if (quickFilter === "inactivos") {
    request.inactive_months = 6;
  }

  if (advanced.min_spend_minor !== undefined) {
    request.min_spend_minor = advanced.min_spend_minor;
  }
  if (advanced.min_orders !== undefined) request.min_orders = advanced.min_orders;

  return Object.keys(request).length > 0 ? request : undefined;
}

export function countCustomerAdvancedFilters(filters: CustomerAdvancedFilters): number {
  return [
    filters.inactive_before !== undefined || filters.inactive_months !== undefined,
    filters.min_spend_minor !== undefined,
    filters.min_orders !== undefined,
  ].filter(Boolean).length;
}
