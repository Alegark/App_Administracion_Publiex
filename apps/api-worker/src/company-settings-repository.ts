import {
  validateCompanyProfileRequest,
  type CompanyProfile,
  type UpdateCompanyProfileRequest,
} from "@publiex/api-contract";

import {
  inTransaction,
  RecordNotFoundError,
  RevisionConflictError,
  systemClock,
  TursoUnavailableError,
} from "./turso";
import type { SqlRow, TursoClock, TursoExecutor } from "./turso";

const COMPANY_ID = "default";
const LEGACY_COMPANY_NAME_KEY = "company.name";

export class CompanyValidationError extends Error {
  constructor(message = "El perfil de empresa no tiene datos validos.") {
    super(message);
    this.name = "CompanyValidationError";
  }
}

function nullableText(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

function rowToCompany(row: SqlRow): CompanyProfile {
  return {
    legal_name: String(row.legal_name ?? ""),
    trade_name: String(row.trade_name ?? ""),
    tax_id: String(row.tax_id ?? ""),
    phone: String(row.phone ?? ""),
    email: String(row.email ?? ""),
    address: String(row.address ?? ""),
    city: String(row.city ?? ""),
    bank_details: String(row.bank_details ?? ""),
    payment_details: String(row.payment_details ?? ""),
    logo_object_key: nullableText(row.logo_object_key),
    revision: Number(row.revision),
    updated_at: String(row.updated_at ?? ""),
  };
}

export class CompanyProfileRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock = systemClock,
  ) {}

  async get(): Promise<CompanyProfile | undefined> {
    return this.getWithExecutor(this.executor);
  }

  async put(
    input: UpdateCompanyProfileRequest,
    actor: string,
    requestId: string,
  ): Promise<CompanyProfile> {
    const validationMessage = validateCompanyProfileRequest(input);
    if (validationMessage) throw new CompanyValidationError(validationMessage);

    return inTransaction(this.executor, async (transaction) => {
      const current = await this.getWithExecutor(transaction);
      if (!current) throw new RecordNotFoundError();
      if (input.revision !== current.revision) throw new RevisionConflictError();

      const now = this.clock.nowIso();
      const result = await transaction.execute(
        `UPDATE company_profile
            SET legal_name = ?, trade_name = ?, tax_id = ?, phone = ?, email = ?,
                address = ?, city = ?, bank_details = ?, payment_details = ?,
                logo_object_key = ?, revision = revision + 1, updated_at = ?, updated_by = ?
          WHERE id = ? AND revision = ?`,
        [
          input.legal_name,
          input.trade_name,
          input.tax_id,
          input.phone,
          input.email,
          input.address,
          input.city,
          input.bank_details,
          input.payment_details,
          input.logo_object_key,
          now,
          actor,
          COMPANY_ID,
          current.revision,
        ],
      );
      if (result.rowsAffected !== 1) {
        const latest = await this.getWithExecutor(transaction);
        if (!latest) throw new RecordNotFoundError();
        throw new RevisionConflictError();
      }

      // Mantiene la clave historica que ya consume la pantalla antigua, sin
      // convertirla en la fuente de verdad del nuevo perfil.
      const legacy = await transaction.execute(
        `INSERT INTO app_settings (key, value, revision, updated_at, updated_by)
         VALUES (?, ?, 1, ?, ?)
         ON CONFLICT(key) DO UPDATE SET
           value = excluded.value,
           revision = app_settings.revision + 1,
           updated_at = excluded.updated_at,
           updated_by = excluded.updated_by`,
        [LEGACY_COMPANY_NAME_KEY, input.trade_name, now, actor],
      );
      if (legacy.rowsAffected !== 1) throw new TursoUnavailableError();

      await this.audit(actor, COMPANY_ID, "update", requestId, now, transaction);
      const updated = await this.getWithExecutor(transaction);
      if (!updated) throw new TursoUnavailableError();
      return updated;
    });
  }

  private async getWithExecutor(executor: TursoExecutor): Promise<CompanyProfile | undefined> {
    const result = await executor.execute(
      `SELECT legal_name, trade_name, tax_id, phone, email, address, city,
              bank_details, payment_details, logo_object_key, revision, updated_at
         FROM company_profile WHERE id = ?`,
      [COMPANY_ID],
    );
    const row = result.rows[0];
    return row ? rowToCompany(row) : undefined;
  }

  private async audit(
    actor: string,
    entityId: string,
    action: "update",
    requestId: string,
    occurredAt: string,
    executor: TursoExecutor,
  ): Promise<void> {
    await executor.execute(
      `INSERT INTO audit_log
       (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [this.clock.uuid(), actor, "company_profile", entityId, action, occurredAt, requestId],
    );
  }
}
