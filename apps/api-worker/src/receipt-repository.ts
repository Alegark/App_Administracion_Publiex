import type { CreateReceiptRequest, Receipt, ReceiptItem } from "@publiex/api-contract";

import { withIdempotency } from "./idempotency";
import {
  inTransaction,
  RecordNotFoundError,
  RevisionConflictError,
  systemClock,
  TursoUnavailableError,
} from "./turso";
import type { SqlRow, TursoClock, TursoExecutor } from "./turso";

const RECEIPT_IDEMPOTENCY_SCOPE = "receipts.create";

export class ReceiptValidationError extends Error {
  constructor(message = "El recibo no tiene datos validos.") {
    super(message);
    this.name = "ReceiptValidationError";
  }
}

interface NormalizedReceiptInput {
  readonly generatedForPaymentId: string | null;
}

function requiredText(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== "string") throw new ReceiptValidationError(`${field} no es valido.`);
  const normalized = value.trim();
  if (!normalized || normalized.length > maxLength) {
    throw new ReceiptValidationError(`${field} no es valido.`);
  }
  return normalized;
}

function nullableText(value: unknown, field: string, maxLength: number): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new ReceiptValidationError(`${field} no es valido.`);
  const normalized = value.trim();
  if (normalized.length > maxLength) {
    throw new ReceiptValidationError(`${field} no es valido.`);
  }
  return normalized || null;
}

function normalizeInput(input: CreateReceiptRequest | undefined): NormalizedReceiptInput {
  if (input === undefined || input === null) return { generatedForPaymentId: null };
  if (typeof input !== "object" || Array.isArray(input)) {
    throw new ReceiptValidationError();
  }
  return {
    generatedForPaymentId: nullableText(
      input.generated_for_payment_id,
      "generated_for_payment_id",
      200,
    ),
  };
}

function rowText(row: SqlRow, key: string): string | null {
  const value = row[key];
  return value === null || value === undefined ? null : String(value);
}

function requiredRowText(row: SqlRow, key: string, maxLength: number): string {
  const value = rowText(row, key);
  if (!value || value.length > maxLength) throw new TursoUnavailableError();
  return value;
}

function nullableRowText(row: SqlRow, key: string, maxLength: number): string | null {
  const value = rowText(row, key);
  if (value !== null && value.length > maxLength) throw new TursoUnavailableError();
  return value;
}

function rowInteger(row: SqlRow, key: string, min = 0): number {
  const value = row[key];
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= min) return value;
  if (typeof value === "bigint") {
    const max = BigInt(Number.MAX_SAFE_INTEGER);
    if (value <= max && value >= BigInt(min)) return Number(value);
  }
  throw new TursoUnavailableError();
}

function rowBoolean(row: SqlRow, key: string): boolean {
  const value = rowInteger(row, key);
  if (value !== 0 && value !== 1) throw new TursoUnavailableError();
  return value === 1;
}

function rowStatus(row: SqlRow): Receipt["order_status"] {
  const value = rowText(row, "order_status");
  if (value !== "pending" && value !== "done" && value !== "delivered") {
    throw new TursoUnavailableError();
  }
  return value;
}

function rowReceiptItem(row: SqlRow): ReceiptItem {
  return {
    id: requiredRowText(row, "id", 200),
    receipt_id: requiredRowText(row, "receipt_id", 200),
    sort_order: rowInteger(row, "sort_order"),
    category_name_snapshot: requiredRowText(row, "category_name_snapshot", 300),
    product_name_snapshot: requiredRowText(row, "product_name_snapshot", 300),
    variant_name_snapshot: nullableRowText(row, "variant_name_snapshot", 300),
    description_snapshot: nullableRowText(row, "description_snapshot", 2000),
    quantity: rowInteger(row, "quantity", 1),
    unit_price_minor: rowInteger(row, "unit_price_minor"),
    discount_minor: rowInteger(row, "discount_minor"),
    line_total_minor: rowInteger(row, "line_total_minor"),
  };
}

function rowReceipt(row: SqlRow, items: readonly ReceiptItem[]): Receipt {
  const total = rowInteger(row, "total_minor");
  const paid = rowInteger(row, "paid_minor");
  const balance = rowInteger(row, "balance_minor");
  if (paid > total || balance !== total - paid || items.length === 0) {
    throw new TursoUnavailableError();
  }
  if (rowText(row, "currency") !== "USD") throw new TursoUnavailableError();
  const taxRate = rowInteger(row, "tax_rate_basis_points");
  if (taxRate > 10_000) throw new TursoUnavailableError();

  return {
    id: requiredRowText(row, "id", 200),
    document_number: requiredRowText(row, "document_number", 100),
    order_id: requiredRowText(row, "order_id", 200),
    order_document_number: requiredRowText(row, "order_document_number", 100),
    order_status: rowStatus(row),
    customer_id: nullableRowText(row, "customer_id", 200),
    customer_name_snapshot: nullableRowText(row, "customer_name_snapshot", 300),
    contact_phone_snapshot: nullableRowText(row, "contact_phone_snapshot", 100),
    contact_email_snapshot: nullableRowText(row, "contact_email_snapshot", 320),
    document_snapshot: nullableRowText(row, "document_snapshot", 100),
    address_snapshot: nullableRowText(row, "address_snapshot", 1000),
    currency: "USD",
    business_date: requiredRowText(row, "business_date", 40),
    items_subtotal_minor: rowInteger(row, "items_subtotal_minor"),
    general_discount_minor: rowInteger(row, "general_discount_minor"),
    tax_enabled: rowBoolean(row, "tax_enabled"),
    tax_rate_basis_points: taxRate,
    tax_minor: rowInteger(row, "tax_minor"),
    total_minor: total,
    paid_minor: paid,
    balance_minor: balance,
    generated_for_payment_id: nullableRowText(row, "generated_for_payment_id", 200),
    supersedes_receipt_id: nullableRowText(row, "supersedes_receipt_id", 200),
    created_by: requiredRowText(row, "created_by", 200),
    created_at: requiredRowText(row, "created_at", 100),
    items,
  };
}

const RECEIPT_COLUMNS = `
  id, document_number, order_id, order_document_number, order_status,
  customer_id, customer_name_snapshot, contact_phone_snapshot,
  contact_email_snapshot, document_snapshot, address_snapshot, currency,
  business_date, items_subtotal_minor, general_discount_minor, tax_enabled,
  tax_rate_basis_points, tax_minor, total_minor, paid_minor, balance_minor,
  generated_for_payment_id, supersedes_receipt_id, created_by, created_at`;

const RECEIPT_ITEM_COLUMNS = `
  id, receipt_id, sort_order, category_name_snapshot, product_name_snapshot,
  variant_name_snapshot, description_snapshot, quantity, unit_price_minor,
  discount_minor, line_total_minor`;

export class ReceiptRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock = systemClock,
  ) {}

  async create(
    orderId: string,
    input: CreateReceiptRequest | undefined,
    actor: string,
    requestId: string,
    idempotencyKey?: string,
  ): Promise<Receipt> {
    const normalizedOrderId = requiredText(orderId, "orderId", 200);
    const normalized = normalizeInput(input);
    const normalizedActor = requiredText(actor, "actor", 200);
    const normalizedRequestId = requiredText(requestId, "requestId", 200);
    const operation = (transaction: TursoExecutor) =>
      this.createWithin(
        transaction,
        normalizedOrderId,
        normalized,
        normalizedActor,
        normalizedRequestId,
      );

    if (idempotencyKey) {
      const normalizedKey = requiredText(idempotencyKey, "idempotencyKey", 200);
      return (
        await withIdempotency(
          this.executor,
          this.clock,
          RECEIPT_IDEMPOTENCY_SCOPE,
          normalizedKey,
          normalizedActor,
          {
            order_id: normalizedOrderId,
            generated_for_payment_id: normalized.generatedForPaymentId,
          },
          operation,
        )
      ).value;
    }
    return inTransaction(this.executor, operation);
  }

  async getLatest(orderId: string): Promise<Receipt | undefined> {
    const normalizedOrderId = requiredText(orderId, "orderId", 200);
    const result = await this.executor.execute(
      `SELECT ${RECEIPT_COLUMNS}
       FROM receipts
       WHERE order_id = ?
       ORDER BY created_at DESC, id DESC
       LIMIT 1`,
      [normalizedOrderId],
    );
    const row = result.rows[0];
    if (!row) return undefined;
    return this.loadWithItems(this.executor, row);
  }

  private async createWithin(
    transaction: TursoExecutor,
    orderId: string,
    input: NormalizedReceiptInput,
    actor: string,
    requestId: string,
  ): Promise<Receipt> {
    const orderResult = await transaction.execute(
      `SELECT id, document_number, status, customer_id, customer_name_snapshot,
              contact_phone_snapshot, contact_email_snapshot, document_snapshot,
              address_snapshot, currency, business_date, items_subtotal_minor,
              general_discount_minor, tax_enabled, tax_rate_basis_points, tax_minor,
              total_minor, paid_minor, balance_minor
       FROM orders WHERE id = ?`,
      [orderId],
    );
    const order = orderResult.rows[0];
    if (!order) throw new RecordNotFoundError();
    if (rowText(order, "currency") !== "USD") {
      throw new ReceiptValidationError("El pedido no tiene una moneda compatible.");
    }
    const paymentId = input.generatedForPaymentId;
    if (paymentId) {
      const payment = await transaction.execute("SELECT id, order_id FROM payments WHERE id = ?", [
        paymentId,
      ]);
      const paymentRow = payment.rows[0];
      if (!paymentRow || String(paymentRow.order_id) !== orderId) {
        throw new ReceiptValidationError("El pago no pertenece al pedido.");
      }
    }

    const itemResult = await transaction.execute(
      `SELECT sort_order, category_name_snapshot, product_name_snapshot,
              variant_name_snapshot, description_snapshot, quantity,
              applied_unit_price_minor, quantity_discount_total_minor,
              manual_line_discount_total_minor, allocated_general_discount_minor,
              line_total_minor
       FROM order_items
       WHERE order_id = ?
       ORDER BY sort_order ASC`,
      [orderId],
    );
    if (itemResult.rows.length === 0) {
      throw new ReceiptValidationError("El pedido no tiene productos.");
    }

    const now = this.clock.nowIso();
    const sequence = await transaction.execute(
      "SELECT prefix, next_value, padding FROM document_sequences WHERE document_type = 'receipt'",
    );
    const sequenceRow = sequence.rows[0];
    if (!sequenceRow) throw new TursoUnavailableError();
    const nextValue = rowInteger(sequenceRow, "next_value", 1);
    const padding = rowInteger(sequenceRow, "padding", 1);
    if (padding > 12 || nextValue >= Number.MAX_SAFE_INTEGER) {
      throw new ReceiptValidationError("La secuencia no es valida.");
    }
    const documentNumber = `${String(sequenceRow.prefix ?? "")}${String(nextValue).padStart(padding, "0")}`;
    const sequenceUpdate = await transaction.execute(
      "UPDATE document_sequences SET next_value = ?, updated_at = ? WHERE document_type = 'receipt' AND next_value = ?",
      [nextValue + 1, now, nextValue],
    );
    if (sequenceUpdate.rowsAffected !== 1) throw new RevisionConflictError();

    const receiptId = this.clock.uuid();
    const previous = await transaction.execute(
      `SELECT id FROM receipts
       WHERE order_id = ?
       ORDER BY created_at DESC, id DESC
       LIMIT 1`,
      [orderId],
    );
    const supersedesReceiptId = previous.rows[0]
      ? requiredRowText(previous.rows[0], "id", 200)
      : null;
    const insert = await transaction.execute(
      `INSERT INTO receipts (
         id, document_number, order_id, order_document_number, order_status,
         customer_id, customer_name_snapshot, contact_phone_snapshot,
         contact_email_snapshot, document_snapshot, address_snapshot, currency,
         business_date, items_subtotal_minor, general_discount_minor, tax_enabled,
         tax_rate_basis_points, tax_minor, total_minor, paid_minor, balance_minor,
         generated_for_payment_id, supersedes_receipt_id, created_by, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'USD', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        receiptId,
        documentNumber,
        orderId,
        requiredRowText(order, "document_number", 100),
        rowStatus({ order_status: order.status }),
        nullableRowText(order, "customer_id", 200),
        nullableRowText(order, "customer_name_snapshot", 300),
        nullableRowText(order, "contact_phone_snapshot", 100),
        nullableRowText(order, "contact_email_snapshot", 320),
        nullableRowText(order, "document_snapshot", 100),
        nullableRowText(order, "address_snapshot", 1000),
        requiredRowText(order, "business_date", 40),
        rowInteger(order, "items_subtotal_minor"),
        rowInteger(order, "general_discount_minor"),
        rowBoolean(order, "tax_enabled") ? 1 : 0,
        rowInteger(order, "tax_rate_basis_points"),
        rowInteger(order, "tax_minor"),
        rowInteger(order, "total_minor"),
        rowInteger(order, "paid_minor"),
        rowInteger(order, "balance_minor"),
        paymentId,
        supersedesReceiptId,
        actor,
        now,
      ],
    );
    if (insert.rowsAffected !== 1) throw new TursoUnavailableError();

    for (const item of itemResult.rows) {
      const discount =
        rowInteger(item, "quantity_discount_total_minor") +
        rowInteger(item, "manual_line_discount_total_minor") +
        rowInteger(item, "allocated_general_discount_minor");
      await transaction.execute(
        `INSERT INTO receipt_items (
           id, receipt_id, sort_order, category_name_snapshot, product_name_snapshot,
           variant_name_snapshot, description_snapshot, quantity, unit_price_minor,
           discount_minor, line_total_minor
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          this.clock.uuid(),
          receiptId,
          rowInteger(item, "sort_order", 0),
          requiredRowText(item, "category_name_snapshot", 300),
          requiredRowText(item, "product_name_snapshot", 300),
          nullableRowText(item, "variant_name_snapshot", 300),
          nullableRowText(item, "description_snapshot", 2000),
          rowInteger(item, "quantity", 1),
          rowInteger(item, "applied_unit_price_minor"),
          discount,
          rowInteger(item, "line_total_minor"),
        ],
      );
    }

    await transaction.execute(
      `INSERT INTO audit_log
       (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id, meta)
       VALUES (?, ?, 'receipt', ?, 'create', ?, ?, ?)`,
      [
        this.clock.uuid(),
        actor,
        receiptId,
        now,
        requestId,
        JSON.stringify({ order_id: orderId, generated_for_payment_id: paymentId }),
      ],
    );

    const created = await transaction.execute(
      `SELECT ${RECEIPT_COLUMNS} FROM receipts WHERE id = ?`,
      [receiptId],
    );
    if (!created.rows[0]) throw new TursoUnavailableError();
    return this.loadWithItems(transaction, created.rows[0]);
  }

  private async loadWithItems(executor: TursoExecutor, row: SqlRow): Promise<Receipt> {
    const items = await executor.execute(
      `SELECT ${RECEIPT_ITEM_COLUMNS}
       FROM receipt_items
       WHERE receipt_id = ?
       ORDER BY sort_order ASC, id ASC`,
      [requiredRowText(row, "id", 200)],
    );
    return rowReceipt(row, items.rows.map(rowReceiptItem));
  }
}

export function createReceipt(
  executor: TursoExecutor,
  clock: TursoClock,
  orderId: string,
  input: CreateReceiptRequest | undefined,
  actor: string,
  requestId: string,
  idempotencyKey?: string,
): Promise<Receipt> {
  return new ReceiptRepository(executor, clock).create(
    orderId,
    input,
    actor,
    requestId,
    idempotencyKey,
  );
}
