import type {
  CreateCustomerRequest,
  Customer,
  CustomerDocumentType,
  CustomerType,
} from "@publiex/api-contract";

import { systemClock, TursoUnavailableError } from "./turso";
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
  return {
    id: String(row.id),
    type: row.type as CustomerType,
    name: normalizeText(row.name),
    legal_name: normalizeText(row.legal_name),
    trade_name: normalizeText(row.trade_name),
    document_type: normalizeDocumentType(row.document_type),
    document_number: normalizeText(row.document_number),
    phone: normalizeText(row.phone),
    whatsapp_phone: normalizeText(row.whatsapp_phone),
    email: normalizeText(row.email),
    address: normalizeText(row.address),
    city: normalizeText(row.city),
    revision: Number(row.revision),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export class CustomerRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock = systemClock,
  ) {}

  async list(): Promise<Customer[]> {
    const result = await this.executor.execute(
      "SELECT * FROM customers WHERE deleted_at IS NULL ORDER BY created_at DESC",
    );
    return result.rows.map(rowToCustomer);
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

    const insert = await this.executor.execute(
      `INSERT INTO customers (
         id, type, name, legal_name, trade_name, document_type, document_number,
         phone, whatsapp_phone, email, address, city, revision, deleted_at,
         created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, NULL, ?, ?)`,
      [
        id,
        input.type,
        normalizeText(input.name),
        normalizeText(input.legal_name),
        normalizeText(input.trade_name),
        documentType,
        normalizeText(input.document_number),
        normalizeText(input.phone),
        normalizeText(input.whatsapp_phone),
        normalizeText(input.email),
        normalizeText(input.address),
        normalizeText(input.city),
        now,
        now,
      ],
    );

    if (insert.rowsAffected !== 1) throw new TursoUnavailableError();

    await this.audit(actor, id, "create", requestId, now);

    const created = await this.get(id);
    if (!created) throw new TursoUnavailableError();
    return created;
  }

  private async audit(
    actor: string,
    entityId: string,
    action: "create",
    requestId: string,
    occurredAt: string,
  ): Promise<void> {
    await this.executor.execute(
      `INSERT INTO audit_log
       (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [this.clock.uuid(), actor, "customers", entityId, action, occurredAt, requestId],
    );
  }
}
