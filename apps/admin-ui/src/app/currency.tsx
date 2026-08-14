import { useMemo, useState } from "react";
import type { ReactNode } from "react";

import { CurrencyContext, EXCHANGE_RATE, parseMoney, useCurrency } from "./currency-utils";
import type { CurrencyCode, CurrencyContextValue } from "./currency-utils";

const usdFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

const vesFormatter = new Intl.NumberFormat("es-VE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [currency, setCurrency] = useState<CurrencyCode>("USD");

  const value = useMemo<CurrencyContextValue>(() => {
    const format = (amount: number) => {
      if (amount === 0) {
        return "Gratis";
      }
      return currency === "VES"
        ? `${vesFormatter.format(amount * EXCHANGE_RATE)} BsF`
        : usdFormatter.format(amount);
    };
    const formatMoney = (amount: number) =>
      currency === "VES"
        ? `${vesFormatter.format(amount * EXCHANGE_RATE)} BsF`
        : usdFormatter.format(amount);
    return { currency, setCurrency, format, formatMoney };
  }, [currency]);

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function MoneyText({
  value,
  className = "",
  variant = "money",
}: {
  value: string | number;
  className?: string;
  variant?: "money" | "price";
}) {
  const { format, formatMoney } = useCurrency();
  const amount = typeof value === "number" ? value : parseMoney(value);
  const label = variant === "price" ? format(amount) : formatMoney(amount);
  return <span className={className}>{label}</span>;
}
