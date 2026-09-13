import {
  isPublicQuoteCheckoutRequest,
  PUBLIC_QUOTE_CHECKOUT_SCOPE,
  type PublicQuoteCheckoutErrorCode,
  type PublicQuoteCheckoutLine,
  type PublicQuoteCheckoutRequest,
  type PublicQuoteCheckoutResult,
} from "@publiex/api-contract";

import { IdempotencyConflictError, RecordNotFoundError, TursoUnavailableError } from "./turso";
import type { TursoClock, TursoExecutor } from "./turso";
import { withIdempotency } from "./idempotency";
import {
  QuoteRepository,
  QuoteValidationError,
  type PreparedQuote,
  type QuoteInput,
} from "./quote-repository";

export const PUBLIC_QUOTE_ACTOR = "system:public-web" as const;
export const PUBLIC_QUOTE_DAILY_LIMIT = 100 as const;

export class PublicQuoteIntakeError extends Error {
  readonly code: PublicQuoteCheckoutErrorCode;
  readonly details: Readonly<Record<string, unknown>> | undefined;

  constructor(
    code: PublicQuoteCheckoutErrorCode,
    message: string,
    details?: Readonly<Record<string, unknown>>,
  ) {
    super(message);
    this.name = code;
    this.code = code;
    this.details = details;
  }
}

export interface PublicQuoteIntakeDependencies {
  readonly executor: TursoExecutor;
  readonly clock: TursoClock;
}

function safeInteger(value: unknown, field: string, minimum = 0): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < minimum) {
    throw new PublicQuoteIntakeError(
      "PUBLIC_QUOTE_UNAVAILABLE",
      `${field} no es un entero seguro.`,
    );
  }
  return value;
}

function normalizeRequest(value: unknown): PublicQuoteCheckoutRequest {
  if (!isPublicQuoteCheckoutRequest(value)) {
    throw new PublicQuoteIntakeError(
      "PUBLIC_QUOTE_INVALID_REQUEST",
      "El carrito público no tiene un formato válido.",
    );
  }

  const combined = new Map<
    string,
    { productId: string; variantId: string | null; quantity: number }
  >();
  for (const item of value.items) {
    const productId = item.productId.trim();
    const variantId = item.variantId === null ? null : item.variantId.trim();
    const key = `${productId}\u0000${variantId ?? ""}`;
    const current = combined.get(key);
    const quantity = (current?.quantity ?? 0) + item.quantity;
    if (quantity > 1000) {
      throw new PublicQuoteIntakeError(
        "PUBLIC_QUOTE_INVALID_REQUEST",
        "La cantidad acumulada de una variante excede el máximo permitido.",
      );
    }
    combined.set(key, { productId, variantId, quantity });
  }

  const items = [...combined.values()].sort((left, right) => {
    const productOrder = left.productId.localeCompare(right.productId);
    if (productOrder !== 0) return productOrder;
    return (left.variantId ?? "").localeCompare(right.variantId ?? "");
  });
  if (items.length > 50) {
    throw new PublicQuoteIntakeError(
      "PUBLIC_QUOTE_INVALID_REQUEST",
      "El carrito público excede el máximo de líneas.",
    );
  }

  return {
    version: 1,
    items,
    needsInvoice: value.needsInvoice,
    displayCurrency: value.displayCurrency,
    expectedTotalMinor: safeInteger(value.expectedTotalMinor, "expectedTotalMinor"),
  };
}

function quoteInput(
  request: PublicQuoteCheckoutRequest,
  businessDate: string,
  taxEnabled: boolean,
  taxRateBasisPoints: number,
): QuoteInput {
  return {
    currency: "USD",
    business_date: businessDate,
    customer_id: null,
    customer_name_snapshot: null,
    contact_phone_snapshot: null,
    contact_email_snapshot: null,
    document_snapshot: null,
    address_snapshot: null,
    general_discount_minor: 0,
    tax_enabled: taxEnabled,
    tax_rate_basis_points: taxRateBasisPoints,
    source: "web",
    public_catalog_only: true,
    items: request.items.map((item, sort_order) => ({
      sort_order,
      product_id: item.productId,
      product_variant_id: item.variantId,
      quantity: item.quantity,
      is_custom: false,
    })),
  };
}

interface PublicMoneySummary {
  readonly subtotalMinor: number;
  readonly discountMinor: number;
}

function publicMoneySummary(prepared: PreparedQuote): PublicMoneySummary {
  const gross = prepared.calculation.lines.reduce((sum, line) => sum + line.gross_minor, 0);
  const netBeforeGeneral = prepared.calculation.items_subtotal_minor;
  return {
    subtotalMinor: gross,
    discountMinor: gross - netBeforeGeneral + prepared.calculation.general_discount_minor,
  };
}

function publicLines(prepared: PreparedQuote): readonly PublicQuoteCheckoutLine[] {
  return prepared.resolved.items.map((item) => {
    const line = prepared.calculation.lines.find(
      (candidate) => candidate.sort_order === item.input.sort_order,
    );
    if (!line) throw new TursoUnavailableError();
    return {
      productId: item.product_id ?? "",
      variantId: item.product_variant_id,
      productName: item.product_name_snapshot,
      variantName: item.variant_name_snapshot,
      quantity: line.quantity,
      listedUnitPriceMinor: line.listed_unit_price_minor,
      unitPriceMinor: line.applied_unit_price_minor,
      discountPerUnitMinor: line.quantity_discount_per_unit_minor,
      subtotalMinor: line.gross_minor,
      discountMinor:
        line.quantity_discount_total_minor +
        line.manual_line_discount_total_minor +
        line.allocated_general_discount_minor,
      totalMinor: line.line_total_minor,
    };
  });
}

function buildResult(
  request: PublicQuoteCheckoutRequest,
  prepared: PreparedQuote,
  reference: string,
  vesMinorPerUsd: number | null,
): PublicQuoteCheckoutResult {
  const summary = publicMoneySummary(prepared);
  return {
    version: 1,
    reference,
    currency: "USD",
    totalMinor: prepared.calculation.total_minor,
    subtotalMinor: summary.subtotalMinor,
    discountMinor: summary.discountMinor,
    taxMinor: prepared.calculation.tax_minor,
    needsInvoice: request.needsInvoice,
    displayCurrency: request.displayCurrency,
    vesMinorPerUsd,
    lines: publicLines(prepared),
    replayed: false,
  };
}

async function currentTaxSettings(transaction: TursoExecutor): Promise<{
  readonly enabled: boolean;
  readonly rate: number;
}> {
  const result = await transaction.execute(
    "SELECT tax_enabled, tax_rate_basis_points FROM document_settings WHERE id = 'default'",
  );
  const row = result.rows[0];
  if (!row) throw new TursoUnavailableError();
  return {
    enabled: Number(row.tax_enabled) === 1,
    rate: safeInteger(row.tax_rate_basis_points, "tax_rate_basis_points"),
  };
}

async function currentExchangeRate(transaction: TursoExecutor): Promise<number | null> {
  const result = await transaction.execute(
    "SELECT ves_minor_per_usd FROM exchange_rates WHERE is_current = 1 LIMIT 1",
  );
  const row = result.rows[0];
  if (!row) return null;
  return safeInteger(row.ves_minor_per_usd, "ves_minor_per_usd", 1);
}

async function reserveDailyQuoteSlot(
  transaction: TursoExecutor,
  businessDate: string,
  now: string,
): Promise<void> {
  const result = await transaction.execute(
    `INSERT INTO public_quote_daily_usage (business_date, creation_count, updated_at)
     VALUES (?, 1, ?)
     ON CONFLICT (business_date) DO UPDATE SET
       creation_count = public_quote_daily_usage.creation_count + 1,
       updated_at = excluded.updated_at
     WHERE public_quote_daily_usage.creation_count < ?`,
    [businessDate, now, PUBLIC_QUOTE_DAILY_LIMIT],
  );
  if (result.rowsAffected !== 1) {
    throw new PublicQuoteIntakeError(
      "PUBLIC_QUOTE_RATE_LIMITED",
      "La cuota diaria de cotizaciones públicas fue alcanzada.",
    );
  }
}

function toDomainError(error: unknown): PublicQuoteIntakeError | unknown {
  if (error instanceof PublicQuoteIntakeError) return error;
  if (error instanceof IdempotencyConflictError) {
    return new PublicQuoteIntakeError(
      "PUBLIC_QUOTE_IDEMPOTENCY_CONFLICT",
      "La clave de idempotencia ya corresponde a otro carrito.",
    );
  }
  if (error instanceof RecordNotFoundError) {
    return new PublicQuoteIntakeError(
      "PUBLIC_QUOTE_PRODUCT_UNAVAILABLE",
      "Uno de los productos ya no está disponible en el catálogo.",
    );
  }
  if (error instanceof QuoteValidationError) {
    const code = error.message.toLocaleLowerCase().includes("variante")
      ? "PUBLIC_QUOTE_VARIANT_UNAVAILABLE"
      : "PUBLIC_QUOTE_INVALID_REQUEST";
    return new PublicQuoteIntakeError(code, error.message);
  }
  return error;
}

export function createPublicQuoteIntake({ executor, clock }: PublicQuoteIntakeDependencies) {
  return {
    async createFromCart(
      value: unknown,
      idempotencyKey: string,
    ): Promise<PublicQuoteCheckoutResult> {
      if (!isUuidV4(idempotencyKey)) {
        throw new PublicQuoteIntakeError(
          "PUBLIC_QUOTE_INVALID_REQUEST",
          "La clave de idempotencia debe ser un UUID.",
        );
      }
      const request = normalizeRequest(value);
      const requestId = `public:${clock.uuid()}`;
      try {
        const idempotent = await withIdempotency(
          executor,
          clock,
          PUBLIC_QUOTE_CHECKOUT_SCOPE,
          idempotencyKey,
          PUBLIC_QUOTE_ACTOR,
          request,
          async (transaction) => {
            const settings = await currentTaxSettings(transaction);
            const input = quoteInput(
              request,
              clock.nowIso().slice(0, 10),
              request.needsInvoice && settings.enabled,
              settings.rate,
            );
            const repository = new QuoteRepository(transaction, clock);
            const prepared = await repository.prepareForCreate(transaction, input);
            if (prepared.calculation.total_minor !== request.expectedTotalMinor) {
              const rate =
                request.displayCurrency === "VES" ? await currentExchangeRate(transaction) : null;
              const updated = buildResult(request, prepared, "", rate);
              throw new PublicQuoteIntakeError(
                "PUBLIC_QUOTE_PRICE_CHANGED",
                "El total cambió mientras se preparaba la cotización.",
                {
                  totalMinor: updated.totalMinor,
                  subtotalMinor: updated.subtotalMinor,
                  discountMinor: updated.discountMinor,
                  taxMinor: updated.taxMinor,
                  lines: updated.lines,
                },
              );
            }
            await reserveDailyQuoteSlot(transaction, input.business_date, clock.nowIso());
            const quote = await repository.createPreparedWithin(
              transaction,
              input,
              PUBLIC_QUOTE_ACTOR,
              requestId,
              prepared,
            );
            const rate =
              request.displayCurrency === "VES" ? await currentExchangeRate(transaction) : null;
            return buildResult(request, prepared, quote.document_number, rate);
          },
          (result) => ({ ...result, replayed: false }),
        );
        return { ...idempotent.value, replayed: idempotent.replayed };
      } catch (error) {
        throw toDomainError(error);
      }
    },
  };
}

export function isPublicQuoteIntakeError(value: unknown): value is PublicQuoteIntakeError {
  return value instanceof PublicQuoteIntakeError;
}

function isUuidV4(value: string | null): value is string {
  return (
    value !== null &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  );
}
