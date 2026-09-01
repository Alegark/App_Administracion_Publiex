import type {
  CreateCustomerRequest,
  Customer,
  CustomerListQuery,
  CustomerSummary,
  CustomerDocumentType,
  CustomerType,
  PatchCustomerRequest,
} from "@publiex/api-contract";
import { normalizeCustomerPhone } from "@publiex/api-contract";

import {
  inTransaction,
  RecordNotFoundError,
  RevisionConflictError,
  systemClock,
  TursoUnavailableError,
} from "./turso";
import type { SqlRow, TursoClock, TursoExecutor } from "./turso";

function normalizeText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeDocumentType(value: unknown): CustomerDocumentType | null {
  return value === "cedula" || value === "rif" ? value : null;
}

function rowToCustomer(row: SqlRow): Customer {
  const storedPhone = normalizeCustomerPhone(normalizeText(row.phone) ?? "");
  const phone = storedPhone ?? null;
  const whatsappAvailable = phone !== null && Number(row.whatsapp_available) === 1;

  return {
    id: String(row.id),
    type: row.type as CustomerType,
    name: normalizeText(row.name),
    legal_name: normalizeText(row.legal_name),
    trade_name: normalizeText(row.trade_name),
    document_type: normalizeDocumentType(row.document_type),
    document_number: normalizeText(row.document_number),
    phone,
    whatsapp_available: whatsappAvailable,
    whatsapp_phone: normalizeText(row.whatsapp_phone),
    email: normalizeText(row.email),
    address: normalizeText(row.address),
    city: normalizeText(row.city),
    revision: Number(row.revision),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function rowToSummary(row: SqlRow): CustomerSummary {
  const customer = rowToCustomer(row);
  return {
    id: customer.id,
    type: customer.type,
    name: customer.name,
    legal_name: customer.legal_name,
    trade_name: customer.trade_name,
    phone: customer.phone,
    order_count: Number(row.order_count ?? 0),
    total_spend_minor: Number(row.total_spend_minor ?? 0),
    balance_minor: Number(row.balance_minor ?? 0),
    last_purchase_date: normalizeText(row.last_purchase_date),
    revision: customer.revision,
    created_at: customer.created_at,
    updated_at: customer.updated_at,
  };
}

function calendarDateMonthsAgo(nowIso: string, months: number): string {
  const now = new Date(nowIso);
  if (Number.isNaN(now.getTime())) throw new Error("Invalid clock");

  const targetMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  targetMonth.setUTCMonth(targetMonth.getUTCMonth() - months);
  const lastDay = new Date(
    Date.UTC(targetMonth.getUTCFullYear(), targetMonth.getUTCMonth() + 1, 0),
  ).getUTCDate();
  targetMonth.setUTCDate(Math.min(now.getUTCDate(), lastDay));
  return targetMonth.toISOString().slice(0, 10);
}

const ORDER_METRICS_JOIN = `
       LEFT JOIN (
         SELECT customer_id,
                COUNT(*) AS order_count,
                COALESCE(SUM(total_minor), 0) AS total_spend_minor,
                COALESCE(SUM(balance_minor), 0) AS balance_minor,
                MAX(business_date) AS last_purchase_date
         FROM orders
         WHERE customer_id IS NOT NULL
         GROUP BY customer_id
       ) AS order_metrics ON order_metrics.customer_id = c.id`;

export interface CustomerListPage {
  readonly customers: CustomerSummary[];
  readonly total: number;
  readonly limit: number;
  readonly offset: number;
}

export class CustomerRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock = systemClock,
  ) {}

  async list(): Promise<Customer[]>;
  async list(query: CustomerListQuery): Promise<CustomerListPage>;
  async list(query?: CustomerListQuery): Promise<Customer[] | CustomerListPage> {
    if (!query) {
      const result = await this.executor.execute(
        "SELECT * FROM customers WHERE deleted_at IS NULL ORDER BY created_at DESC",
      );
      return result.rows.map(rowToCustomer);
    }

    const searchTerm = query.q?.trim().toLowerCase() || undefined;
    const where = ["c.deleted_at IS NULL"];
    const args: unknown[] = [];
    if (query.type) {
      where.push("c.type = ?");
      args.push(query.type);
    }
    if (searchTerm) {
      const pattern = `%${searchTerm}%`;
      where.push(
        `(lower(COALESCE(c.name, '')) LIKE ? OR lower(COALESCE(c.legal_name, '')) LIKE ?
          OR lower(COALESCE(c.trade_name, '')) LIKE ? OR lower(COALESCE(c.document_number, '')) LIKE ?
          OR lower(COALESCE(c.phone, '')) LIKE ? OR lower(COALESCE(c.whatsapp_phone, '')) LIKE ?
          OR lower(COALESCE(c.email, '')) LIKE ?)`,
      );
      args.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern);
    }
    if (query.balance === "positive") {
      where.push("COALESCE(order_metrics.balance_minor, 0) > 0");
    }
    if (query.min_spend_minor !== undefined) {
      where.push("COALESCE(order_metrics.total_spend_minor, 0) >= ?");
      args.push(query.min_spend_minor);
    }
    if (query.min_orders !== undefined) {
      where.push("COALESCE(order_metrics.order_count, 0) >= ?");
      args.push(query.min_orders);
    }
    const inactiveBefore =
      query.inactive_before ??
      (query.inactive_months === undefined
        ? undefined
        : calendarDateMonthsAgo(this.clock.nowIso(), query.inactive_months));
    if (inactiveBefore !== undefined) {
      where.push(
        "(order_metrics.last_purchase_date IS NULL OR order_metrics.last_purchase_date <= ?)",
      );
      args.push(inactiveBefore);
    }
    const predicate = where.join(" AND ");
    const totalResult = await this.executor.execute(
      `SELECT COUNT(*) AS total FROM customers c${ORDER_METRICS_JOIN}
       WHERE ${predicate}`,
      args,
    );
    const result = await this.executor.execute(
      `SELECT c.id, c.type, c.name, c.legal_name, c.trade_name, c.document_type,
              c.document_number, c.phone, c.whatsapp_phone, c.email, c.revision,
              c.created_at, c.updated_at,
              COALESCE(order_metrics.order_count, 0) AS order_count,
              COALESCE(order_metrics.total_spend_minor, 0) AS total_spend_minor,
              COALESCE(order_metrics.balance_minor, 0) AS balance_minor,
              order_metrics.last_purchase_date
       FROM customers c${ORDER_METRICS_JOIN}
       WHERE ${predicate}
       ORDER BY c.created_at DESC, c.id ASC LIMIT ? OFFSET ?`,
      [...args, query.limit, query.offset],
    );
    return {
      customers: result.rows.map(rowToSummary),
      total: Number(totalResult.rows[0]?.total ?? 0),
      limit: query.limit,
      offset: query.offset,
    };
  }

  async get(id: string): Promise<Customer | undefined> {
    const result = await this.executor.execute(
      "SELECT * FROM customers WHERE id = ? AND deleted_at IS NULL",
      [id],
    );
    const row = result.rows[0];
    return row ? rowToCustomer(row) : undefined;
  }

  async create(input: CreateCustomerRequest, actor: string, requestId: string): Promise<Customer> {
    const now = this.clock.nowIso();
    const id = this.clock.uuid();
    const documentType = normalizeDocumentType(input.document_type);
    const phone = normalizeCustomerPhone(input.phone ?? "") ?? null;
    const whatsappAvailable = phone !== null && input.whatsapp_available === true ? 1 : 0;

    return inTransaction(this.executor, async (transaction) => {
      const insert = await transaction.execute(
        `INSERT INTO customers (
           id, type, name, legal_name, trade_name, document_type, document_number,
           phone, whatsapp_phone, whatsapp_available, email, address, city, revision, deleted_at,
           created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, 1, NULL, ?, ?)`,
        [
          id,
          input.type,
          normalizeText(input.name),
          normalizeText(input.legal_name),
          normalizeText(input.trade_name),
          documentType,
          normalizeText(input.document_number),
          phone,
          whatsappAvailable,
          normalizeText(input.email),
          normalizeText(input.address),
          normalizeText(input.city),
          now,
          now,
        ],
      );

      if (insert.rowsAffected !== 1) throw new TursoUnavailableError();

      await this.audit(actor, id, "create", requestId, now, transaction);
      const created = await this.getWithExecutor(transaction, id);
      if (!created) throw new TursoUnavailableError();
      return created;
    });
  }

  async update(
    id: string,
    patch: PatchCustomerRequest,
    expectedRevision: number,
    actor: string,
    requestId: string,
  ): Promise<Customer> {
    return inTransaction(this.executor, async (transaction) => {
      const fields = Object.keys(patch) as Array<keyof PatchCustomerRequest>;
      if (fields.length === 0) throw new TursoUnavailableError();
      const currentRow = await this.getRowWithExecutor(transaction, id);
      if (!currentRow) throw new RecordNotFoundError();
      const assignments: string[] = [];
      const values: unknown[] = [];
      const hasPhone = Object.prototype.hasOwnProperty.call(patch, "phone");
      const hasAvailability = Object.prototype.hasOwnProperty.call(patch, "whatsapp_available");
      const currentPhone = normalizeCustomerPhone(normalizeText(currentRow.phone) ?? "") ?? null;
      const currentAvailability = Number(currentRow.whatsapp_available) === 1;
      const normalizedPhone = hasPhone
        ? (normalizeCustomerPhone(patch.phone ?? "") ?? null)
        : currentPhone;

      for (const field of fields) {
        if (field === "phone" || field === "whatsapp_available") continue;
        const value = patch[field];
        assignments.push(`${field} = ?`);
        values.push(
          field === "document_type"
            ? normalizeDocumentType(value)
            : typeof value === "string"
              ? normalizeText(value)
              : (value ?? null),
        );
      }

      if (hasPhone) {
        assignments.push("phone = ?");
        values.push(normalizedPhone);
      }

      if (hasPhone || hasAvailability) {
        const requestedAvailability = hasAvailability
          ? patch.whatsapp_available === true
          : currentAvailability;
        assignments.push("whatsapp_available = ?");
        values.push(normalizedPhone !== null && requestedAvailability ? 1 : 0);
      }

      const now = this.clock.nowIso();
      const result = await transaction.execute(
        `UPDATE customers SET ${assignments.join(", ")}, revision = revision + 1, updated_at = ?
         WHERE id = ? AND deleted_at IS NULL AND revision = ?`,
        [...values, now, id, expectedRevision],
      );
      if (result.rowsAffected !== 1) {
        const current = await this.getWithExecutor(transaction, id);
        if (!current) throw new RecordNotFoundError();
        throw new RevisionConflictError();
      }
      await this.audit(actor, id, "update", requestId, now, transaction);
      const updated = await this.getWithExecutor(transaction, id);
      if (!updated) throw new TursoUnavailableError();
      return updated;
    });
  }

  async archive(
    id: string,
    expectedRevision: number,
    actor: string,
    requestId: string,
  ): Promise<void> {
    await inTransaction(this.executor, async (transaction) => {
      const now = this.clock.nowIso();
      const result = await transaction.execute(
        `UPDATE customers SET deleted_at = ?, revision = revision + 1, updated_at = ?
         WHERE id = ? AND deleted_at IS NULL AND revision = ?`,
        [now, now, id, expectedRevision],
      );
      if (result.rowsAffected !== 1) {
        const current = await this.getWithExecutor(transaction, id);
        if (!current) throw new RecordNotFoundError();
        throw new RevisionConflictError();
      }
      await this.audit(actor, id, "archive", requestId, now, transaction);
    });
  }

  private async getWithExecutor(
    executor: TursoExecutor,
    id: string,
  ): Promise<Customer | undefined> {
    const row = await this.getRowWithExecutor(executor, id);
    return row ? rowToCustomer(row) : undefined;
  }

  private async getRowWithExecutor(
    executor: TursoExecutor,
    id: string,
  ): Promise<SqlRow | undefined> {
    const result = await executor.execute(
      "SELECT * FROM customers WHERE id = ? AND deleted_at IS NULL",
      [id],
    );
    return result.rows[0];
  }

  private async audit(
    actor: string,
    entityId: string,
    action: "create" | "update" | "archive",
    requestId: string,
    occurredAt: string,
    executor: TursoExecutor = this.executor,
  ): Promise<void> {
    await executor.execute(
      `INSERT INTO audit_log
       (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [this.clock.uuid(), actor, "customers", entityId, action, occurredAt, requestId],
    );
  }
}
