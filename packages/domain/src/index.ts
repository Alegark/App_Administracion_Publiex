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

export interface QuoteCalculationLineInput {
  readonly sort_order: number;
  readonly listed_unit_price_minor: number;
  readonly applied_unit_price_minor?: number;
  readonly quantity: number;
  readonly quantity_discount_per_unit_minor?: number;
  readonly manual_line_discount_minor?: number;
}

export interface QuoteCalculationInput {
  readonly currency?: string;
  readonly lines: readonly QuoteCalculationLineInput[];
  readonly general_discount_minor: number;
  readonly tax_enabled: boolean;
  readonly tax_rate_basis_points: number;
}

export interface QuoteCalculationLine {
  readonly sort_order: number;
  readonly listed_unit_price_minor: number;
  readonly applied_unit_price_minor: number;
  readonly quantity: number;
  readonly quantity_discount_per_unit_minor: number;
  readonly manual_line_discount_minor: number;
  readonly gross_minor: number;
  readonly quantity_discount_total_minor: number;
  readonly manual_line_discount_total_minor: number;
  readonly allocated_general_discount_minor: number;
  readonly taxable_minor: number;
  readonly tax_minor: number;
  readonly line_total_minor: number;
}

export interface QuoteCalculation {
  readonly currency: "USD";
  readonly lines: readonly QuoteCalculationLine[];
  readonly items_subtotal_minor: number;
  readonly general_discount_minor: number;
  readonly tax_enabled: boolean;
  readonly tax_rate_basis_points: number;
  readonly tax_minor: number;
  readonly total_minor: number;
}

export class QuoteCalculationError extends Error {
  constructor(message = "La cotizacion contiene importes no validos.") {
    super(message);
    this.name = "QuoteCalculationError";
  }
}

const MAX_SAFE_INTEGER_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);

function assertSafeNonNegativeInteger(value: number, field: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new QuoteCalculationError(`${field} debe ser un entero seguro no negativo.`);
  }
}

function assertSafePositiveInteger(value: number, field: string): void {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new QuoteCalculationError(`${field} debe ser un entero seguro positivo.`);
  }
}

function asSafeNumber(value: bigint, field: string): number {
  if (value < 0n || value > MAX_SAFE_INTEGER_BIGINT) {
    throw new QuoteCalculationError(`${field} excede el rango entero seguro.`);
  }
  return Number(value);
}

function minor(value: number): bigint {
  return BigInt(value);
}

export function calculateQuote(input: QuoteCalculationInput): QuoteCalculation {
  if (!input || typeof input !== "object") {
    throw new QuoteCalculationError("La cotizacion no es valida.");
  }
  if (input.currency !== undefined && input.currency !== "USD") {
    throw new QuoteCalculationError("La moneda documental debe ser USD.");
  }
  if (!Array.isArray(input.lines) || input.lines.length === 0) {
    throw new QuoteCalculationError("La cotizacion debe tener al menos una linea.");
  }
  if (typeof input.tax_enabled !== "boolean") {
    throw new QuoteCalculationError("tax_enabled no es valido.");
  }
  assertSafeNonNegativeInteger(input.general_discount_minor, "general_discount_minor");
  assertSafeNonNegativeInteger(input.tax_rate_basis_points, "tax_rate_basis_points");
  if (input.tax_rate_basis_points > 10_000) {
    throw new QuoteCalculationError(
      "tax_rate_basis_points debe estar entre 0 y 10000 basis points.",
    );
  }

  const seenOrders = new Set<number>();
  const lines = input.lines.map((line) => {
    assertSafeNonNegativeInteger(line.sort_order, "sort_order");
    if (seenOrders.has(line.sort_order)) {
      throw new QuoteCalculationError("No se permiten sort_order duplicados.");
    }
    seenOrders.add(line.sort_order);
    assertSafeNonNegativeInteger(line.listed_unit_price_minor, "listed_unit_price_minor");
    assertSafePositiveInteger(line.quantity, "quantity");
    const applied = line.applied_unit_price_minor ?? line.listed_unit_price_minor;
    const quantityDiscount = line.quantity_discount_per_unit_minor ?? 0;
    const manualDiscount = line.manual_line_discount_minor ?? 0;
    assertSafeNonNegativeInteger(applied, "applied_unit_price_minor");
    assertSafeNonNegativeInteger(quantityDiscount, "quantity_discount_per_unit_minor");
    assertSafeNonNegativeInteger(manualDiscount, "manual_line_discount_minor");

    const appliedMinor = minor(applied);
    const quantityMinor = minor(line.quantity);
    const gross = appliedMinor * quantityMinor;
    const quantityPerUnit = quantityDiscount > applied ? applied : quantityDiscount;
    const quantityTotal = minor(quantityPerUnit) * quantityMinor;
    const remainingAfterQuantity = gross - quantityTotal;
    const manualTotal =
      minor(manualDiscount) > remainingAfterQuantity
        ? remainingAfterQuantity
        : minor(manualDiscount);
    const net = remainingAfterQuantity - manualTotal;

    return {
      sort_order: line.sort_order,
      listed_unit_price_minor: line.listed_unit_price_minor,
      applied_unit_price_minor: applied,
      quantity: line.quantity,
      quantity_discount_per_unit_minor: quantityPerUnit,
      manual_line_discount_minor: manualDiscount,
      gross,
      quantityTotal,
      manualTotal,
      net,
    };
  });

  const subtotal = lines.reduce((sum, line) => sum + line.net, 0n);
  const generalDiscount =
    minor(input.general_discount_minor) > subtotal ? subtotal : minor(input.general_discount_minor);
  const allocations = new Map<number, bigint>();
  const remainders: Array<{ sort_order: number; remainder: bigint }> = [];
  let allocatedBase = 0n;
  if (generalDiscount > 0n && subtotal > 0n) {
    for (const line of lines) {
      if (line.net === 0n) continue;
      const numerator = generalDiscount * line.net;
      const base = numerator / subtotal;
      allocations.set(line.sort_order, base);
      allocatedBase += base;
      remainders.push({ sort_order: line.sort_order, remainder: numerator % subtotal });
    }
    remainders.sort((left, right) => {
      if (left.remainder !== right.remainder) return left.remainder > right.remainder ? -1 : 1;
      return left.sort_order - right.sort_order;
    });
    let remaining = generalDiscount - allocatedBase;
    for (const item of remainders) {
      if (remaining === 0n) break;
      allocations.set(item.sort_order, (allocations.get(item.sort_order) ?? 0n) + 1n);
      remaining -= 1n;
    }
  }

  const taxRate = minor(input.tax_rate_basis_points);
  const calculatedLines = lines.map((line) => {
    const allocatedGeneral = allocations.get(line.sort_order) ?? 0n;
    const taxable = line.net - allocatedGeneral;
    const tax = input.tax_enabled ? (taxable * taxRate) / 10_000n : 0n;
    return {
      sort_order: line.sort_order,
      listed_unit_price_minor: line.listed_unit_price_minor,
      applied_unit_price_minor: line.applied_unit_price_minor,
      quantity: line.quantity,
      quantity_discount_per_unit_minor: line.quantity_discount_per_unit_minor,
      manual_line_discount_minor: asSafeNumber(line.manualTotal, "manual_line_discount_minor"),
      gross_minor: asSafeNumber(line.gross, "gross_minor"),
      quantity_discount_total_minor: asSafeNumber(
        line.quantityTotal,
        "quantity_discount_total_minor",
      ),
      manual_line_discount_total_minor: asSafeNumber(
        line.manualTotal,
        "manual_line_discount_total_minor",
      ),
      allocated_general_discount_minor: asSafeNumber(
        allocatedGeneral,
        "allocated_general_discount_minor",
      ),
      taxable_minor: asSafeNumber(taxable, "taxable_minor"),
      tax_minor: asSafeNumber(tax, "tax_minor"),
      line_total_minor: asSafeNumber(taxable + tax, "line_total_minor"),
    };
  });
  const tax = calculatedLines.reduce((sum, line) => sum + minor(line.tax_minor), 0n);
  const total = subtotal - generalDiscount + tax;

  return {
    currency: "USD",
    lines: calculatedLines,
    items_subtotal_minor: asSafeNumber(subtotal, "items_subtotal_minor"),
    general_discount_minor: asSafeNumber(generalDiscount, "general_discount_minor"),
    tax_enabled: input.tax_enabled,
    tax_rate_basis_points: input.tax_rate_basis_points,
    tax_minor: asSafeNumber(tax, "tax_minor"),
    total_minor: asSafeNumber(total, "total_minor"),
  };
}
