export const CURRENCIES = ["USD", "VES", "USDT"] as const;

export type Currency = (typeof CURRENCIES)[number];

export interface Money {
  readonly amountInMinorUnits: number;
  readonly currency: Currency;
}

export function money(amountInMinorUnits: number, currency: Currency): Money {
  if (!Number.isSafeInteger(amountInMinorUnits)) {
    throw new TypeError("El importe debe ser un entero seguro en unidades menores.");
  }

  return Object.freeze({ amountInMinorUnits, currency });
}

export function addMoney(left: Money, right: Money): Money {
  if (left.currency !== right.currency) {
    throw new TypeError("No se pueden sumar importes de monedas diferentes.");
  }

  return money(left.amountInMinorUnits + right.amountInMinorUnits, left.currency);
}

export function isFree(value: Money): boolean {
  return value.amountInMinorUnits === 0;
}
