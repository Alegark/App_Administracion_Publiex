import {
  isPublicQuoteCheckoutRequest,
  isPublicQuoteCheckoutResult,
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
export const PUBLIC_QUOTE_DEVICE_DAILY_LIMIT = 10 as const;
export const PUBLIC_QUOTE_TURNSTILE_FREE_LIMIT = 3 as const;
export const PUBLIC_QUOTE_DUPLICATE_GUARD_WINDOW_MS = 10 * 60 * 1000;
export const PUBLIC_QUOTE_DUPLICATE_GUARD_CLEANUP_LIMIT = 25;
export const PUBLIC_QUOTE_DEVICE_USAGE_CLEANUP_LIMIT = 25;

export interface PublicQuoteDuplicateGuardContext {
  /** SHA-256 of the random first-party cookie; the raw cookie never crosses RPC. */
  readonly visitorHash?: string;
  /** SHA-256 of the same cookie used for the independent device quota. */
  readonly deviceHash?: string;
  /** True when the public Worker has satisfied (or disabled) the challenge gate. */
  readonly challengeVerified?: boolean;
}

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

function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  return crypto.subtle.digest("SHA-256", bytes).then((digest) =>
    Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join(""),
  );
}

function normalizeDuplicateGuard(value: unknown): PublicQuoteDuplicateGuardContext | undefined {
  if (value === undefined) return undefined;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new PublicQuoteIntakeError(
      "PUBLIC_QUOTE_INVALID_REQUEST",
      "El contexto técnico de la cotización no es válido.",
    );
  }
  const candidate = value as Record<string, unknown>;
  const keys = Object.keys(candidate);
  const hasVisitorHash = typeof candidate.visitorHash === "string";
  const hasDeviceHash = typeof candidate.deviceHash === "string";
  if (
    (!hasVisitorHash && !hasDeviceHash) ||
    keys.some(
      (key) => key !== "visitorHash" && key !== "deviceHash" && key !== "challengeVerified",
    ) ||
    (hasVisitorHash && !/^[0-9a-f]{64}$/i.test(candidate.visitorHash as string)) ||
    (hasDeviceHash && !/^[0-9a-f]{64}$/i.test(candidate.deviceHash as string)) ||
    ("challengeVerified" in candidate && typeof candidate.challengeVerified !== "boolean")
  ) {
    throw new PublicQuoteIntakeError(
      "PUBLIC_QUOTE_INVALID_REQUEST",
      "El contexto técnico de la cotización no es válido.",
    );
  }
  return {
    ...(hasVisitorHash ? { visitorHash: (candidate.visitorHash as string).toLowerCase() } : {}),
    ...(hasDeviceHash
      ? { deviceHash: (candidate.deviceHash as string).toLowerCase() }
      : typeof candidate.challengeVerified === "boolean" && hasVisitorHash
        ? { deviceHash: (candidate.visitorHash as string).toLowerCase() }
        : {}),
    ...(typeof candidate.challengeVerified === "boolean"
      ? { challengeVerified: candidate.challengeVerified }
      : {}),
  };
}

function duplicateGuardExpiry(now: string): string {
  const timestamp = Date.parse(now);
  if (!Number.isFinite(timestamp)) throw new TursoUnavailableError();
  return new Date(timestamp + PUBLIC_QUOTE_DUPLICATE_GUARD_WINDOW_MS).toISOString();
}

async function cleanupExpiredDuplicateGuards(
  transaction: TursoExecutor,
  now: string,
): Promise<void> {
  await transaction.execute(
    `DELETE FROM public_quote_duplicate_guards
     WHERE rowid IN (
       SELECT rowid FROM public_quote_duplicate_guards
       WHERE expires_at <= ?
       ORDER BY expires_at ASC
       LIMIT ?
     )`,
    [now, PUBLIC_QUOTE_DUPLICATE_GUARD_CLEANUP_LIMIT],
  );
}

function deviceUsageExpiry(businessDate: string): string {
  const timestamp = Date.parse(`${businessDate}T00:00:00.000Z`);
  if (!Number.isFinite(timestamp)) throw new TursoUnavailableError();
  return new Date(timestamp + 2 * 86_400_000).toISOString();
}

async function cleanupExpiredDeviceUsage(transaction: TursoExecutor, now: string): Promise<void> {
  await transaction.execute(
    `DELETE FROM public_quote_device_daily_usage
     WHERE rowid IN (
       SELECT rowid FROM public_quote_device_daily_usage
       WHERE expires_at <= ?
       ORDER BY expires_at ASC
       LIMIT ?
     )`,
    [now, PUBLIC_QUOTE_DEVICE_USAGE_CLEANUP_LIMIT],
  );
}

async function readActiveDuplicateGuard(
  transaction: TursoExecutor,
  visitorHash: string,
  fingerprintHash: string,
  now: string,
): Promise<PublicQuoteCheckoutResult | undefined> {
  const result = await transaction.execute(
    `SELECT result_json, expires_at
       FROM public_quote_duplicate_guards
      WHERE visitor_hash = ? AND fingerprint_hash = ?`,
    [visitorHash, fingerprintHash],
  );
  const row = result.rows[0];
  if (!row) return undefined;
  const expiry = Date.parse(String(row.expires_at ?? ""));
  const current = Date.parse(now);
  if (!Number.isFinite(expiry) || !Number.isFinite(current) || expiry <= current) return undefined;
  if (typeof row.result_json !== "string" || row.result_json.length === 0) {
    throw new TursoUnavailableError();
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(row.result_json);
  } catch {
    throw new TursoUnavailableError();
  }
  if (!isPublicQuoteCheckoutResult(parsed)) throw new TursoUnavailableError();
  return { ...parsed, replayed: true };
}

async function claimDuplicateGuard(
  transaction: TursoExecutor,
  visitorHash: string,
  fingerprintHash: string,
  now: string,
): Promise<PublicQuoteCheckoutResult | undefined> {
  await cleanupExpiredDuplicateGuards(transaction, now);
  await transaction.execute(
    `DELETE FROM public_quote_duplicate_guards
      WHERE visitor_hash = ? AND fingerprint_hash = ? AND expires_at <= ?`,
    [visitorHash, fingerprintHash, now],
  );
  const inserted = await transaction.execute(
    `INSERT INTO public_quote_duplicate_guards
       (visitor_hash, fingerprint_hash, quote_id, result_json, created_at, expires_at)
     VALUES (?, ?, NULL, NULL, ?, ?)
     ON CONFLICT (visitor_hash, fingerprint_hash) DO NOTHING`,
    [visitorHash, fingerprintHash, now, duplicateGuardExpiry(now)],
  );
  if (inserted.rowsAffected === 1) return undefined;
  const existing = await readActiveDuplicateGuard(transaction, visitorHash, fingerprintHash, now);
  if (existing) return existing;
  // A committed placeholder would indicate an interrupted transaction. Do not
  // create another quote while the guard state is ambiguous.
  throw new TursoUnavailableError();
}

async function completeDuplicateGuard(
  transaction: TursoExecutor,
  visitorHash: string,
  fingerprintHash: string,
  quoteId: string,
  result: PublicQuoteCheckoutResult,
): Promise<void> {
  const updated = await transaction.execute(
    `UPDATE public_quote_duplicate_guards
        SET quote_id = ?, result_json = ?
      WHERE visitor_hash = ? AND fingerprint_hash = ? AND result_json IS NULL`,
    [quoteId, JSON.stringify({ ...result, replayed: false }), visitorHash, fingerprintHash],
  );
  if (updated.rowsAffected !== 1) throw new TursoUnavailableError();
}

async function duplicateFingerprint(
  request: PublicQuoteCheckoutRequest,
  prepared: PreparedQuote,
): Promise<string> {
  const items = prepared.resolved.items
    .map((item) => ({
      productId: item.product_id,
      variantId: item.product_variant_id,
      quantity: item.input.quantity,
    }))
    .sort((left, right) =>
      `${left.productId ?? ""}\u0000${left.variantId ?? ""}`.localeCompare(
        `${right.productId ?? ""}\u0000${right.variantId ?? ""}`,
      ),
    );
  return sha256Hex(
    JSON.stringify({
      items,
      needsInvoice: request.needsInvoice,
      totalMinor: prepared.calculation.total_minor,
    }),
  );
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

async function reserveDeviceDailySlot(
  transaction: TursoExecutor,
  visitorHash: string,
  businessDate: string,
  now: string,
  challengeVerified: boolean | undefined,
): Promise<void> {
  await cleanupExpiredDeviceUsage(transaction, now);
  const maxForAttempt =
    challengeVerified === false
      ? PUBLIC_QUOTE_TURNSTILE_FREE_LIMIT
      : PUBLIC_QUOTE_DEVICE_DAILY_LIMIT;
  const result = await transaction.execute(
    `INSERT INTO public_quote_device_daily_usage
       (visitor_hash, business_date, creation_count, updated_at, expires_at)
     VALUES (?, ?, 1, ?, ?)
     ON CONFLICT (visitor_hash, business_date) DO UPDATE SET
       creation_count = public_quote_device_daily_usage.creation_count + 1,
       updated_at = excluded.updated_at,
       expires_at = excluded.expires_at
     WHERE public_quote_device_daily_usage.creation_count < ?`,
    [visitorHash, businessDate, now, deviceUsageExpiry(businessDate), maxForAttempt],
  );
  if (result.rowsAffected === 1) return;

  const current = await transaction.execute(
    `SELECT creation_count
       FROM public_quote_device_daily_usage
      WHERE visitor_hash = ? AND business_date = ?`,
    [visitorHash, businessDate],
  );
  const count = Number(current.rows[0]?.creation_count ?? 0);
  if (count >= PUBLIC_QUOTE_DEVICE_DAILY_LIMIT) {
    throw new PublicQuoteIntakeError(
      "PUBLIC_QUOTE_DEVICE_DAILY_LIMITED",
      "El límite diario de pedidos públicos para este dispositivo fue alcanzado.",
    );
  }
  if (challengeVerified === false && count >= PUBLIC_QUOTE_TURNSTILE_FREE_LIMIT) {
    throw new PublicQuoteIntakeError(
      "PUBLIC_QUOTE_TURNSTILE_REQUIRED",
      "Se requiere una verificación adicional para continuar.",
    );
  }
  throw new TursoUnavailableError();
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
      duplicateGuardValue?: unknown,
    ): Promise<PublicQuoteCheckoutResult> {
      if (!isUuidV4(idempotencyKey)) {
        throw new PublicQuoteIntakeError(
          "PUBLIC_QUOTE_INVALID_REQUEST",
          "La clave de idempotencia debe ser un UUID.",
        );
      }
      const request = normalizeRequest(value);
      const duplicateGuard = normalizeDuplicateGuard(duplicateGuardValue);
      const idempotencyPayload = duplicateGuard
        ? {
            request,
            ...(duplicateGuard.visitorHash ? { visitorHash: duplicateGuard.visitorHash } : {}),
            ...(duplicateGuard.deviceHash ? { deviceHash: duplicateGuard.deviceHash } : {}),
          }
        : request;
      const requestId = `public:${clock.uuid()}`;
      try {
        const idempotent = await withIdempotency(
          executor,
          clock,
          PUBLIC_QUOTE_CHECKOUT_SCOPE,
          idempotencyKey,
          PUBLIC_QUOTE_ACTOR,
          idempotencyPayload,
          async (transaction) => {
            const now = clock.nowIso();
            const settings = await currentTaxSettings(transaction);
            const input = quoteInput(
              request,
              now.slice(0, 10),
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
            let duplicateFingerprintHash: string | undefined;
            if (duplicateGuard?.visitorHash) {
              duplicateFingerprintHash = await duplicateFingerprint(request, prepared);
              const duplicate = await claimDuplicateGuard(
                transaction,
                duplicateGuard.visitorHash,
                duplicateFingerprintHash,
                now,
              );
              if (duplicate) return duplicate;
            }
            if (duplicateGuard?.deviceHash && duplicateGuard.challengeVerified !== undefined) {
              await reserveDeviceDailySlot(
                transaction,
                duplicateGuard.deviceHash,
                input.business_date,
                now,
                duplicateGuard.challengeVerified,
              );
            }
            await reserveDailyQuoteSlot(transaction, input.business_date, now);
            const quote = await repository.createPreparedWithin(
              transaction,
              input,
              PUBLIC_QUOTE_ACTOR,
              requestId,
              prepared,
            );
            const rate =
              request.displayCurrency === "VES" ? await currentExchangeRate(transaction) : null;
            const result = buildResult(request, prepared, quote.document_number, rate);
            if (duplicateGuard?.visitorHash && duplicateFingerprintHash) {
              await completeDuplicateGuard(
                transaction,
                duplicateGuard.visitorHash,
                duplicateFingerprintHash,
                quote.id,
                result,
              );
            }
            return result;
          },
        );
        return { ...idempotent.value, replayed: idempotent.replayed || idempotent.value.replayed };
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
