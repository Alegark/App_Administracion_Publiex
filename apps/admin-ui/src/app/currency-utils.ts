import { createContext, useContext } from "react";

export type CurrencyCode = "USD" | "VES";

export const EXCHANGE_RATE = 100.5;

export interface CurrencyContextValue {
  currency: CurrencyCode;
  setCurrency: (currency: CurrencyCode) => void;
  format: (value: number) => string;
  formatMoney: (value: number) => string;
}

export const CurrencyContext = createContext<CurrencyContextValue | null>(null);

export function useCurrency(): CurrencyContextValue {
  const value = useContext(CurrencyContext);
  if (!value) {
    throw new Error("useCurrency debe usarse dentro de <CurrencyProvider>.");
  }
  return value;
}

export function parseMoney(value: string): number {
  if (value === "Gratis" || value === "") {
    return 0;
  }
  const parsed = Number.parseFloat(value.replace(/[^0-9.-]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}
