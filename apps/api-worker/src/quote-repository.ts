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
import type { QuoteListQuery } from "@publiex/api-contract";
import { OrderRepository, type Order } from "./order-repository";

export interface QuoteItemInput {
  readonly sort_order: number;
  readonly product_id?: string | null;
  readonly product_variant_id?: string | null;
  readonly category_name_snapshot?: string | null;
  readonly product_name_snapshot?: string | null;
  readonly variant_name_snapshot?: string | null;
  readonly description_snapshot?: string | null;
  readonly quantity: number;
  readonly listed_unit_price_minor?: number;
  readonly applied_unit_price_minor?: number;
  readonly quantity_discount_per_unit_minor?: number;
  readonly manual_line_discount_minor?: number;
  readonly is_custom?: boolean;
}

export interface QuoteInput {
  readonly currency: "USD";
  readonly business_date: string;
  readonly expires_at?: string | null;
  readonly customer_id?: string | null;
  readonly customer_name_snapshot?: string | null;
  readonly contact_phone_snapshot?: string | null;
  readonly contact_email_snapshot?: string | null;
  readonly document_snapshot?: string | null;
  readonly address_snapshot?: string | null;
  readonly payment_terms_snapshot?: string | null;
  readonly delivery_terms_snapshot?: string | null;
  readonly conditions_snapshot?: string | null;
  readonly notes?: string | null;
  readonly general_discount_minor: number;
  readonly tax_enabled: boolean;
  readonly tax_rate_basis_points: number;
  readonly items: readonly QuoteItemInput[];
  /** Admin-created quotes default to admin; public intake persists web. */
  readonly source?: QuoteSource;
  /** Restrict linked items to the currently published web catalog. */
  readonly public_catalog_only?: boolean;
}

export type QuoteSource = "admin" | "web";

export interface QuoteItem {
  readonly id: string;
  readonly quote_id: string;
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

export type QuoteStatus = "open" | "converted" | "closed";

export interface QuoteSummary {
  readonly id: string;
  readonly document_number: string;
  readonly status: QuoteStatus;
  readonly currency: "USD";
  readonly business_date: string;
  readonly items_subtotal_minor: number;
  readonly general_discount_minor: number;
  readonly tax_minor: number;
  readonly total_minor: number;
  readonly revision: number;
  readonly created_by: string;
  readonly updated_by: string;
  readonly created_at: string;
  readonly updated_at: string;
  readonly item_count: number;
  readonly customer_name_snapshot?: string | null;
  readonly source: QuoteSource;
}

export interface Quote extends QuoteSummary {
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
  readonly converted_order_id: string | null;
  readonly closed_at: string | null;
  readonly close_reason: string | null;
  readonly items: readonly QuoteItem[];
}

export class QuoteValidationError extends Error {
  constructor(message = "La cotizacion no tiene datos validos.") {
    super(message);
    this.name = "QuoteValidationError";
  }
}

export class DuplicateQuoteItemSortOrderError extends QuoteValidationError {
  constructor() {
    super("No se permiten items de cotizacion con el mismo sort_order.");
    this.name = "DuplicateQuoteItemSortOrderError";
  }
}

export class QuoteTransitionError extends Error {
  constructor(message = "La transicion de la cotizacion no es valida.") {
    super(message);
    this.name = "QuoteTransitionError";
  }
}

export class ConvertedOrderConflictError extends Error {
  constructor() {
    super("El pedido ya esta vinculado a otra cotizacion.");
    this.name = "ConvertedOrderConflictError";
  }
}

export class QuoteNumberConflictError extends Error {
  constructor() {
    super("El numero de cotizacion ya fue utilizado.");
    this.name = "QuoteNumberConflictError";
  }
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
    throw new QuoteValidationError(`${field} debe ser un entero seguro no negativo.`);
  }
  return value;
}

function safePositive(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) {
    throw new QuoteValidationError(`${field} debe ser un entero seguro positivo.`);
  }
  return value;
}

function safeDocumentNumber(value: unknown): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value <= 0 ||
    value >= Number.MAX_SAFE_INTEGER
  ) {
    throw new QuoteValidationError("El numero de cotizacion debe ser un entero seguro positivo.");
  }
  return value;
}

function documentNumber(prefix: unknown, value: number, padding: unknown): string {
  const width = safePositive(Number(padding), "padding");
  if (width > 12) throw new QuoteValidationError("padding no es valido.");
  return `${String(prefix ?? "")}${String(value).padStart(width, "0")}`;
}

function renumberReason(value: unknown): string {
  if (typeof value !== "string") throw new QuoteValidationError("La razon es obligatoria.");
  const reason = value.trim();
  if (
    !reason ||
    reason.length > 1000 ||
    [...reason].some((character) => {
      const codePoint = character.codePointAt(0) ?? 0;
      return codePoint <= 0x1f || codePoint === 0x7f;
    })
  ) {
    throw new QuoteValidationError("La razon debe ser valida y no contener controles.");
  }
  return reason;
}

function validateBaseInput(input: QuoteInput): void {
  if (!input || input.currency !== "USD") throw new QuoteValidationError("La moneda debe ser USD.");
  if (!text(input.business_date)) throw new QuoteValidationError("business_date es obligatorio.");
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new QuoteValidationError("La cotizacion debe tener items.");
  }
  safeNonNegative(input.general_discount_minor, "general_discount_minor");
  if (typeof input.tax_enabled !== "boolean")
    throw new QuoteValidationError("tax_enabled no es valido.");
  const taxRate = safeNonNegative(input.tax_rate_basis_points, "tax_rate_basis_points");
  if (taxRate > 10_000)
    throw new QuoteValidationError("tax_rate_basis_points debe estar entre 0 y 10000.");
  if (input.source !== undefined && input.source !== "admin" && input.source !== "web") {
    throw new QuoteValidationError("source no es valido.");
  }
  if (input.public_catalog_only !== undefined && typeof input.public_catalog_only !== "boolean") {
    throw new QuoteValidationError("public_catalog_only no es valido.");
  }
  const seen = new Set<number>();
  for (const item of input.items) {
    safeNonNegative(item.sort_order, "sort_order");
    if (seen.has(item.sort_order)) throw new DuplicateQuoteItemSortOrderError();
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

function validEmail(value: string | null): boolean {
  return value === null || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function rowString(row: SqlRow, key: string): string | null {
  return row[key] === null || row[key] === undefined ? null : String(row[key]);
}

function rowQuoteItem(row: SqlRow): QuoteItem {
  return {
    id: String(row.id),
    quote_id: String(row.quote_id),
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

function rowQuote(row: SqlRow, items: readonly QuoteItem[]): Quote {
  return {
    id: String(row.id),
    document_number: String(row.document_number),
    status: String(row.status) as QuoteStatus,
    currency: "USD",
    business_date: String(row.business_date),
    items_subtotal_minor: Number(row.items_subtotal_minor),
    general_discount_minor: Number(row.general_discount_minor),
    tax_minor: Number(row.tax_minor),
    total_minor: Number(row.total_minor),
    revision: Number(row.revision),
    created_by: String(row.created_by),
    updated_by: String(row.updated_by),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    item_count: items.length,
    source: row.source === "web" ? "web" : "admin",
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
    converted_order_id: rowString(row, "converted_order_id"),
    closed_at: rowString(row, "closed_at"),
    close_reason: rowString(row, "close_reason"),
    items,
  };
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

export interface PreparedQuote {
  readonly resolved: {
    readonly customer: ResolvedCustomer;
    readonly items: readonly ResolvedItem[];
  };
  readonly calculation: QuoteCalculation;
}

function isConvertedOrderUniqueViolation(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /unique constraint failed:\s*quotes\.converted_order_id/i.test(message);
}

function isQuoteNumberUniqueViolation(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /unique constraint failed:\s*(?:quote_number_history\.document_number|quotes\.document_number)/i.test(
    message,
  );
}

export class QuoteRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock = systemClock,
  ) {}

  async create(
    input: QuoteInput,
    actor: string,
    requestId: string,
    idempotencyKey?: string,
  ): Promise<Quote> {
    validateBaseInput(input);
    const operation = (transaction: TursoExecutor) =>
      this.createWithin(transaction, input, actor, requestId);
    if (idempotencyKey) {
      const result = await withIdempotency(
        this.executor,
        this.clock,
        "quotes:create",
        idempotencyKey,
        actor,
        input,
        operation,
      );
      return result.value;
    }
    return inTransaction(this.executor, operation);
  }

  async get(id: string): Promise<Quote | undefined> {
    return this.getWithin(this.executor, id);
  }

  async list(query: QuoteListQuery = {}): Promise<QuoteSummary[]> {
    const customerId = query.customer_id?.trim();
    if (query.customer_id !== undefined && !customerId) return [];
    const searchTerm = query.q?.trim().toLowerCase();
    const createdFrom = query.created_from?.trim();
    if (
      query.created_from !== undefined &&
      (!createdFrom || createdFrom.length > 64 || !Number.isFinite(Date.parse(createdFrom)))
    ) {
      return [];
    }
    const predicates: string[] = [];
    const args: unknown[] = [];
    if (customerId) {
      predicates.push("q.customer_id = ?");
      args.push(customerId);
    }
    if (searchTerm) {
      const pattern = `%${searchTerm}%`;
      predicates.push(
        `(lower(q.id) LIKE ? OR lower(q.document_number) LIKE ?
          OR lower(q.customer_name_snapshot) LIKE ?
          OR lower(COALESCE(q.contact_phone_snapshot, '')) LIKE ?
          OR lower(COALESCE(q.contact_email_snapshot, '')) LIKE ?
          OR lower(COALESCE(q.document_snapshot, '')) LIKE ?)`,
      );
      args.push(pattern, pattern, pattern, pattern, pattern, pattern);
    }
    if (createdFrom) {
      predicates.push("q.created_at >= ?");
      args.push(new Date(Date.parse(createdFrom)).toISOString());
    }
    const where = predicates.length > 0 ? `WHERE ${predicates.join(" AND ")}` : "";
    const result = await this.executor.execute(
      `SELECT q.id, q.document_number, q.status, q.currency, q.business_date,
              q.customer_name_snapshot,
              q.items_subtotal_minor, q.general_discount_minor, q.tax_minor, q.total_minor,
              q.revision, q.created_by, q.updated_by, q.created_at, q.updated_at,
              q.source,
              COUNT(i.id) AS item_count
       FROM quotes q LEFT JOIN quote_items i ON i.quote_id = q.id
       ${where}
       GROUP BY q.id ORDER BY q.updated_at DESC, q.id ASC`,
      args,
    );
    return result.rows.map((row) => ({
      id: String(row.id),
      document_number: String(row.document_number),
      status: String(row.status) as QuoteStatus,
      currency: "USD",
      business_date: String(row.business_date),
      items_subtotal_minor: Number(row.items_subtotal_minor),
      general_discount_minor: Number(row.general_discount_minor),
      tax_minor: Number(row.tax_minor),
      total_minor: Number(row.total_minor),
      revision: Number(row.revision),
      created_by: String(row.created_by),
      updated_by: String(row.updated_by),
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
      item_count: Number(row.item_count),
      customer_name_snapshot: rowString(row, "customer_name_snapshot"),
      source: row.source === "web" ? "web" : "admin",
    }));
  }

  async update(
    id: string,
    input: QuoteInput,
    expectedRevision: number,
    actor: string,
    requestId: string,
  ): Promise<Quote> {
    validateBaseInput(input);
    return inTransaction(this.executor, async (transaction) => {
      const current = await this.getWithin(transaction, id);
      if (!current) throw new RecordNotFoundError();
      if (current.status === "converted")
        throw new QuoteTransitionError("La cotizacion convertida no es editable.");
      if (current.status !== "open")
        throw new QuoteTransitionError("Solo una cotizacion abierta es editable.");
      if (current.revision !== expectedRevision) throw new RevisionConflictError();
      const resolved = await this.resolveInput(transaction, input);
      const calculation = calculateQuote(this.calculationInput(resolved, input));
      const now = this.clock.nowIso();
      const result = await transaction.execute(
        `UPDATE quotes SET customer_id = ?, customer_name_snapshot = ?, contact_phone_snapshot = ?,
           contact_email_snapshot = ?, document_snapshot = ?, address_snapshot = ?, business_date = ?,
           expires_at = ?, items_subtotal_minor = ?, general_discount_minor = ?, tax_enabled = ?,
           tax_rate_basis_points = ?, tax_minor = ?, total_minor = ?, payment_terms_snapshot = ?,
           delivery_terms_snapshot = ?, conditions_snapshot = ?, notes = ?, revision = revision + 1,
           updated_by = ?, updated_at = ? WHERE id = ? AND revision = ?`,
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
      await transaction.execute("DELETE FROM quote_items WHERE quote_id = ?", [id]);
      await this.insertItems(transaction, id, resolved.items, calculation, now);
      await this.eventAndAudit(transaction, id, "edited", actor, requestId, now, calculation);
      const updated = await this.getWithin(transaction, id);
      if (!updated) throw new TursoUnavailableError();
      return updated;
    });
  }

  async close(
    id: string,
    expectedRevision: number,
    reason: string | undefined,
    actor: string,
    requestId: string,
  ): Promise<Quote> {
    return this.transition(id, expectedRevision, "closed", actor, requestId, (transaction, now) =>
      transaction.execute(
        "UPDATE quotes SET status = 'closed', closed_at = ?, close_reason = ?, retention_state = 'active', retention_marked_at = NULL, retention_purge_at = NULL, revision = revision + 1, updated_by = ?, updated_at = ? WHERE id = ? AND revision = ? AND status = 'open'",
        [now, nullableText(reason), actor, now, id, expectedRevision],
      ),
    );
  }

  async reopen(
    id: string,
    expectedRevision: number,
    actor: string,
    requestId: string,
  ): Promise<Quote> {
    return this.transition(id, expectedRevision, "open", actor, requestId, (transaction, now) =>
      transaction.execute(
        "UPDATE quotes SET status = 'open', closed_at = NULL, close_reason = NULL, retention_state = 'active', retention_marked_at = NULL, retention_purge_at = NULL, revision = revision + 1, updated_by = ?, updated_at = ? WHERE id = ? AND revision = ? AND status = 'closed'",
        [actor, now, id, expectedRevision],
      ),
    );
  }

  async markConverted(
    id: string,
    expectedRevision: number,
    convertedOrderId: string,
    actor: string,
    requestId: string,
  ): Promise<Quote> {
    const orderId = text(convertedOrderId);
    if (!orderId) throw new QuoteValidationError("converted_order_id es obligatorio.");
    return this.transition(
      id,
      expectedRevision,
      "converted",
      actor,
      requestId,
      async (transaction, now) => {
        const existing = await transaction.execute(
          "SELECT id FROM quotes WHERE converted_order_id = ? AND id <> ?",
          [orderId, id],
        );
        if (existing.rows.length > 0) throw new ConvertedOrderConflictError();
        try {
          return await transaction.execute(
            "UPDATE quotes SET status = 'converted', converted_order_id = ?, revision = revision + 1, updated_by = ?, updated_at = ? WHERE id = ? AND revision = ? AND status = 'open'",
            [orderId, actor, now, id, expectedRevision],
          );
        } catch (error) {
          if (isConvertedOrderUniqueViolation(error)) throw new ConvertedOrderConflictError();
          throw error;
        }
      },
    );
  }

  async convertToOrder(
    id: string,
    actor: string,
    requestId: string,
    idempotencyKey?: string,
  ): Promise<Order> {
    return new OrderRepository(this.executor, this.clock).convertQuote(
      id,
      actor,
      requestId,
      idempotencyKey,
    );
  }

  private async transition(
    id: string,
    expectedRevision: number,
    target: QuoteStatus,
    actor: string,
    requestId: string,
    update: (transaction: TursoExecutor, now: string) => Promise<{ rowsAffected: number }>,
  ): Promise<Quote> {
    return inTransaction(this.executor, async (transaction) => {
      const current = await this.getWithin(transaction, id);
      if (!current) throw new RecordNotFoundError();
      if (current.revision !== expectedRevision) throw new RevisionConflictError();
      if (
        (target === "closed" && current.status !== "open") ||
        (target === "open" && current.status !== "closed") ||
        (target === "converted" && current.status !== "open")
      ) {
        throw new QuoteTransitionError();
      }
      const now = this.clock.nowIso();
      const result = await update(transaction, now);
      if (result.rowsAffected !== 1) throw new RevisionConflictError();
      await this.eventAndAudit(
        transaction,
        id,
        target === "open" ? "reopened" : target,
        actor,
        requestId,
        now,
      );
      const changed = await this.getWithin(transaction, id);
      if (!changed) throw new TursoUnavailableError();
      return changed;
    });
  }

  private async createWithin(
    transaction: TursoExecutor,
    input: QuoteInput,
    actor: string,
    requestId: string,
  ): Promise<Quote> {
    const prepared = await this.prepareForCreate(transaction, input);
    return this.createPreparedWithin(transaction, input, actor, requestId, prepared);
  }

  /** Resolve published catalog data and calculate money without consuming a sequence. */
  async prepareForCreate(transaction: TursoExecutor, input: QuoteInput): Promise<PreparedQuote> {
    validateBaseInput(input);
    const resolved = await this.resolveInput(transaction, input);
    const calculation = calculateQuote(this.calculationInput(resolved, input));
    return { resolved, calculation };
  }

  /** Persist a previously prepared quote in the caller's transaction. */
  async createPreparedWithin(
    transaction: TursoExecutor,
    input: QuoteInput,
    actor: string,
    requestId: string,
    prepared: PreparedQuote,
  ): Promise<Quote> {
    const { resolved, calculation } = prepared;
    const now = this.clock.nowIso();
    const sequence = await transaction.execute(
      "SELECT prefix, next_value, padding FROM document_sequences WHERE document_type = 'quote'",
    );
    const row = sequence.rows[0];
    if (!row) throw new TursoUnavailableError();
    const nextValue = safePositive(Number(row.next_value), "next_value");
    if (nextValue >= Number.MAX_SAFE_INTEGER)
      throw new QuoteValidationError("La secuencia excede el rango seguro.");
    const padding = safePositive(Number(row.padding), "padding");
    if (padding > 12) throw new QuoteValidationError("padding no es valido.");
    const documentNumber = `${String(row.prefix ?? "")}${String(nextValue).padStart(padding, "0")}`;
    const sequenceUpdate = await transaction.execute(
      "UPDATE document_sequences SET next_value = ?, updated_at = ? WHERE document_type = 'quote' AND next_value = ?",
      [nextValue + 1, now, nextValue],
    );
    if (sequenceUpdate.rowsAffected !== 1) throw new RevisionConflictError();
    const id = this.clock.uuid();
    const insert = await transaction.execute(
      `INSERT INTO quotes (
         id, document_number, status, customer_id, customer_name_snapshot,
         contact_phone_snapshot, contact_email_snapshot, document_snapshot, address_snapshot,
         currency, business_date, expires_at, items_subtotal_minor, general_discount_minor,
         tax_enabled, tax_rate_basis_points, tax_minor, total_minor, payment_terms_snapshot,
         delivery_terms_snapshot, conditions_snapshot, notes, revision, created_by, updated_by,
         created_at, updated_at, source
       ) VALUES (?, ?, 'open', ?, ?, ?, ?, ?, ?, 'USD', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)`,
      [
        id,
        documentNumber,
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
        nullableText(input.payment_terms_snapshot),
        nullableText(input.delivery_terms_snapshot),
        nullableText(input.conditions_snapshot),
        nullableText(input.notes),
        actor,
        actor,
        now,
        now,
        input.source ?? "admin",
      ],
    );
    if (insert.rowsAffected !== 1) throw new TursoUnavailableError();
    await this.insertItems(transaction, id, resolved.items, calculation, now);
    try {
      const history = await transaction.execute(
        `INSERT INTO quote_number_history
           (id, quote_id, document_number, assigned_at, actor, request_id, reason, change_type)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'issued')`,
        [
          this.clock.uuid(),
          id,
          documentNumber,
          now,
          actor,
          requestId,
          "Emisión inicial de cotización",
        ],
      );
      if (history.rowsAffected !== 1) throw new TursoUnavailableError();
    } catch (error) {
      if (isQuoteNumberUniqueViolation(error)) throw new QuoteNumberConflictError();
      throw error;
    }
    await this.eventAndAudit(transaction, id, "created", actor, requestId, now, calculation);
    const created = await this.getWithin(transaction, id);
    if (!created) throw new TursoUnavailableError();
    return created;
  }

  async renumber(
    id: string,
    expectedRevision: number,
    newNumber: number,
    reason: string,
    actor: string,
    requestId: string,
  ): Promise<Quote> {
    const numericNumber = safeDocumentNumber(newNumber);
    const normalizedReason = renumberReason(reason);
    return inTransaction(this.executor, async (transaction) => {
      const current = await this.getWithin(transaction, id);
      if (!current) throw new RecordNotFoundError();
      if (current.revision !== expectedRevision) throw new RevisionConflictError();

      const sequence = await transaction.execute(
        "SELECT prefix, next_value, padding FROM document_sequences WHERE document_type = 'quote'",
      );
      const sequenceRow = sequence.rows[0];
      if (!sequenceRow) throw new TursoUnavailableError();
      const nextValue = safePositive(Number(sequenceRow.next_value), "next_value");
      const formattedNumber = documentNumber(
        sequenceRow.prefix,
        numericNumber,
        sequenceRow.padding,
      );
      if (formattedNumber === current.document_number) throw new QuoteNumberConflictError();

      const existing = await transaction.execute(
        "SELECT document_number FROM quote_number_history WHERE document_number = ? LIMIT 1",
        [formattedNumber],
      );
      if (existing.rows.length > 0) throw new QuoteNumberConflictError();

      const now = this.clock.nowIso();
      try {
        const history = await transaction.execute(
          `INSERT INTO quote_number_history
             (id, quote_id, document_number, assigned_at, actor, request_id, reason, change_type)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'renumbered')`,
          [this.clock.uuid(), id, formattedNumber, now, actor, requestId, normalizedReason],
        );
        if (history.rowsAffected !== 1) throw new TursoUnavailableError();
      } catch (error) {
        if (isQuoteNumberUniqueViolation(error)) throw new QuoteNumberConflictError();
        throw error;
      }

      const quoteUpdate = await transaction.execute(
        `UPDATE quotes
            SET document_number = ?, revision = revision + 1, updated_by = ?, updated_at = ?
          WHERE id = ? AND revision = ?`,
        [formattedNumber, actor, now, id, expectedRevision],
      );
      if (quoteUpdate.rowsAffected !== 1) throw new RevisionConflictError();

      if (numericNumber >= nextValue) {
        if (numericNumber >= Number.MAX_SAFE_INTEGER - 1)
          throw new QuoteValidationError("La secuencia excede el rango seguro.");
        const sequenceUpdate = await transaction.execute(
          `UPDATE document_sequences
              SET next_value = ?, revision = revision + 1, updated_at = ?, updated_by = ?
            WHERE document_type = 'quote' AND next_value = ?`,
          [numericNumber + 1, now, actor, nextValue],
        );
        if (sequenceUpdate.rowsAffected !== 1) throw new RevisionConflictError();
      }

      await this.updatePublicQuoteReplayReference(transaction, id, formattedNumber);
      await this.eventAndAudit(
        transaction,
        id,
        "edited",
        actor,
        requestId,
        now,
        undefined,
        {
          event: "renumbered",
          old_document_number: current.document_number,
          new_document_number: formattedNumber,
          old_number: current.document_number,
          new_number: numericNumber,
          reason: normalizedReason,
        },
        "renumber",
      );
      const updated = await this.getWithin(transaction, id);
      if (!updated) throw new TursoUnavailableError();
      return updated;
    });
  }

  private calculationInput(
    resolved: { items: readonly ResolvedItem[] },
    input: QuoteInput,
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
    input: QuoteInput,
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
      if (!name || !validEmail(email))
        throw new QuoteValidationError("El cliente no tiene datos identificables validos.");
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
        throw new QuoteValidationError(
          "Un registro sin cliente no debe incluir datos de identidad.",
        );
      }
      if (!validEmail(email)) {
        throw new QuoteValidationError("El email del contacto temporal no es valido.");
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
          throw new QuoteValidationError("El item personalizado exige categoria, nombre y precio.");
        }
        const applied = item.applied_unit_price_minor ?? item.listed_unit_price_minor;
        items.push({
          input: item,
          product_id: null,
          product_variant_id: null,
          category_name_snapshot: category,
          product_name_snapshot: product,
          variant_name_snapshot: nullableText(item.variant_name_snapshot),
          description_snapshot: nullableText(item.description_snapshot),
          listed_unit_price_minor: item.listed_unit_price_minor,
          applied_unit_price_minor: applied,
          quantity_discount_per_unit_minor: item.quantity_discount_per_unit_minor ?? 0,
          is_custom: true,
        });
        continue;
      }
      const productId = text(item.product_id);
      if (!productId) throw new QuoteValidationError("El item enlazado exige product_id.");
      const product = await transaction.execute(
        `SELECT p.id, p.name, p.description, p.base_price_minor_usd, c.name AS category_name,
                v.id AS variant_id, v.name AS variant_name, v.price_minor_usd AS variant_price
         FROM products p JOIN categories c ON c.id = p.category_id
         LEFT JOIN product_variants v ON v.product_id = p.id AND v.id = ? AND v.is_active = 1
         WHERE p.id = ? AND p.is_active = 1
           ${input.public_catalog_only ? "AND p.is_web_visible = 1" : ""}`,
        [item.product_variant_id ?? null, productId],
      );
      const row = product.rows[0];
      if (!row) throw new RecordNotFoundError();
      if (item.product_variant_id && row.variant_id === null)
        throw new QuoteValidationError("La variante no pertenece al producto.");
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
    quoteId: string,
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
        `INSERT INTO quote_items (
           id, quote_id, sort_order, product_id, product_variant_id, category_name_snapshot,
           product_name_snapshot, variant_name_snapshot, description_snapshot, quantity,
           listed_unit_price_minor, applied_unit_price_minor, quantity_discount_per_unit_minor,
           manual_line_discount_minor, gross_minor, quantity_discount_total_minor,
           manual_line_discount_total_minor, allocated_general_discount_minor, taxable_minor,
           tax_minor, line_total_minor, is_custom, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          this.clock.uuid(),
          quoteId,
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
    eventType: "created" | "edited" | "closed" | "reopened" | "converted",
    actor: string,
    requestId: string,
    now: string,
    calculation?: QuoteCalculation,
    additionalMeta?: Readonly<Record<string, unknown>>,
    actionOverride?: string,
  ): Promise<void> {
    const meta = JSON.stringify({
      event: eventType,
      ...(calculation
        ? {
            total_minor: calculation.total_minor,
            revision: eventType === "created" ? 1 : undefined,
          }
        : {}),
      ...additionalMeta,
    });
    await transaction.execute(
      "INSERT INTO quote_events (id, quote_id, event_type, actor, request_id, occurred_at, meta) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [this.clock.uuid(), id, eventType, actor, requestId, now, meta],
    );
    await transaction.execute(
      "INSERT INTO audit_log (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id, meta) VALUES (?, ?, 'quotes', ?, ?, ?, ?, ?)",
      [
        this.clock.uuid(),
        actor,
        id,
        actionOverride ?? (eventType === "created" ? "create" : eventType),
        now,
        requestId,
        meta,
      ],
    );
  }

  private async updatePublicQuoteReplayReference(
    transaction: TursoExecutor,
    quoteId: string,
    documentNumber: string,
  ): Promise<void> {
    const guards = await transaction.execute(
      `SELECT visitor_hash, fingerprint_hash, result_json
         FROM public_quote_duplicate_guards
        WHERE quote_id = ?`,
      [quoteId],
    );
    for (const guard of guards.rows) {
      const visitorHash = String(guard.visitor_hash ?? "");
      const fingerprintHash = String(guard.fingerprint_hash ?? "");
      try {
        const parsed: unknown = JSON.parse(String(guard.result_json ?? ""));
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
        const next = { ...(parsed as Record<string, unknown>), reference: documentNumber };
        await transaction.execute(
          `UPDATE public_quote_duplicate_guards
              SET result_json = ?
            WHERE visitor_hash = ? AND fingerprint_hash = ? AND quote_id = ?`,
          [JSON.stringify(next), visitorHash, fingerprintHash, quoteId],
        );
      } catch {
        await transaction.execute(
          `DELETE FROM public_quote_duplicate_guards
            WHERE visitor_hash = ? AND fingerprint_hash = ? AND quote_id = ?`,
          [visitorHash, fingerprintHash, quoteId],
        );
      }
    }
  }

  private async getWithin(executor: TursoExecutor, id: string): Promise<Quote | undefined> {
    const quote = await executor.execute("SELECT * FROM quotes WHERE id = ?", [id]);
    const row = quote.rows[0];
    if (!row) return undefined;
    const items = await executor.execute(
      "SELECT * FROM quote_items WHERE quote_id = ? ORDER BY sort_order ASC",
      [id],
    );
    return rowQuote(row, items.rows.map(rowQuoteItem));
  }
}
