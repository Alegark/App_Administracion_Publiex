import type {
  CreatePaymentRequest,
  Payment,
  PaymentCurrency,
  PaymentListItem,
  PaymentListQuery,
  PaymentMethod,
} from "@publiex/api-contract";

import { withIdempotency } from "./idempotency";
import { logPaymentVesRemainder } from "./observability";
import {
  inTransaction,
  systemClock,
  TursoUnavailableError,
  type SqlRow,
  type TursoClock,
  type TursoExecutor,
} from "./turso";

const PAYMENT_IDEMPOTENCY_SCOPE = "payments.create";
const MINOR_UNITS_PER_MAJOR_UNIT = 100n;
const MAX_SAFE_INTEGER_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);

export class PaymentValidationError extends Error {
  constructor(message = "El pago no tiene datos validos.") {
    super(message);
    this.name = "PaymentValidationError";
  }
}

export class PaymentExceedsBalanceError extends Error {
  readonly balance_minor_usd: number;
  readonly attempt_minor_usd: number;

  constructor(balanceMinorUsd: number, attemptMinorUsd: number) {
    super("El pago supera el saldo pendiente.");
    this.name = "PaymentExceedsBalanceError";
    this.balance_minor_usd = balanceMinorUsd;
    this.attempt_minor_usd = attemptMinorUsd;
  }
}

export class UnsupportedCurrencyError extends Error {
  constructor() {
    super("La moneda no esta disponible para pagos.");
    this.name = "UnsupportedCurrencyError";
  }
}

export class OrderNotFoundError extends Error {
  constructor() {
    super("El pedido solicitado no existe.");
    this.name = "OrderNotFoundError";
  }
}

export class OrderDeliveredWithBalanceError extends Error {
  constructor() {
    super("El pedido entregado no tiene saldo pendiente para registrar este pago.");
    this.name = "OrderDeliveredWithBalanceError";
  }
}

export interface OrderBalanceSnapshot {
  readonly total_minor: number;
  readonly paid_minor: number;
  readonly balance_minor: number;
  readonly currency: "USD";
}

interface NormalizedPaymentInput {
  readonly orderId: string;
  readonly currency: PaymentCurrency;
  readonly amountMinor: number;
  readonly methodCode: string | null;
  readonly reference: string | null;
  readonly note: string | null;
  readonly exchangeRateMinorPerUsd: number | null;
  readonly idempotencyKey: string | null;
}

interface OrderBalanceRow {
  readonly id: string;
  readonly status: "pending" | "done" | "delivered";
  readonly totalMinor: number;
  readonly paidMinor: number;
  readonly balanceMinor: number;
  readonly revision: number;
}

function optionalText(value: unknown, field: string, maxLength: number): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") {
    throw new PaymentValidationError(`${field} no es valido.`);
  }
  const normalized = value.trim();
  if (normalized.length > maxLength) {
    throw new PaymentValidationError(`${field} excede el limite permitido.`);
  }
  return normalized.length > 0 ? normalized : null;
}

function requiredText(value: unknown, field: string, maxLength: number): string {
  const normalized = optionalText(value, field, maxLength);
  if (!normalized) throw new PaymentValidationError(`${field} es obligatorio.`);
  return normalized;
}

function safePositiveInteger(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) {
    throw new PaymentValidationError(`${field} debe ser un entero seguro positivo.`);
  }
  return value;
}

function normalizeInput(input: CreatePaymentRequest): NormalizedPaymentInput {
  if (!input || typeof input !== "object") {
    throw new PaymentValidationError();
  }

  const orderId = requiredText(input.order_id, "order_id", 64);
  if (input.currency !== "USD" && input.currency !== "VES") {
    throw new UnsupportedCurrencyError();
  }
  const amountMinor = safePositiveInteger(input.amount_minor, "amount_minor");
  const methodCode = optionalText(input.method_code, "method_code", 100);
  const reference = optionalText(input.reference, "reference", 120);
  const note = optionalText(input.note, "note", 500);
  const idempotencyKey = optionalText(input.idempotency_key, "idempotency_key", 200);
  const rawRate = input.exchange_rate_minor_per_usd;

  if (input.currency === "USD") {
    if (rawRate !== undefined && rawRate !== null) {
      throw new PaymentValidationError("exchange_rate_minor_per_usd solo aplica a pagos en VES.");
    }
    return {
      orderId,
      currency: input.currency,
      amountMinor,
      methodCode,
      reference,
      note,
      exchangeRateMinorPerUsd: null,
      idempotencyKey,
    };
  }

  const exchangeRateMinorPerUsd = safePositiveInteger(rawRate, "exchange_rate_minor_per_usd");
  return {
    orderId,
    currency: input.currency,
    amountMinor,
    methodCode,
    reference,
    note,
    exchangeRateMinorPerUsd,
    idempotencyKey,
  };
}

function rowText(row: SqlRow, key: string): string | null {
  const value = row[key];
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new TursoUnavailableError();
  return value;
}

function rowRequiredText(row: SqlRow, key: string): string {
  const value = rowText(row, key);
  if (!value) throw new TursoUnavailableError();
  return value;
}

function rowSafeInteger(row: SqlRow, key: string): number {
  const value = row[key];
  if (typeof value === "number" && Number.isSafeInteger(value)) return value;
  if (typeof value === "bigint") {
    const max = BigInt(Number.MAX_SAFE_INTEGER);
    if (value <= max && value >= -max) return Number(value);
  }
  throw new TursoUnavailableError();
}

function rowBoolean(row: SqlRow, key: string): boolean {
  const value = rowSafeInteger(row, key);
  if (value !== 0 && value !== 1) throw new TursoUnavailableError();
  return value === 1;
}

function rowCurrency(row: SqlRow, key: string): PaymentCurrency {
  const value = rowText(row, key);
  if (value !== "USD" && value !== "VES") throw new TursoUnavailableError();
  return value;
}

function rowPaymentMethod(row: SqlRow): PaymentMethod {
  const code = rowRequiredText(row, "code");
  const label = rowRequiredText(row, "label");
  const displayOrder = rowSafeInteger(row, "display_order");
  if (code.length > 100 || label.length > 200 || displayOrder < 0) {
    throw new TursoUnavailableError();
  }
  return {
    code,
    label,
    currency: rowCurrency(row, "currency"),
    is_active: rowBoolean(row, "is_active"),
    display_order: displayOrder,
  };
}

function rowPayment(row: SqlRow): Payment {
  const currency = rowCurrency(row, "currency");
  const exchangeRate = row["exchange_rate_minor_per_usd"];
  const exchangeRateMinorPerUsd =
    exchangeRate === null || exchangeRate === undefined
      ? null
      : rowSafeInteger(row, "exchange_rate_minor_per_usd");
  if (currency === "USD" && exchangeRateMinorPerUsd !== null) {
    throw new TursoUnavailableError();
  }
  if (currency === "VES" && (exchangeRateMinorPerUsd === null || exchangeRateMinorPerUsd <= 0)) {
    throw new TursoUnavailableError();
  }

  return {
    id: rowRequiredText(row, "id"),
    order_id: rowRequiredText(row, "order_id"),
    currency,
    amount_minor: positiveRowInteger(row, "amount_minor"),
    payment_method_code: rowText(row, "payment_method_code"),
    method_label_snapshot: boundedRowText(row, "method_label_snapshot", 200),
    reference: rowText(row, "reference"),
    note: rowText(row, "note"),
    exchange_rate_minor_per_usd: exchangeRateMinorPerUsd,
    received_at: rowRequiredText(row, "received_at"),
    received_by: boundedRowText(row, "received_by", 200),
    revision: positiveRowInteger(row, "revision"),
    idempotency_key: rowText(row, "idempotency_key"),
    created_at: rowRequiredText(row, "created_at"),
    updated_at: rowRequiredText(row, "updated_at"),
  };
}

function rowPaymentListItem(row: SqlRow): PaymentListItem {
  return {
    ...rowPayment(row),
    order_document_number: boundedRowText(row, "order_document_number", 200),
    customer_name_snapshot: nullableBoundedRowText(row, "customer_name_snapshot", 300),
  };
}

function boundedRowText(row: SqlRow, key: string, maxLength: number): string {
  const value = rowRequiredText(row, key);
  if (value.length > maxLength) throw new TursoUnavailableError();
  return value;
}

function nullableBoundedRowText(row: SqlRow, key: string, maxLength: number): string | null {
  const value = rowText(row, key);
  if (value !== null && value.length > maxLength) throw new TursoUnavailableError();
  return value;
}

function positiveRowInteger(row: SqlRow, key: string): number {
  const value = rowSafeInteger(row, key);
  if (value <= 0) throw new TursoUnavailableError();
  return value;
}

function rowOrderBalance(row: SqlRow): OrderBalanceRow {
  const status = rowText(row, "status");
  if (status !== "pending" && status !== "done" && status !== "delivered") {
    throw new TursoUnavailableError();
  }
  const id = rowRequiredText(row, "id");
  const totalMinor = rowSafeInteger(row, "total_minor");
  const paidMinor = rowSafeInteger(row, "paid_minor");
  const balanceMinor = rowSafeInteger(row, "balance_minor");
  const revision = rowSafeInteger(row, "revision");
  if (
    totalMinor < 0 ||
    paidMinor < 0 ||
    balanceMinor < 0 ||
    paidMinor > totalMinor ||
    balanceMinor !== totalMinor - paidMinor
  ) {
    throw new TursoUnavailableError();
  }
  if (rowText(row, "currency") !== "USD") throw new TursoUnavailableError();
  return { id, status, totalMinor, paidMinor, balanceMinor, revision };
}

function buildResidueNote(note: string | null, remainder: number): string | null {
  if (remainder === 0) return note;
  const residue = `Residuo no aplicado: ${remainder} unidades VES`;
  const combined = note ? `${note}\n${residue}` : residue;
  if (combined.length > 500) {
    throw new PaymentValidationError("note excede el limite permitido.");
  }
  return combined;
}

function convertVesToUsdMinor(
  amountMinorVes: number,
  exchangeRateMinorPerUsd: number,
): { equivalentUsdMinor: number; remainderMinorVes: number } {
  const amount = BigInt(amountMinorVes);
  const rate = BigInt(exchangeRateMinorPerUsd);
  const equivalent = (amount * MINOR_UNITS_PER_MAJOR_UNIT) / rate;

  if (equivalent < 1n) {
    throw new PaymentValidationError("El pago VES debe equivaler al menos a 0,01 USD.");
  }
  if (equivalent > MAX_SAFE_INTEGER_BIGINT) {
    throw new PaymentValidationError("El importe convertido no es valido.");
  }

  // The credited USD cents are the exact floor mandated by the payment contract.
  // Convert those cents back to VES cents to preserve only the uncredited residue.
  const appliedVes = (equivalent * rate) / MINOR_UNITS_PER_MAJOR_UNIT;
  const remainder = amount - appliedVes;
  if (remainder < 0n || remainder > MAX_SAFE_INTEGER_BIGINT) {
    throw new PaymentValidationError("El residuo convertido no es valido.");
  }

  return {
    equivalentUsdMinor: Number(equivalent),
    remainderMinorVes: Number(remainder),
  };
}

export class PaymentRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock = systemClock,
  ) {}

  async create(input: CreatePaymentRequest, actor: string, requestId: string): Promise<Payment> {
    const normalized = normalizeInput(input);
    const normalizedActor = requiredText(actor, "actor", 200);
    const normalizedRequestId = requiredText(requestId, "requestId", 200);
    const operation = (transaction: TursoExecutor) =>
      this.createWithin(transaction, normalized, normalizedActor, normalizedRequestId);

    try {
      if (normalized.idempotencyKey) {
        return (
          await withIdempotency(
            this.executor,
            this.clock,
            PAYMENT_IDEMPOTENCY_SCOPE,
            normalized.idempotencyKey,
            normalizedActor,
            normalized,
            operation,
          )
        ).value;
      }
      return await inTransaction(this.executor, operation);
    } catch (error) {
      if (error instanceof PaymentExceedsBalanceError) {
        await this.recordFailureEvent(normalizedActor, normalizedRequestId, normalized.orderId);
      }
      throw error;
    }
  }

  async listByOrder(orderId: string): Promise<readonly Payment[]> {
    const normalizedOrderId = requiredText(orderId, "orderId", 64);
    const result = await this.executor.execute(
      `SELECT id, order_id, currency, amount_minor, exchange_rate_minor_per_usd,
              payment_method_code, method_label_snapshot, reference, note,
              received_at, received_by, revision, idempotency_key, created_at, updated_at
       FROM payments
       WHERE order_id = ?
       ORDER BY received_at ASC, id ASC`,
      [normalizedOrderId],
    );
    return result.rows.map(rowPayment);
  }

  async list(query: PaymentListQuery): Promise<{
    readonly payments: readonly PaymentListItem[];
    readonly total: number;
  }> {
    const predicates: string[] = [];
    const filterArgs: unknown[] = [];
    if (query.currency) {
      predicates.push("p.currency = ?");
      filterArgs.push(query.currency);
    }
    if (query.method_code) {
      predicates.push("p.payment_method_code = ?");
      filterArgs.push(query.method_code);
    }
    if (query.customer_id) {
      predicates.push("o.customer_id = ?");
      filterArgs.push(query.customer_id);
    }
    if (query.date_from) {
      predicates.push("p.received_at >= ?");
      filterArgs.push(`${query.date_from}T00:00:00.000Z`);
    }
    if (query.date_to) {
      const nextDate = nextCalendarDate(query.date_to);
      predicates.push("p.received_at < ?");
      filterArgs.push(`${nextDate}T00:00:00.000Z`);
    }
    const where = predicates.length > 0 ? `WHERE ${predicates.join(" AND ")}` : "";
    const count = await this.executor.execute(
      `SELECT COUNT(*) AS total
       FROM payments AS p
       INNER JOIN orders AS o ON o.id = p.order_id
       ${where}`,
      filterArgs,
    );
    const total = rowSafeInteger(count.rows[0] ?? {}, "total");
    const result = await this.executor.execute(
      `SELECT p.id, p.order_id, p.currency, p.amount_minor, p.exchange_rate_minor_per_usd,
              p.payment_method_code, p.method_label_snapshot, p.reference, p.note,
              p.received_at, p.received_by, p.revision, p.idempotency_key,
              p.created_at, p.updated_at,
              o.document_number AS order_document_number,
              o.customer_name_snapshot AS customer_name_snapshot
       FROM payments AS p
       INNER JOIN orders AS o ON o.id = p.order_id
       ${where}
       ORDER BY p.received_at DESC, p.id DESC
       LIMIT ? OFFSET ?`,
      [...filterArgs, query.limit, query.offset],
    );
    return { payments: result.rows.map(rowPaymentListItem), total };
  }

  async listActiveMethods(): Promise<readonly PaymentMethod[]> {
    const result = await this.executor.execute(
      `SELECT code, label, currency, is_active, display_order
       FROM payment_methods
       WHERE is_active = 1
       ORDER BY display_order ASC, code ASC`,
    );
    return result.rows.map(rowPaymentMethod);
  }

  async getOrderBalance(orderId: string): Promise<OrderBalanceSnapshot> {
    const normalizedOrderId = requiredText(orderId, "orderId", 64);
    const result = await this.executor.execute(
      `SELECT id, status, currency, total_minor, paid_minor, balance_minor, revision
       FROM orders WHERE id = ?`,
      [normalizedOrderId],
    );
    const row = result.rows[0];
    if (!row) throw new OrderNotFoundError();
    const order = rowOrderBalance(row);
    return {
      total_minor: order.totalMinor,
      paid_minor: order.paidMinor,
      balance_minor: order.balanceMinor,
      currency: "USD",
    };
  }

  private async createWithin(
    transaction: TursoExecutor,
    input: NormalizedPaymentInput,
    actor: string,
    requestId: string,
  ): Promise<Payment> {
    const method = await this.resolveMethod(transaction, input);
    const order = await this.loadOrder(transaction, input.orderId);
    if (order.status === "delivered" && order.balanceMinor === 0) {
      throw new OrderDeliveredWithBalanceError();
    }

    let equivalentUsdMinor = input.amountMinor;
    let remainder = 0;
    if (input.currency === "VES") {
      const rate = input.exchangeRateMinorPerUsd;
      if (rate === null) throw new PaymentValidationError("La tasa VES es obligatoria.");
      const converted = convertVesToUsdMinor(input.amountMinor, rate);
      equivalentUsdMinor = converted.equivalentUsdMinor;
      remainder = converted.remainderMinorVes;
      if (remainder > 0) {
        // Se conserva el residuo en la nota para no perder dinero introducido;
        // el saldo solo aplica unidades USD completas de forma determinista.
        logPaymentVesRemainder({
          requestId,
          orderId: input.orderId,
          remainderMinorVes: remainder,
        });
      }
    }
    if (!Number.isSafeInteger(equivalentUsdMinor) || equivalentUsdMinor < 0) {
      throw new PaymentValidationError("El importe convertido no es valido.");
    }
    if (equivalentUsdMinor > order.balanceMinor) {
      throw new PaymentExceedsBalanceError(order.balanceMinor, equivalentUsdMinor);
    }

    const nextPaidMinor = order.paidMinor + equivalentUsdMinor;
    const nextBalanceMinor = order.balanceMinor - equivalentUsdMinor;
    if (!Number.isSafeInteger(nextPaidMinor) || !Number.isSafeInteger(nextBalanceMinor)) {
      throw new PaymentValidationError("El saldo resultante no es valido.");
    }

    const now = this.clock.nowIso();
    const paymentId = this.clock.uuid();
    const update = await transaction.execute(
      `UPDATE orders
       SET paid_minor = ?, balance_minor = ?, revision = revision + 1,
           updated_by = ?, updated_at = ?
       WHERE id = ? AND revision = ? AND paid_minor = ? AND balance_minor = ?`,
      [
        nextPaidMinor,
        nextBalanceMinor,
        actor,
        now,
        order.id,
        order.revision,
        order.paidMinor,
        order.balanceMinor,
      ],
    );
    if (update.rowsAffected !== 1) {
      const current = await this.loadOrder(transaction, order.id);
      throw new PaymentExceedsBalanceError(current.balanceMinor, equivalentUsdMinor);
    }

    const paymentNote = buildResidueNote(input.note, remainder);
    const insert = await transaction.execute(
      `INSERT INTO payments (
         id, order_id, currency, amount_minor, exchange_rate_minor_per_usd,
         payment_method_code, method_label_snapshot, reference, note,
         received_at, received_by, revision, idempotency_key, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
      [
        paymentId,
        order.id,
        input.currency,
        input.amountMinor,
        input.exchangeRateMinorPerUsd,
        method.code,
        method.label,
        input.reference,
        paymentNote,
        now,
        actor,
        input.idempotencyKey,
        now,
        now,
      ],
    );
    if (insert.rowsAffected !== 1) throw new TursoUnavailableError();

    const meta = JSON.stringify({
      order_id: order.id,
      currency: input.currency,
      amount_minor: input.amountMinor,
      applied_amount_minor_usd: equivalentUsdMinor,
    });
    await transaction.execute(
      `INSERT INTO audit_log
       (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id, meta)
       VALUES (?, ?, 'payment', ?, 'create', ?, ?, ?)`,
      [this.clock.uuid(), actor, paymentId, now, requestId, meta],
    );
    await transaction.execute(
      `INSERT INTO business_events
       (id, event_type, entity_type, entity_id, actor_subject, request_id, occurred_at, payload_json)
       VALUES (?, 'payment.recorded', 'payment', ?, ?, ?, ?, ?)`,
      [this.clock.uuid(), paymentId, actor, requestId, now, meta],
    );

    return {
      id: paymentId,
      order_id: order.id,
      currency: input.currency,
      amount_minor: input.amountMinor,
      payment_method_code: method.code,
      method_label_snapshot: method.label,
      reference: input.reference,
      note: paymentNote,
      exchange_rate_minor_per_usd: input.exchangeRateMinorPerUsd,
      received_at: now,
      received_by: actor,
      revision: 1,
      idempotency_key: input.idempotencyKey,
      created_at: now,
      updated_at: now,
    };
  }

  private async loadOrder(transaction: TursoExecutor, orderId: string): Promise<OrderBalanceRow> {
    const result = await transaction.execute(
      `SELECT id, status, currency, total_minor, paid_minor, balance_minor, revision
       FROM orders WHERE id = ?`,
      [orderId],
    );
    const row = result.rows[0];
    if (!row) throw new OrderNotFoundError();
    return rowOrderBalance(row);
  }

  private async resolveMethod(
    transaction: TursoExecutor,
    input: NormalizedPaymentInput,
  ): Promise<PaymentMethod> {
    const result = input.methodCode
      ? await transaction.execute(
          `SELECT code, label, currency, is_active, display_order
           FROM payment_methods WHERE code = ?`,
          [input.methodCode],
        )
      : await transaction.execute(
          `SELECT code, label, currency, is_active, display_order
           FROM payment_methods
           WHERE currency = ? AND is_active = 1
           ORDER BY display_order ASC, code ASC LIMIT 1`,
          [input.currency],
        );
    const row = result.rows[0];
    if (!row) {
      if (input.methodCode) {
        throw new PaymentValidationError("El metodo de pago no esta disponible.");
      }
      throw new UnsupportedCurrencyError();
    }
    const method = rowPaymentMethod(row);
    if (!method.is_active || method.currency !== input.currency) {
      throw new PaymentValidationError("El metodo de pago no esta disponible.");
    }
    return method;
  }

  private async recordFailureEvent(
    actor: string,
    requestId: string,
    orderId: string,
  ): Promise<void> {
    try {
      await inTransaction(this.executor, async (transaction) => {
        await transaction.execute(
          `INSERT INTO business_events
           (id, event_type, entity_type, entity_id, actor_subject, request_id, occurred_at, payload_json)
           VALUES (?, 'payment.exceeds_balance', 'order', ?, ?, ?, ?, ?)`,
          [
            this.clock.uuid(),
            orderId,
            actor,
            requestId,
            this.clock.nowIso(),
            JSON.stringify({ order_id: orderId }),
          ],
        );
      });
    } catch {
      // El evento es observabilidad secundaria; no debe ocultar el error de saldo.
    }
  }
}

function nextCalendarDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  const next = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, (day ?? 1) + 1));
  return [next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-");
}

export function createPayment(
  executor: TursoExecutor,
  clock: TursoClock,
  input: CreatePaymentRequest,
  actor: string,
  requestId: string,
): Promise<Payment> {
  return new PaymentRepository(executor, clock).create(input, actor, requestId);
}

export function listPaymentsByOrder(
  executor: TursoExecutor,
  clock: TursoClock,
  orderId: string,
): Promise<readonly Payment[]> {
  return new PaymentRepository(executor, clock).listByOrder(orderId);
}

export function listPayments(
  executor: TursoExecutor,
  clock: TursoClock,
  query: PaymentListQuery,
): Promise<{ readonly payments: readonly PaymentListItem[]; readonly total: number }> {
  return new PaymentRepository(executor, clock).list(query);
}

export function listActivePaymentMethods(
  executor: TursoExecutor,
  clock: TursoClock,
): Promise<readonly PaymentMethod[]> {
  return new PaymentRepository(executor, clock).listActiveMethods();
}

export function getOrderBalanceSnapshot(
  executor: TursoExecutor,
  clock: TursoClock,
  orderId: string,
): Promise<OrderBalanceSnapshot> {
  return new PaymentRepository(executor, clock).getOrderBalance(orderId);
}
