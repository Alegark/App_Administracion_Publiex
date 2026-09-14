import {
  validateDocumentSettingsRequest,
  type DocumentSequence,
  type DocumentSettings,
  type DocumentType,
  type UpdateDocumentSettingsRequest,
} from "@publiex/api-contract";

import {
  inTransaction,
  RecordNotFoundError,
  RevisionConflictError,
  systemClock,
  TursoUnavailableError,
} from "./turso";
import type { SqlRow, TursoClock, TursoExecutor } from "./turso";

const DOCUMENT_SETTINGS_ID = "default";
const DOCUMENT_TYPES: readonly DocumentType[] = ["quote", "order", "receipt"];
const DOCUMENT_TABLES: Record<DocumentType, string> = {
  quote: "quotes",
  order: "orders",
  receipt: "receipts",
};

export class DocumentSettingsValidationError extends Error {
  constructor(message = "La configuracion de documentos no tiene datos validos.") {
    super(message);
    this.name = "DocumentSettingsValidationError";
  }
}

function rowToSequence(row: SqlRow, hasIssuedDocuments: boolean): DocumentSequence {
  return {
    document_type: String(row.document_type) as DocumentType,
    prefix: String(row.prefix ?? ""),
    next_value: Number(row.next_value),
    padding: Number(row.padding),
    revision: Number(row.revision),
    updated_at: String(row.updated_at ?? ""),
    has_issued_documents: hasIssuedDocuments,
  };
}

function rowToSettings(row: SqlRow, sequences: readonly DocumentSequence[]): DocumentSettings {
  return {
    tax_enabled: Number(row.tax_enabled) === 1,
    tax_rate_basis_points: Number(row.tax_rate_basis_points),
    default_payment_method: String(row.default_payment_method ?? ""),
    default_delivery_note: String(row.default_delivery_note ?? ""),
    default_terms: String(row.default_terms ?? ""),
    revision: Number(row.revision),
    sequences,
  };
}

export class DocumentSettingsRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock = systemClock,
  ) {}

  async get(): Promise<DocumentSettings | undefined> {
    return this.getWithExecutor(this.executor);
  }

  async put(
    input: UpdateDocumentSettingsRequest,
    actor: string,
    requestId: string,
  ): Promise<DocumentSettings> {
    const validationMessage = validateDocumentSettingsRequest(input);
    if (validationMessage) throw new DocumentSettingsValidationError(validationMessage);

    return inTransaction(this.executor, async (transaction) => {
      const current = await this.getWithExecutor(transaction);
      if (!current) throw new RecordNotFoundError();
      if (input.revision !== current.revision) throw new RevisionConflictError();

      const currentByType = new Map(
        current.sequences.map((sequence) => [sequence.document_type, sequence]),
      );
      const inputByType = new Map(
        input.sequences.map((sequence) => [sequence.document_type, sequence]),
      );
      for (const type of DOCUMENT_TYPES) {
        const existing = currentByType.get(type);
        const requested = inputByType.get(type);
        if (!existing || !requested) throw new DocumentSettingsValidationError();
        if (requested.revision !== existing.revision) throw new RevisionConflictError();
        await this.assertSequenceSafe(transaction, type, existing, requested);
      }

      const now = this.clock.nowIso();
      const settingsUpdate = await transaction.execute(
        `UPDATE document_settings
            SET tax_enabled = ?, tax_rate_basis_points = ?, default_payment_method = ?,
                default_delivery_note = ?, default_terms = ?, revision = revision + 1,
                updated_at = ?, updated_by = ?
          WHERE id = ? AND revision = ?`,
        [
          input.tax_enabled ? 1 : 0,
          input.tax_rate_basis_points,
          input.default_payment_method,
          input.default_delivery_note,
          input.default_terms,
          now,
          actor,
          DOCUMENT_SETTINGS_ID,
          current.revision,
        ],
      );
      if (settingsUpdate.rowsAffected !== 1) {
        const latest = await this.getWithExecutor(transaction);
        if (!latest) throw new RecordNotFoundError();
        throw new RevisionConflictError();
      }

      for (const type of DOCUMENT_TYPES) {
        const existing = currentByType.get(type);
        const requested = inputByType.get(type);
        if (!existing || !requested) throw new DocumentSettingsValidationError();
        const sequenceUpdate = await transaction.execute(
          `UPDATE document_sequences
              SET prefix = ?, next_value = ?, padding = ?, revision = revision + 1,
                  updated_at = ?, updated_by = ?
            WHERE document_type = ? AND revision = ?`,
          [
            requested.prefix,
            requested.next_value,
            requested.padding,
            now,
            actor,
            type,
            existing.revision,
          ],
        );
        if (sequenceUpdate.rowsAffected !== 1) {
          throw new RevisionConflictError();
        }
      }

      await this.audit(actor, DOCUMENT_SETTINGS_ID, "update", requestId, now, transaction);
      const updated = await this.getWithExecutor(transaction);
      if (!updated) throw new TursoUnavailableError();
      return updated;
    });
  }

  private async assertSequenceSafe(
    executor: TursoExecutor,
    type: DocumentType,
    current: DocumentSequence,
    requested: { prefix: string; next_value: number; padding: number },
  ): Promise<void> {
    if (requested.next_value < current.next_value) {
      throw new DocumentSettingsValidationError("El siguiente numero no puede retroceder.");
    }

    const documentNumbers = await this.issuedDocumentNumbers(executor, type);
    if (documentNumbers.length === 0) return;

    if (requested.prefix !== current.prefix || requested.padding !== current.padding) {
      throw new DocumentSettingsValidationError(
        "No se puede cambiar el prefijo o formato de una secuencia que ya tiene documentos.",
      );
    }

    let maximum = 0;
    for (const documentNumber of documentNumbers) {
      if (!documentNumber.startsWith(requested.prefix)) continue;
      const suffix = documentNumber.slice(requested.prefix.length);
      if (!/^\d+$/u.test(suffix)) continue;
      maximum = Math.max(maximum, Number(suffix));
    }
    if (Number.isSafeInteger(maximum) && requested.next_value <= maximum) {
      throw new DocumentSettingsValidationError(
        "El siguiente numero debe ser mayor que los documentos existentes.",
      );
    }
  }

  private async getWithExecutor(executor: TursoExecutor): Promise<DocumentSettings | undefined> {
    const settingsResult = await executor.execute(
      `SELECT tax_enabled, tax_rate_basis_points, default_payment_method,
              default_delivery_note, default_terms, revision
         FROM document_settings WHERE id = ?`,
      [DOCUMENT_SETTINGS_ID],
    );
    const row = settingsResult.rows[0];
    if (!row) return undefined;

    const sequenceResult = await executor.execute(
      `SELECT document_type, prefix, next_value, padding, revision, updated_at
         FROM document_sequences
        WHERE document_type IN ('quote', 'order', 'receipt')
        ORDER BY CASE document_type
          WHEN 'quote' THEN 1 WHEN 'order' THEN 2 WHEN 'receipt' THEN 3 END`,
    );
    if (sequenceResult.rows.length !== DOCUMENT_TYPES.length) throw new TursoUnavailableError();
    const sequences: DocumentSequence[] = [];
    for (const sequence of sequenceResult.rows) {
      const type = String(sequence.document_type) as DocumentType;
      const documentNumbers = await this.issuedDocumentNumbers(executor, type);
      sequences.push(rowToSequence(sequence, documentNumbers.length > 0));
    }
    return rowToSettings(row, sequences);
  }

  private async issuedDocumentNumbers(
    executor: TursoExecutor,
    type: DocumentType,
  ): Promise<string[]> {
    const current = await executor.execute(
      `SELECT document_number FROM ${DOCUMENT_TABLES[type]} ORDER BY document_number ASC`,
    );
    const numbers = current.rows.map((row) => String(row.document_number ?? ""));
    if (type !== "quote") return numbers;
    const history = await executor.execute(
      "SELECT document_number FROM quote_number_history ORDER BY document_number ASC",
    );
    numbers.push(...history.rows.map((row) => String(row.document_number ?? "")));
    return numbers;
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
      [this.clock.uuid(), actor, "document_settings", entityId, action, occurredAt, requestId],
    );
  }
}
