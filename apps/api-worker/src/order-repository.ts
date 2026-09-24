import {
  calculateQuote,
  type QuoteCalculation,
  type QuoteCalculationLineInput,
} from "@publiex/domain";

import { withIdempotency } from "./idempotency";
import {
  inTransaction,
  RecordNotFoundError,
  RevisionConflictError,
  systemClock,
  TursoUnavailableError,
} from "./turso";
import type { SqlRow, TursoClock, TursoExecutor } from "./turso";
import type { OrderListQuery } from "@publiex/api-contract";
import type { QuoteInput, QuoteItemInput } from "./quote-repository";

export type OrderStatus = "pending" | "done" | "delivered";

export interface OrderInput extends QuoteInput {
  readonly cut_requested?: boolean;
}

export interface OrderItem {
  readonly id: string;
  readonly order_id: string;
  readonly sort_order: number;
  readonly product_id: string | null;
  readonly product_variant_id: string | null;
  readonly category_name_snapshot: string;
  readonly product_name_snapshot: string;
  readonly variant_name_snapshot: string | null;
  readonly description_snapshot: string | null;
  readonly quantity: number;
  readonly listed_unit_price_minor: number;
  readonly applied_unit_price_minor: number;
  readonly quantity_discount_per_unit_minor: number;
  readonly manual_line_discount_minor: number;
  readonly gross_minor: number;
  readonly quantity_discount_total_minor: number;
  readonly manual_line_discount_total_minor: number;
  readonly allocated_general_discount_minor: number;
  readonly taxable_minor: number;
  readonly tax_minor: number;
  readonly line_total_minor: number;
  readonly is_custom: boolean;
  readonly created_at: string;
}

export interface OrderSummary {
  readonly id: string;
  readonly document_number: string;
  readonly source_quote_id: string | null;
  readonly status: OrderStatus;
  readonly cut_requested: boolean;
  readonly currency: "USD";
  readonly business_date: string;
  readonly items_subtotal_minor: number;
  readonly general_discount_minor: number;
  readonly tax_minor: number;
  readonly total_minor: number;
  readonly paid_minor: number;
  readonly balance_minor: number;
  readonly revision: number;
  readonly created_by: string;
  readonly updated_by: string;
  readonly created_at: string;
  readonly updated_at: string;
  readonly item_count: number;
  readonly customer_name_snapshot?: string | null;
}

export interface Order extends OrderSummary {
  readonly expires_at: string | null;
  readonly customer_id: string | null;
  readonly customer_name_snapshot: string | null;
  readonly contact_phone_snapshot: string | null;
  readonly contact_email_snapshot: string | null;
  readonly document_snapshot: string | null;
  readonly address_snapshot: string | null;
  readonly tax_enabled: boolean;
  readonly tax_rate_basis_points: number;
  readonly payment_terms_snapshot: string | null;
  readonly delivery_terms_snapshot: string | null;
  readonly conditions_snapshot: string | null;
  readonly notes: string | null;
  readonly items: readonly OrderItem[];
}

export class OrderValidationError extends Error {
  constructor(message = "El pedido no tiene datos validos.") {
    super(message);
    this.name = "OrderValidationError";
  }
}

export class OrderTransitionError extends Error {
  constructor(message = "La transicion del pedido no es valida.") {
    super(message);
    this.name = "OrderTransitionError";
  }
}

export class OrderConversionConflictError extends Error {
  constructor() {
    super("La cotizacion ya fue convertida a otro pedido.");
    this.name = "OrderConversionConflictError";
  }
}

interface ResolvedCustomer {
  readonly id: string | null;
  readonly name: string | null;
  readonly phone: string | null;
  readonly email: string | null;
  readonly document: string | null;
  readonly address: string | null;
}

interface ResolvedItem {
  readonly input: QuoteItemInput;
  readonly product_id: string | null;
  readonly product_variant_id: string | null;
  readonly category_name_snapshot: string;
  readonly product_name_snapshot: string;
  readonly variant_name_snapshot: string | null;
  readonly description_snapshot: string | null;
  readonly listed_unit_price_minor: number;
  readonly applied_unit_price_minor: number;
  readonly quantity_discount_per_unit_minor: number;
  readonly is_custom: boolean;
}

function text(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
}

function nullableText(value: unknown): string | null {
  return value === undefined || value === null ? null : text(value);
}

function safeNonNegative(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new OrderValidationError(`${field} debe ser un entero seguro no negativo.`);
  }
  return value;
}

function safePositive(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) {
    throw new OrderValidationError(`${field} debe ser un entero seguro positivo.`);
  }
  return value;
}

function validEmail(value: string | null): boolean {
  return value === null || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function validateInput(input: OrderInput): void {
  if (!input || input.currency !== "USD") throw new OrderValidationError("La moneda debe ser USD.");
  if (!text(input.business_date)) throw new OrderValidationError("business_date es obligatorio.");
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new OrderValidationError("El pedido debe tener items.");
  }
  safeNonNegative(input.general_discount_minor, "general_discount_minor");
  if (typeof input.tax_enabled !== "boolean") {
    throw new OrderValidationError("tax_enabled no es valido.");
  }
  const taxRate = safeNonNegative(input.tax_rate_basis_points, "tax_rate_basis_points");
  if (taxRate > 10_000) {
    throw new OrderValidationError("tax_rate_basis_points debe estar entre 0 y 10000.");
  }
  if (input.cut_requested !== undefined && typeof input.cut_requested !== "boolean") {
    throw new OrderValidationError("cut_requested no es valido.");
  }
  const seen = new Set<number>();
  for (const item of input.items) {
    safeNonNegative(item.sort_order, "sort_order");
    if (seen.has(item.sort_order)) throw new OrderValidationError("sort_order duplicado.");
    seen.add(item.sort_order);
    safePositive(item.quantity, "quantity");
    for (const field of [
      "listed_unit_price_minor",
      "applied_unit_price_minor",
      "quantity_discount_per_unit_minor",
      "manual_line_discount_minor",
    ] as const) {
      if (item[field] !== undefined) safeNonNegative(item[field], field);
    }
  }
}

function rowString(row: SqlRow, key: string): string | null {
  return row[key] === null || row[key] === undefined ? null : String(row[key]);
}

function rowOrderItem(row: SqlRow): OrderItem {
  return {
    id: String(row.id),
    order_id: String(row.order_id),
    sort_order: Number(row.sort_order),
    product_id: rowString(row, "product_id"),
    product_variant_id: rowString(row, "product_variant_id"),
    category_name_snapshot: String(row.category_name_snapshot),
    product_name_snapshot: String(row.product_name_snapshot),
    variant_name_snapshot: rowString(row, "variant_name_snapshot"),
    description_snapshot: rowString(row, "description_snapshot"),
    quantity: Number(row.quantity),
    listed_unit_price_minor: Number(row.listed_unit_price_minor),
    applied_unit_price_minor: Number(row.applied_unit_price_minor),
    quantity_discount_per_unit_minor: Number(row.quantity_discount_per_unit_minor),
    manual_line_discount_minor: Number(row.manual_line_discount_minor),
    gross_minor: Number(row.gross_minor),
    quantity_discount_total_minor: Number(row.quantity_discount_total_minor),
    manual_line_discount_total_minor: Number(row.manual_line_discount_total_minor),
    allocated_general_discount_minor: Number(row.allocated_general_discount_minor),
    taxable_minor: Number(row.taxable_minor),
    tax_minor: Number(row.tax_minor),
    line_total_minor: Number(row.line_total_minor),
    is_custom: Number(row.is_custom) === 1,
    created_at: String(row.created_at),
  };
}

function rowOrder(row: SqlRow, items: readonly OrderItem[]): Order {
  return {
    id: String(row.id),
    document_number: String(row.document_number),
    source_quote_id: rowString(row, "source_quote_id"),
    status: String(row.status) as OrderStatus,
    cut_requested: Number(row.cut_requested) === 1,
    currency: "USD",
    business_date: String(row.business_date),
    items_subtotal_minor: Number(row.items_subtotal_minor),
    general_discount_minor: Number(row.general_discount_minor),
    tax_minor: Number(row.tax_minor),
    total_minor: Number(row.total_minor),
    paid_minor: Number(row.paid_minor),
    balance_minor: Number(row.balance_minor),
    revision: Number(row.revision),
    created_by: String(row.created_by),
    updated_by: String(row.updated_by),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    item_count: items.length,
    expires_at: rowString(row, "expires_at"),
    customer_id: rowString(row, "customer_id"),
    customer_name_snapshot: rowString(row, "customer_name_snapshot"),
    contact_phone_snapshot: rowString(row, "contact_phone_snapshot"),
    contact_email_snapshot: rowString(row, "contact_email_snapshot"),
    document_snapshot: rowString(row, "document_snapshot"),
    address_snapshot: rowString(row, "address_snapshot"),
    tax_enabled: Number(row.tax_enabled) === 1,
    tax_rate_basis_points: Number(row.tax_rate_basis_points),
    payment_terms_snapshot: rowString(row, "payment_terms_snapshot"),
    delivery_terms_snapshot: rowString(row, "delivery_terms_snapshot"),
    conditions_snapshot: rowString(row, "conditions_snapshot"),
    notes: rowString(row, "notes"),
    items,
  };
}

export class OrderRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock = systemClock,
  ) {}

  async create(
    input: OrderInput,
    actor: string,
    requestId: string,
    idempotencyKey?: string,
  ): Promise<Order> {
    validateInput(input);
    const operation = (transaction: TursoExecutor) =>
      this.createWithin(transaction, input, actor, requestId);
    if (idempotencyKey) {
      return (
        await withIdempotency(
          this.executor,
          this.clock,
          "orders:create",
          idempotencyKey,
          actor,
          input,
          operation,
        )
      ).value;
    }
    return inTransaction(this.executor, operation);
  }

  async get(id: string): Promise<Order | undefined> {
    return this.getWithin(this.executor, id);
  }

  async list(query: OrderListQuery = {}): Promise<OrderSummary[]> {
    const customerId = query.customer_id?.trim();
    if (query.customer_id !== undefined && !customerId) return [];
    const searchTerm = query.q?.trim().toLowerCase();
    const predicates: string[] = [];
    const args: unknown[] = [];
    if (customerId) {
      predicates.push("o.customer_id = ?");
      args.push(customerId);
    }
    if (searchTerm) {
      const pattern = `%${searchTerm}%`;
      predicates.push(
        `(lower(o.id) LIKE ? OR lower(o.document_number) LIKE ?
          OR lower(o.customer_name_snapshot) LIKE ?
          OR lower(COALESCE(o.contact_phone_snapshot, '')) LIKE ?
          OR lower(COALESCE(o.contact_email_snapshot, '')) LIKE ?
          OR lower(COALESCE(o.document_snapshot, '')) LIKE ?)`,
      );
      args.push(pattern, pattern, pattern, pattern, pattern, pattern);
    }
    const where = predicates.length > 0 ? `WHERE ${predicates.join(" AND ")}` : "";
    const result = await this.executor.execute(
      `SELECT o.id, o.document_number, o.source_quote_id, o.status, o.cut_requested,
              o.customer_name_snapshot,
              o.currency, o.business_date, o.items_subtotal_minor, o.general_discount_minor,
              o.tax_minor, o.total_minor, o.paid_minor, o.balance_minor, o.revision,
              o.created_by, o.updated_by, o.created_at, o.updated_at, COUNT(i.id) AS item_count
       FROM orders o LEFT JOIN order_items i ON i.order_id = o.id
       ${where}
       GROUP BY o.id ORDER BY o.updated_at DESC, o.id ASC`,
      args,
    );
    return result.rows.map((row) => this.summaryFromRow(row));
  }

  async update(
    id: string,
    input: OrderInput,
    expectedRevision: number,
    actor: string,
    requestId: string,
  ): Promise<Order> {
    validateInput(input);
    return inTransaction(this.executor, async (transaction) => {
      const current = await this.getWithin(transaction, id);
      if (!current) throw new RecordNotFoundError();
      if (current.revision !== expectedRevision) throw new RevisionConflictError();
      if (input.cut_requested === true && current.status !== "pending") {
        throw new OrderTransitionError("Solo un pedido pendiente puede solicitar corte.");
      }
      const resolved = await this.resolveInput(transaction, input);
      const calculation = calculateQuote(this.calculationInput(resolved, input));
      if (calculation.total_minor < current.paid_minor) {
        throw new OrderValidationError("El total no puede ser menor que lo pagado.");
      }
      const now = this.clock.nowIso();
      const result = await transaction.execute(
        `UPDATE orders SET customer_id = ?, customer_name_snapshot = ?, contact_phone_snapshot = ?,
           contact_email_snapshot = ?, document_snapshot = ?, address_snapshot = ?, business_date = ?,
           expires_at = ?, items_subtotal_minor = ?, general_discount_minor = ?, tax_enabled = ?,
           tax_rate_basis_points = ?, tax_minor = ?, total_minor = ?, balance_minor = ?,
           cut_requested = ?, payment_terms_snapshot = ?, delivery_terms_snapshot = ?,
           conditions_snapshot = ?, notes = ?, revision = revision + 1, updated_by = ?, updated_at = ?
         WHERE id = ? AND revision = ?`,
        [
          resolved.customer.id,
          resolved.customer.name,
          resolved.customer.phone,
          resolved.customer.email,
          resolved.customer.document,
          resolved.customer.address,
          text(input.business_date),
          nullableText(input.expires_at),
          calculation.items_subtotal_minor,
          calculation.general_discount_minor,
          calculation.tax_enabled ? 1 : 0,
          calculation.tax_rate_basis_points,
          calculation.tax_minor,
          calculation.total_minor,
          calculation.total_minor - current.paid_minor,
          input.cut_requested === undefined
            ? current.cut_requested
              ? 1
              : 0
            : input.cut_requested
              ? 1
              : 0,
          nullableText(input.payment_terms_snapshot),
          nullableText(input.delivery_terms_snapshot),
          nullableText(input.conditions_snapshot),
          nullableText(input.notes),
          actor,
          now,
          id,
          expectedRevision,
        ],
      );
      if (result.rowsAffected !== 1) throw new RevisionConflictError();
      await transaction.execute("DELETE FROM order_items WHERE order_id = ?", [id]);
      await this.insertItems(transaction, id, resolved.items, calculation, now);
      await this.eventAndAudit(transaction, id, "edited", actor, requestId, now, calculation);
      const updated = await this.getWithin(transaction, id);
      if (!updated) throw new TursoUnavailableError();
      return updated;
    });
  }

  async setStatus(
    id: string,
    status: OrderStatus,
    expectedRevision: number,
    actor: string,
    requestId: string,
  ): Promise<Order> {
    if (!["pending", "done", "delivered"].includes(status)) {
      throw new OrderValidationError("status no es valido.");
    }
    return inTransaction(this.executor, async (transaction) => {
      const current = await this.getWithin(transaction, id);
      if (!current) throw new RecordNotFoundError();
      if (current.revision !== expectedRevision) throw new RevisionConflictError();
      if (current.status === status)
        throw new OrderTransitionError("El pedido ya tiene ese estado.");
      const now = this.clock.nowIso();
      const result = await transaction.execute(
        "UPDATE orders SET status = ?, cut_requested = ?, revision = revision + 1, updated_by = ?, updated_at = ? WHERE id = ? AND revision = ?",
        [
          status,
          status === "pending" ? (current.cut_requested ? 1 : 0) : 0,
          actor,
          now,
          id,
          expectedRevision,
        ],
      );
      if (result.rowsAffected !== 1) throw new RevisionConflictError();
      await this.eventAndAudit(
        transaction,
        id,
        "status_changed",
        actor,
        requestId,
        now,
        undefined,
        {
          from: current.status,
          to: status,
        },
      );
      const updated = await this.getWithin(transaction, id);
      if (!updated) throw new TursoUnavailableError();
      return updated;
    });
  }

  async setCutRequested(
    id: string,
    requested: boolean,
    expectedRevision: number,
    actor: string,
    requestId: string,
  ): Promise<Order> {
    if (typeof requested !== "boolean")
      throw new OrderValidationError("cut_requested no es valido.");
    return inTransaction(this.executor, async (transaction) => {
      const current = await this.getWithin(transaction, id);
      if (!current) throw new RecordNotFoundError();
      if (current.revision !== expectedRevision) throw new RevisionConflictError();
      if (requested && current.status !== "pending") {
        throw new OrderTransitionError("Solo un pedido pendiente puede solicitar corte.");
      }
      const now = this.clock.nowIso();
      const result = await transaction.execute(
        "UPDATE orders SET cut_requested = ?, revision = revision + 1, updated_by = ?, updated_at = ? WHERE id = ? AND revision = ?",
        [requested ? 1 : 0, actor, now, id, expectedRevision],
      );
      if (result.rowsAffected !== 1) throw new RevisionConflictError();
      await this.eventAndAudit(transaction, id, "cut_requested", actor, requestId, now, undefined, {
        requested,
      });
      const updated = await this.getWithin(transaction, id);
      if (!updated) throw new TursoUnavailableError();
      return updated;
    });
  }

  /**
   * Removes an unconverted, unpaid order while preserving an audit record.
   * Orders that already participate in financial or quote history are kept
   * immutable so a convenience action cannot erase the commercial trail.
   */
  async remove(
    id: string,
    expectedRevision: number,
    actor: string,
    requestId: string,
  ): Promise<void> {
    await inTransaction(this.executor, async (transaction) => {
      const current = await this.getWithin(transaction, id);
      if (!current) throw new RecordNotFoundError();
      if (current.revision !== expectedRevision) throw new RevisionConflictError();
      if (current.source_quote_id) {
        throw new OrderTransitionError(
          "No se puede eliminar un pedido convertido desde una cotizacion.",
        );
      }

      const payments = await transaction.execute(
        "SELECT COUNT(*) AS count FROM payments WHERE order_id = ?",
        [id],
      );
      const receipts = await transaction.execute(
        "SELECT COUNT(*) AS count FROM receipts WHERE order_id = ?",
        [id],
      );
      if (
        current.paid_minor > 0 ||
        Number(payments.rows[0]?.count ?? 0) > 0 ||
        Number(receipts.rows[0]?.count ?? 0) > 0
      ) {
        throw new OrderTransitionError(
          "No se puede eliminar un pedido con pagos o recibos registrados.",
        );
      }

      const now = this.clock.nowIso();
      await transaction.execute(
        `INSERT INTO audit_log
         (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id, meta)
         VALUES (?, ?, 'orders', ?, 'delete', ?, ?, ?)`,
        [
          this.clock.uuid(),
          actor,
          id,
          now,
          requestId,
          JSON.stringify({ document_number: current.document_number }),
        ],
      );
      const result = await transaction.execute("DELETE FROM orders WHERE id = ? AND revision = ?", [
        id,
        expectedRevision,
      ]);
      if (result.rowsAffected !== 1) throw new RevisionConflictError();
    });
  }

  async convertQuote(
    quoteId: string,
    actor: string,
    requestId: string,
    idempotencyKey?: string,
  ): Promise<Order> {
    const operation = (transaction: TursoExecutor) =>
      this.convertQuoteWithin(transaction, quoteId, actor, requestId);
    try {
      if (idempotencyKey) {
        return (
          await withIdempotency(
            this.executor,
            this.clock,
            "orders:convert",
            idempotencyKey,
            actor,
            { quote_id: quoteId },
            operation,
          )
        ).value;
      }
      return await inTransaction(this.executor, operation);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!/unique constraint failed:\s*orders\.source_quote_id/i.test(message)) throw error;
      const raced = await this.executor.execute("SELECT id FROM orders WHERE source_quote_id = ?", [
        quoteId,
      ]);
      const racedId = raced.rows[0]?.id;
      if (racedId) {
        const existing = await this.get(String(racedId));
        if (existing) {
          if (idempotencyKey) {
            return (
              await withIdempotency(
                this.executor,
                this.clock,
                "orders:convert",
                idempotencyKey,
                actor,
                { quote_id: quoteId },
                async () => existing,
              )
            ).value;
          }
          return existing;
        }
      }
      throw new OrderConversionConflictError();
    }
  }

  private async createWithin(
    transaction: TursoExecutor,
    input: OrderInput,
    actor: string,
    requestId: string,
  ): Promise<Order> {
    const resolved = await this.resolveInput(transaction, input);
    const calculation = calculateQuote(this.calculationInput(resolved, input));
    const now = this.clock.nowIso();
    const sequence = await transaction.execute(
      "SELECT prefix, next_value, padding FROM document_sequences WHERE document_type = 'order'",
    );
    const sequenceRow = sequence.rows[0];
    if (!sequenceRow) throw new TursoUnavailableError();
    const nextValue = safePositive(Number(sequenceRow.next_value), "next_value");
    const padding = safePositive(Number(sequenceRow.padding), "padding");
    if (padding > 12 || nextValue >= Number.MAX_SAFE_INTEGER) {
      throw new OrderValidationError("La secuencia no es valida.");
    }
    const documentNumber = `${String(sequenceRow.prefix ?? "")}${String(nextValue).padStart(padding, "0")}`;
    const sequenceUpdate = await transaction.execute(
      "UPDATE document_sequences SET next_value = ?, updated_at = ? WHERE document_type = 'order' AND next_value = ?",
      [nextValue + 1, now, nextValue],
    );
    if (sequenceUpdate.rowsAffected !== 1) throw new RevisionConflictError();
    const id = this.clock.uuid();
    const insert = await transaction.execute(
      `INSERT INTO orders (
         id, document_number, source_quote_id, status, cut_requested, customer_id,
         customer_name_snapshot, contact_phone_snapshot, contact_email_snapshot,
         document_snapshot, address_snapshot, currency, business_date, expires_at,
         items_subtotal_minor, general_discount_minor, tax_enabled, tax_rate_basis_points,
         tax_minor, total_minor, paid_minor, balance_minor, payment_terms_snapshot,
         delivery_terms_snapshot, conditions_snapshot, notes, revision, created_by,
         updated_by, created_at, updated_at
       ) VALUES (?, ?, NULL, 'pending', ?, ?, ?, ?, ?, ?, ?, 'USD', ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`,
      [
        id,
        documentNumber,
        input.cut_requested ? 1 : 0,
        resolved.customer.id,
        resolved.customer.name,
        resolved.customer.phone,
        resolved.customer.email,
        resolved.customer.document,
        resolved.customer.address,
        text(input.business_date),
        nullableText(input.expires_at),
        calculation.items_subtotal_minor,
        calculation.general_discount_minor,
        calculation.tax_enabled ? 1 : 0,
        calculation.tax_rate_basis_points,
        calculation.tax_minor,
        calculation.total_minor,
        calculation.total_minor,
        nullableText(input.payment_terms_snapshot),
        nullableText(input.delivery_terms_snapshot),
        nullableText(input.conditions_snapshot),
        nullableText(input.notes),
        actor,
        actor,
        now,
        now,
      ],
    );
    if (insert.rowsAffected !== 1) throw new TursoUnavailableError();
    await this.insertItems(transaction, id, resolved.items, calculation, now);
    await this.eventAndAudit(transaction, id, "created", actor, requestId, now, calculation);
    const created = await this.getWithin(transaction, id);
    if (!created) throw new TursoUnavailableError();
    return created;
  }

  private async convertQuoteWithin(
    transaction: TursoExecutor,
    quoteId: string,
    actor: string,
    requestId: string,
  ): Promise<Order> {
    const quoteResult = await transaction.execute("SELECT * FROM quotes WHERE id = ?", [quoteId]);
    const quote = quoteResult.rows[0];
    if (!quote) throw new RecordNotFoundError();
    if (quote.converted_order_id !== null && quote.converted_order_id !== undefined) {
      const existing = await this.getWithin(transaction, String(quote.converted_order_id));
      if (!existing) throw new TursoUnavailableError();
      return existing;
    }
    if (String(quote.status) !== "open")
      throw new OrderTransitionError("Solo una cotizacion abierta puede convertirse.");
    const quoteItems = await transaction.execute(
      "SELECT * FROM quote_items WHERE quote_id = ? ORDER BY sort_order ASC",
      [quoteId],
    );
    if (quoteItems.rows.length === 0)
      throw new OrderValidationError("La cotizacion no tiene items.");
    const now = this.clock.nowIso();
    const sequence = await transaction.execute(
      "SELECT prefix, next_value, padding FROM document_sequences WHERE document_type = 'order'",
    );
    const sequenceRow = sequence.rows[0];
    if (!sequenceRow) throw new TursoUnavailableError();
    const nextValue = safePositive(Number(sequenceRow.next_value), "next_value");
    const padding = safePositive(Number(sequenceRow.padding), "padding");
    if (padding > 12 || nextValue >= Number.MAX_SAFE_INTEGER) {
      throw new OrderValidationError("La secuencia no es valida.");
    }
    const documentNumber = `${String(sequenceRow.prefix ?? "")}${String(nextValue).padStart(padding, "0")}`;
    const sequenceUpdate = await transaction.execute(
      "UPDATE document_sequences SET next_value = ?, updated_at = ? WHERE document_type = 'order' AND next_value = ?",
      [nextValue + 1, now, nextValue],
    );
    if (sequenceUpdate.rowsAffected !== 1) throw new RevisionConflictError();
    const orderId = this.clock.uuid();
    const insert = await transaction.execute(
      `INSERT INTO orders (
           id, document_number, source_quote_id, status, cut_requested, customer_id,
           customer_name_snapshot, contact_phone_snapshot, contact_email_snapshot,
           document_snapshot, address_snapshot, currency, business_date, expires_at,
           items_subtotal_minor, general_discount_minor, tax_enabled, tax_rate_basis_points,
           tax_minor, total_minor, paid_minor, balance_minor, payment_terms_snapshot,
           delivery_terms_snapshot, conditions_snapshot, notes, revision, created_by,
           updated_by, created_at, updated_at
         ) VALUES (?, ?, ?, 'pending', 0, ?, ?, ?, ?, ?, ?, 'USD', ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`,
      [
        orderId,
        documentNumber,
        quoteId,
        rowString(quote, "customer_id"),
        rowString(quote, "customer_name_snapshot"),
        rowString(quote, "contact_phone_snapshot"),
        rowString(quote, "contact_email_snapshot"),
        rowString(quote, "document_snapshot"),
        rowString(quote, "address_snapshot"),
        String(quote.business_date),
        rowString(quote, "expires_at"),
        Number(quote.items_subtotal_minor),
        Number(quote.general_discount_minor),
        Number(quote.tax_enabled),
        Number(quote.tax_rate_basis_points),
        Number(quote.tax_minor),
        Number(quote.total_minor),
        Number(quote.total_minor),
        rowString(quote, "payment_terms_snapshot"),
        rowString(quote, "delivery_terms_snapshot"),
        rowString(quote, "conditions_snapshot"),
        rowString(quote, "notes"),
        actor,
        actor,
        now,
        now,
      ],
    );
    if (insert.rowsAffected !== 1) throw new TursoUnavailableError();
    for (const row of quoteItems.rows) {
      await transaction.execute(
        `INSERT INTO order_items (
           id, order_id, sort_order, product_id, product_variant_id, category_name_snapshot,
           product_name_snapshot, variant_name_snapshot, description_snapshot, quantity,
           listed_unit_price_minor, applied_unit_price_minor, quantity_discount_per_unit_minor,
           manual_line_discount_minor, gross_minor, quantity_discount_total_minor,
           manual_line_discount_total_minor, allocated_general_discount_minor, taxable_minor,
           tax_minor, line_total_minor, is_custom, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          this.clock.uuid(),
          orderId,
          Number(row.sort_order),
          rowString(row, "product_id"),
          rowString(row, "product_variant_id"),
          String(row.category_name_snapshot),
          String(row.product_name_snapshot),
          rowString(row, "variant_name_snapshot"),
          rowString(row, "description_snapshot"),
          Number(row.quantity),
          Number(row.listed_unit_price_minor),
          Number(row.applied_unit_price_minor),
          Number(row.quantity_discount_per_unit_minor),
          Number(row.manual_line_discount_minor),
          Number(row.gross_minor),
          Number(row.quantity_discount_total_minor),
          Number(row.manual_line_discount_total_minor),
          Number(row.allocated_general_discount_minor),
          Number(row.taxable_minor),
          Number(row.tax_minor),
          Number(row.line_total_minor),
          Number(row.is_custom),
          now,
        ],
      );
    }
    const quoteUpdate = await transaction.execute(
      "UPDATE quotes SET status = 'converted', converted_order_id = ?, revision = revision + 1, updated_by = ?, updated_at = ? WHERE id = ? AND status = 'open' AND converted_order_id IS NULL",
      [orderId, actor, now, quoteId],
    );
    if (quoteUpdate.rowsAffected !== 1) throw new RevisionConflictError();
    await this.eventAndAudit(transaction, orderId, "converted", actor, requestId, now, undefined, {
      source_quote_id: quoteId,
    });
    await transaction.execute(
      "INSERT INTO quote_events (id, quote_id, event_type, actor, request_id, occurred_at, meta) VALUES (?, ?, 'converted', ?, ?, ?, ?)",
      [
        this.clock.uuid(),
        quoteId,
        actor,
        requestId,
        now,
        JSON.stringify({ source: "order_conversion" }),
      ],
    );
    await transaction.execute(
      "INSERT INTO audit_log (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id, meta) VALUES (?, ?, 'quotes', ?, 'converted', ?, ?, ?)",
      [this.clock.uuid(), actor, quoteId, now, requestId, JSON.stringify({ order_id: orderId })],
    );
    const created = await this.getWithin(transaction, orderId);
    if (!created) throw new TursoUnavailableError();
    return created;
  }

  private calculationInput(
    resolved: { items: readonly ResolvedItem[] },
    input: OrderInput,
  ): {
    lines: QuoteCalculationLineInput[];
    general_discount_minor: number;
    tax_enabled: boolean;
    tax_rate_basis_points: number;
  } {
    return {
      lines: resolved.items.map((item) => ({
        sort_order: item.input.sort_order,
        listed_unit_price_minor: item.listed_unit_price_minor,
        applied_unit_price_minor: item.applied_unit_price_minor,
        quantity: item.input.quantity,
        quantity_discount_per_unit_minor: item.quantity_discount_per_unit_minor,
        manual_line_discount_minor: item.input.manual_line_discount_minor,
      })),
      general_discount_minor: input.general_discount_minor,
      tax_enabled: input.tax_enabled,
      tax_rate_basis_points: input.tax_rate_basis_points,
    };
  }

  private async resolveInput(
    transaction: TursoExecutor,
    input: OrderInput,
  ): Promise<{ customer: ResolvedCustomer; items: ResolvedItem[] }> {
    let customer: ResolvedCustomer;
    if (input.customer_id) {
      const result = await transaction.execute(
        "SELECT id, name, legal_name, trade_name, phone, email, document_number, address FROM customers WHERE id = ? AND deleted_at IS NULL",
        [input.customer_id],
      );
      const row = result.rows[0];
      if (!row) throw new RecordNotFoundError();
      const name = text(row.name) ?? text(row.legal_name) ?? text(row.trade_name);
      const phone = text(row.phone);
      const email = text(row.email);
      if (!name || (email !== null && !validEmail(email))) {
        throw new OrderValidationError("El cliente no tiene datos identificables validos.");
      }
      customer = {
        id: String(row.id),
        name,
        phone,
        email,
        document: text(row.document_number),
        address: text(row.address),
      };
    } else {
      const name = text(input.customer_name_snapshot);
      const phone = text(input.contact_phone_snapshot);
      const email = text(input.contact_email_snapshot);
      const document = nullableText(input.document_snapshot);
      const address = nullableText(input.address_snapshot);
      if (!name && (phone || email || document || address)) {
        throw new OrderValidationError(
          "Un registro sin cliente no debe incluir datos de identidad.",
        );
      }
      if (!validEmail(email)) {
        throw new OrderValidationError("El email del contacto temporal no es valido.");
      }
      customer = {
        id: null,
        name,
        phone,
        email,
        document,
        address,
      };
    }
    const items: ResolvedItem[] = [];
    for (const item of input.items) {
      const isCustom = item.is_custom === true;
      if (isCustom) {
        const category = text(item.category_name_snapshot);
        const product = text(item.product_name_snapshot);
        if (
          item.product_id ||
          item.product_variant_id ||
          !category ||
          !product ||
          item.listed_unit_price_minor === undefined
        ) {
          throw new OrderValidationError("El item personalizado exige categoria, nombre y precio.");
        }
        items.push({
          input: item,
          product_id: null,
          product_variant_id: null,
          category_name_snapshot: category,
          product_name_snapshot: product,
          variant_name_snapshot: nullableText(item.variant_name_snapshot),
          description_snapshot: nullableText(item.description_snapshot),
          listed_unit_price_minor: item.listed_unit_price_minor,
          applied_unit_price_minor: item.applied_unit_price_minor ?? item.listed_unit_price_minor,
          quantity_discount_per_unit_minor: item.quantity_discount_per_unit_minor ?? 0,
          is_custom: true,
        });
        continue;
      }
      const productId = text(item.product_id);
      if (!productId) throw new OrderValidationError("El item enlazado exige product_id.");
      const product = await transaction.execute(
        `SELECT p.id, p.name, p.description, p.base_price_minor_usd, c.name AS category_name,
                v.id AS variant_id, v.name AS variant_name, v.price_minor_usd AS variant_price
         FROM products p JOIN categories c ON c.id = p.category_id
         LEFT JOIN product_variants v ON v.product_id = p.id AND v.id = ? AND v.is_active = 1
         WHERE p.id = ? AND p.is_active = 1`,
        [item.product_variant_id ?? null, productId],
      );
      const row = product.rows[0];
      if (!row) throw new RecordNotFoundError();
      if (item.product_variant_id && row.variant_id === null) {
        throw new OrderValidationError("La variante no pertenece al producto o esta inactiva.");
      }
      const listed =
        row.variant_id === null ? Number(row.base_price_minor_usd) : Number(row.variant_price);
      const applied = item.applied_unit_price_minor ?? listed;
      safeNonNegative(listed, "listed_unit_price_minor");
      safeNonNegative(applied, "applied_unit_price_minor");
      const discount = await transaction.execute(
        `SELECT amount_off_minor_usd FROM quantity_discounts
         WHERE product_id = ? AND minimum_quantity <= ? AND is_active = 1
         ORDER BY minimum_quantity DESC LIMIT 1`,
        [productId, item.quantity],
      );
      items.push({
        input: item,
        product_id: productId,
        product_variant_id: row.variant_id === null ? null : String(row.variant_id),
        category_name_snapshot: String(row.category_name),
        product_name_snapshot: String(row.name),
        variant_name_snapshot: row.variant_name === null ? null : String(row.variant_name),
        description_snapshot:
          row.description === null
            ? nullableText(item.description_snapshot)
            : String(row.description),
        listed_unit_price_minor: listed,
        applied_unit_price_minor: applied,
        quantity_discount_per_unit_minor: Number(discount.rows[0]?.amount_off_minor_usd ?? 0),
        is_custom: false,
      });
    }
    return { customer, items };
  }

  private async insertItems(
    transaction: TursoExecutor,
    orderId: string,
    items: readonly ResolvedItem[],
    calculation: QuoteCalculation,
    now: string,
  ): Promise<void> {
    for (const item of items) {
      const line = calculation.lines.find(
        (candidate) => candidate.sort_order === item.input.sort_order,
      );
      if (!line) throw new TursoUnavailableError();
      const result = await transaction.execute(
        `INSERT INTO order_items (
           id, order_id, sort_order, product_id, product_variant_id, category_name_snapshot,
           product_name_snapshot, variant_name_snapshot, description_snapshot, quantity,
           listed_unit_price_minor, applied_unit_price_minor, quantity_discount_per_unit_minor,
           manual_line_discount_minor, gross_minor, quantity_discount_total_minor,
           manual_line_discount_total_minor, allocated_general_discount_minor, taxable_minor,
           tax_minor, line_total_minor, is_custom, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          this.clock.uuid(),
          orderId,
          item.input.sort_order,
          item.product_id,
          item.product_variant_id,
          item.category_name_snapshot,
          item.product_name_snapshot,
          item.variant_name_snapshot,
          item.description_snapshot,
          item.input.quantity,
          line.listed_unit_price_minor,
          line.applied_unit_price_minor,
          line.quantity_discount_per_unit_minor,
          line.manual_line_discount_minor,
          line.gross_minor,
          line.quantity_discount_total_minor,
          line.manual_line_discount_total_minor,
          line.allocated_general_discount_minor,
          line.taxable_minor,
          line.tax_minor,
          line.line_total_minor,
          item.is_custom ? 1 : 0,
          now,
        ],
      );
      if (result.rowsAffected !== 1) throw new TursoUnavailableError();
    }
  }

  private async eventAndAudit(
    transaction: TursoExecutor,
    id: string,
    eventType: "created" | "edited" | "status_changed" | "cut_requested" | "converted",
    actor: string,
    requestId: string,
    now: string,
    calculation?: QuoteCalculation,
    extra?: Record<string, unknown>,
  ): Promise<void> {
    const meta = JSON.stringify({
      event: eventType,
      ...(calculation ? { total_minor: calculation.total_minor } : {}),
      ...extra,
    });
    await transaction.execute(
      "INSERT INTO order_events (id, order_id, event_type, actor, request_id, occurred_at, meta) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [this.clock.uuid(), id, eventType, actor, requestId, now, meta],
    );
    await transaction.execute(
      "INSERT INTO audit_log (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id, meta) VALUES (?, ?, 'orders', ?, ?, ?, ?, ?)",
      [
        this.clock.uuid(),
        actor,
        id,
        eventType === "status_changed"
          ? "update_status"
          : eventType === "cut_requested"
            ? "update_cut_requested"
            : eventType === "converted"
              ? "create"
              : eventType === "created"
                ? "create"
                : "update",
        now,
        requestId,
        meta,
      ],
    );
  }

  private summaryFromRow(row: SqlRow): OrderSummary {
    return {
      id: String(row.id),
      document_number: String(row.document_number),
      source_quote_id: rowString(row, "source_quote_id"),
      status: String(row.status) as OrderStatus,
      cut_requested: Number(row.cut_requested) === 1,
      currency: "USD",
      business_date: String(row.business_date),
      items_subtotal_minor: Number(row.items_subtotal_minor),
      general_discount_minor: Number(row.general_discount_minor),
      tax_minor: Number(row.tax_minor),
      total_minor: Number(row.total_minor),
      paid_minor: Number(row.paid_minor),
      balance_minor: Number(row.balance_minor),
      revision: Number(row.revision),
      created_by: String(row.created_by),
      updated_by: String(row.updated_by),
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
      item_count: Number(row.item_count),
      customer_name_snapshot: rowString(row, "customer_name_snapshot"),
    };
  }

  private async getWithin(executor: TursoExecutor, id: string): Promise<Order | undefined> {
    const result = await executor.execute("SELECT * FROM orders WHERE id = ?", [id]);
    const row = result.rows[0];
    if (!row) return undefined;
    const items = await executor.execute(
      "SELECT * FROM order_items WHERE order_id = ? ORDER BY sort_order ASC",
      [id],
    );
    return rowOrder(row, items.rows.map(rowOrderItem));
  }
}
