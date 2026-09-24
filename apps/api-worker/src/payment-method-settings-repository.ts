import {
  validatePaymentMethodSettingsRequest,
  type PaymentMethodAccount,
  type PaymentMethodAdmin,
  type PaymentMethodSettings,
  type UpdatePaymentMethodSettingsRequest,
} from "@publiex/api-contract";

import { inTransaction, RevisionConflictError, systemClock, TursoUnavailableError } from "./turso";
import type { SqlRow, TursoClock, TursoExecutor } from "./turso";

export class PaymentMethodSettingsValidationError extends Error {
  constructor(message = "La configuración de métodos de pago no es válida.") {
    super(message);
    this.name = "PaymentMethodSettingsValidationError";
  }
}

function rowBoolean(row: SqlRow, key: string): boolean {
  const value = Number(row[key]);
  if (value !== 0 && value !== 1) throw new TursoUnavailableError();
  return value === 1;
}

function rowToMethod(row: SqlRow): PaymentMethodAdmin {
  return {
    code: String(row.code),
    label: String(row.label),
    currency: String(row.currency) as PaymentMethodAdmin["currency"],
    is_active: rowBoolean(row, "is_active"),
    display_order: Number(row.display_order),
    revision: Number(row.settings_revision ?? row.revision),
    updated_at: String(row.settings_updated_at ?? row.updated_at ?? ""),
  };
}

function rowToAccount(row: SqlRow): PaymentMethodAccount {
  return {
    id: String(row.id),
    method_code: String(row.method_code),
    label: String(row.label),
    details: String(row.details),
    is_active: rowBoolean(row, "is_active"),
    display_order: Number(row.display_order),
    revision: Number(row.revision),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export class PaymentMethodSettingsRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock = systemClock,
  ) {}

  async get(): Promise<PaymentMethodSettings> {
    return this.getWithExecutor(this.executor);
  }

  async put(
    input: UpdatePaymentMethodSettingsRequest,
    actor: string,
    requestId: string,
  ): Promise<PaymentMethodSettings> {
    const validationMessage = validatePaymentMethodSettingsRequest(input);
    if (validationMessage) throw new PaymentMethodSettingsValidationError(validationMessage);

    return inTransaction(this.executor, async (transaction) => {
      const current = await this.getWithExecutor(transaction);
      const currentMethods = new Map(current.methods.map((method) => [method.code, method]));
      const currentAccounts = new Map(current.accounts.map((account) => [account.id, account]));
      const requestedMethods = new Map(input.methods.map((method) => [method.code, method]));
      const newMethods = input.methods.filter((method) => method.revision === 0);
      const requestedAccountIds = new Set(
        input.accounts
          .map((account) => account.id)
          .filter((id): id is string => typeof id === "string"),
      );

      if (requestedMethods.size < currentMethods.size) {
        throw new PaymentMethodSettingsValidationError(
          "La lista de métodos debe conservar los métodos existentes; los nuevos se agregan aparte.",
        );
      }
      for (const currentMethod of current.methods) {
        const requested = requestedMethods.get(currentMethod.code);
        if (!requested || requested.revision === 0) {
          throw new PaymentMethodSettingsValidationError(
            "La lista de métodos debe conservar los métodos existentes.",
          );
        }
        if (requested.currency !== currentMethod.currency) {
          throw new PaymentMethodSettingsValidationError(
            "La moneda de un método histórico no se puede cambiar.",
          );
        }
        if (requested.revision !== currentMethod.revision) throw new RevisionConflictError();
      }
      for (const method of newMethods) {
        if (currentMethods.has(method.code)) {
          throw new PaymentMethodSettingsValidationError(
            "El código del nuevo método ya está en uso.",
          );
        }
      }
      for (const account of current.accounts) {
        if (!requestedAccountIds.has(account.id)) {
          throw new PaymentMethodSettingsValidationError(
            "Las cuentas existentes se desactivan; no se eliminan del historial.",
          );
        }
      }

      const methodCodes = new Set([
        ...currentMethods.keys(),
        ...newMethods.map((method) => method.code),
      ]);
      for (const account of input.accounts) {
        if (!methodCodes.has(account.method_code)) {
          throw new PaymentMethodSettingsValidationError("La cuenta usa un método inexistente.");
        }
        if (account.id !== null) {
          const existing = currentAccounts.get(account.id);
          if (!existing) throw new PaymentMethodSettingsValidationError("La cuenta no existe.");
          if (account.revision !== existing.revision) throw new RevisionConflictError();
        }
      }

      const now = this.clock.nowIso();
      for (const method of newMethods) {
        const methodInsert = await transaction.execute(
          `INSERT INTO payment_methods (code, label, currency, is_active, display_order)
           VALUES (?, ?, ?, ?, ?)`,
          [
            method.code,
            method.label.trim(),
            method.currency,
            method.is_active ? 1 : 0,
            method.display_order,
          ],
        );
        if (methodInsert.rowsAffected !== 1) throw new TursoUnavailableError();
        const settingsInsert = await transaction.execute(
          `INSERT INTO payment_method_settings (code, revision, updated_at, updated_by)
           VALUES (?, 1, ?, ?)`,
          [method.code, now, actor],
        );
        if (settingsInsert.rowsAffected !== 1) throw new TursoUnavailableError();
      }
      for (const currentMethod of current.methods) {
        const requested = requestedMethods.get(currentMethod.code);
        if (!requested) throw new PaymentMethodSettingsValidationError();
        const methodUpdate = await transaction.execute(
          `UPDATE payment_methods
              SET label = ?, is_active = ?, display_order = ?
            WHERE code = ?`,
          [
            requested.label.trim(),
            requested.is_active ? 1 : 0,
            requested.display_order,
            requested.code,
          ],
        );
        if (methodUpdate.rowsAffected !== 1) throw new TursoUnavailableError();
        const revisionUpdate = await transaction.execute(
          `UPDATE payment_method_settings
              SET revision = revision + 1, updated_at = ?, updated_by = ?
            WHERE code = ? AND revision = ?`,
          [now, actor, requested.code, currentMethod.revision],
        );
        if (revisionUpdate.rowsAffected !== 1) throw new RevisionConflictError();
      }

      for (const account of input.accounts) {
        if (account.id === null) {
          const id = this.clock.uuid();
          const insert = await transaction.execute(
            `INSERT INTO payment_method_accounts
             (id, method_code, label, details, is_active, display_order, revision,
              created_at, updated_at, updated_by)
             VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
            [
              id,
              account.method_code,
              account.label.trim(),
              account.details.trim(),
              account.is_active ? 1 : 0,
              account.display_order,
              now,
              now,
              actor,
            ],
          );
          if (insert.rowsAffected !== 1) throw new TursoUnavailableError();
        } else {
          const update = await transaction.execute(
            `UPDATE payment_method_accounts
                SET method_code = ?, label = ?, details = ?, is_active = ?,
                    display_order = ?, revision = revision + 1, updated_at = ?, updated_by = ?
              WHERE id = ? AND revision = ?`,
            [
              account.method_code,
              account.label.trim(),
              account.details.trim(),
              account.is_active ? 1 : 0,
              account.display_order,
              now,
              actor,
              account.id,
              account.revision,
            ],
          );
          if (update.rowsAffected !== 1) throw new RevisionConflictError();
        }
      }

      await transaction.execute(
        `INSERT INTO audit_log
         (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [this.clock.uuid(), actor, "payment_method_settings", "default", "update", now, requestId],
      );
      const updated = await this.getWithExecutor(transaction);
      return updated;
    });
  }

  private async getWithExecutor(executor: TursoExecutor): Promise<PaymentMethodSettings> {
    const methodsResult = await executor.execute(
      `SELECT p.code, p.label, p.currency, p.is_active, p.display_order,
              s.revision AS settings_revision, s.updated_at AS settings_updated_at
         FROM payment_methods p
         LEFT JOIN payment_method_settings s ON s.code = p.code
        ORDER BY p.display_order ASC, p.code ASC`,
    );
    const methods = methodsResult.rows.map((row) => {
      if (row.settings_revision === null || row.settings_revision === undefined) {
        throw new TursoUnavailableError();
      }
      return rowToMethod(row);
    });
    const accountsResult = await executor.execute(
      `SELECT id, method_code, label, details, is_active, display_order,
              revision, created_at, updated_at
         FROM payment_method_accounts
        ORDER BY method_code ASC, is_active DESC, display_order ASC, id ASC`,
    );
    return { methods, accounts: accountsResult.rows.map(rowToAccount) };
  }
}
